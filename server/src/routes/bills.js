'use strict';
const express = require('express');
const { body, param } = require('express-validator');
const { Bill, Item, Assignment, Group } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { computeSplit, receiptDifference } = require('../services/splitEngine');

const router = express.Router();
router.use(requireAuth);

const filsRule = (field, msg) => body(field).isInt({ min: 0, max: 100000000 }).withMessage(msg).toInt();

const billRules = [
  body('restaurant').optional({ values: 'null' }).isString().trim().isLength({ max: 80 }),
  body('source').optional().isIn(['ai', 'demo', 'manual']),
  body('date').optional({ values: 'falsy' }).isISO8601().withMessage('Enter a valid date.'),
  body('groupId').optional({ values: 'null' }).isMongoId().withMessage('Unknown group.'),
  body('diners').isArray({ min: 1, max: 30 }).withMessage('Add at least one diner.'),
  body('diners.*').isString().trim().isLength({ min: 1, max: 40 }).withMessage('Diner names must be 1 to 40 characters.'),
  body('payer').optional({ values: 'null' }).isString().trim(),
  body('items').isArray({ min: 1, max: 100 }).withMessage('The bill needs at least one item.'),
  body('items.*.key').isString().notEmpty(),
  body('items.*.name').isString().trim().isLength({ min: 1, max: 80 }).withMessage('Every item needs a name.'),
  body('items.*.qty').isInt({ min: 1, max: 99 }).withMessage('Quantity must be between 1 and 99.').toInt(),
  body('items.*.unitPrice').isInt({ min: 0 }).withMessage('Prices must be zero or more.').toInt(),
  filsRule('items.*.lineTotal', 'Prices must be zero or more.'),
  filsRule('vat', 'VAT must be zero or more.'),
  filsRule('serviceCharge', 'Service charge must be zero or more.'),
  body('receiptTotal').optional({ values: 'null' }).isInt({ min: 0 }).toInt(),
  body('assignments').isObject().withMessage('Assign every item to at least one diner.'),
];

// Builds the full view of a bill: header, items, each person's share with
// the lines behind it, and who pays whom. The split is recalculated from the
// stored items and assignments, so what is shown always matches the data.
async function billView(bill) {
  const items = await Item.find({ bill: bill._id }).sort('position');
  const assigns = await Assignment.find({ bill: bill._id });
  const assignments = {};
  for (const a of assigns) (assignments[String(a.item)] ||= []).push(a.dinerName);
  const split = computeSplit({
    diners: bill.diners.map((d) => d.name),
    items: items.map((i) => ({ key: String(i._id), name: i.name, lineTotal: i.lineTotal })),
    assignments,
    vat: bill.vat,
    serviceCharge: bill.serviceCharge,
    payer: bill.payer,
  });
  const settled = new Map(bill.diners.map((d) => [d.name, d.settled]));
  return {
    bill: bill.toJSON(),
    items: items.map((i) => ({ ...i.toJSON(), diners: assignments[String(i._id)] || [] })),
    people: split.people.map((p) => ({ ...p, settled: settled.get(p.name) || p.name === bill.payer })),
    transfers: split.transfers.map((t) => ({ ...t, settled: settled.get(t.from) })),
    itemsTotal: split.itemsTotal,
    grandTotal: split.grandTotal,
    difference: receiptDifference({ items, vat: bill.vat, serviceCharge: bill.serviceCharge, receiptTotal: bill.receiptTotal }),
  };
}

async function ownedBill(req, res) {
  const bill = await Bill.findById(req.params.id);
  if (!bill || String(bill.owner) !== req.user.id) { res.status(404).json({ error: 'Bill not found.' }); return null; }
  return bill;
}

// Checks the input, runs the split, then stores the bill, its items and one
// assignment per diner per item.
async function saveBill(req, existing) {
  const b = req.body;
  const diners = b.diners.map((d) => d.trim());
  const payer = b.payer && diners.includes(b.payer.trim()) ? b.payer.trim() : null;
  if (b.groupId) {
    const group = await Group.findById(b.groupId);
    if (!group || String(group.owner) !== req.user.id) { const e = new Error('Unknown group.'); e.status = 400; throw e; }
  }
  for (const item of b.items) {
    if (item.unitPrice * item.qty !== item.lineTotal) {
      const e = new Error(`"${item.name}": quantity times price does not equal the line total.`); e.status = 422; throw e;
    }
  }
  const split = computeSplit({ diners, items: b.items, assignments: b.assignments, vat: b.vat, serviceCharge: b.serviceCharge, payer });
  const previous = existing ? new Map(existing.diners.map((d) => [d.name, d.settled])) : new Map();

  const fields = {
    owner: req.user.id,
    group: b.groupId || null,
    restaurant: b.restaurant || '',
    date: b.date ? new Date(b.date) : (existing ? existing.date : new Date()),
    source: b.source || 'manual',
    vat: b.vat,
    serviceCharge: b.serviceCharge,
    receiptTotal: b.receiptTotal ?? null,
    payer,
    diners: split.people.map((p) => ({
      name: p.name, settled: previous.get(p.name) || false,
      itemsShare: p.itemsShare, vatShare: p.vatShare, serviceShare: p.serviceShare, total: p.total,
    })),
  };
  let bill;
  if (existing) {
    existing.set(fields);
    bill = await existing.save();
    await Assignment.deleteMany({ bill: bill._id });
    await Item.deleteMany({ bill: bill._id });
  } else {
    bill = await Bill.create(fields);
  }

  const docs = await Item.insertMany(b.items.map((i, position) => ({
    bill: bill._id, name: i.name, qty: i.qty, unitPrice: i.unitPrice, lineTotal: i.lineTotal, position,
  })));
  const idByKey = new Map(b.items.map((i, k) => [i.key, docs[k]._id]));
  const rows = [];
  for (const person of split.people) {
    for (const line of person.lines) {
      rows.push({ bill: bill._id, item: idByKey.get(line.itemKey), dinerName: person.name, shareFraction: line.shareFraction, amount: line.amount });
    }
  }
  await Assignment.insertMany(rows);
  return bill;
}

router.get('/', async (req, res) => {
  const bills = await Bill.find({ owner: req.user.id }).sort('-createdAt').limit(50);
  res.json({ bills: bills.map((b) => ({ ...b.toJSON(), grandTotal: b.diners.reduce((a, d) => a + (d.total || 0), 0) })) });
});

router.post('/', billRules, validate, async (req, res) => {
  const bill = await saveBill(req, null);
  res.status(201).json(await billView(bill));
});

router.get('/:id', param('id').isMongoId().withMessage('Bill not found.'), validate, async (req, res) => {
  const bill = await ownedBill(req, res); if (!bill) return;
  res.json(await billView(bill));
});

router.put('/:id', param('id').isMongoId().withMessage('Bill not found.'), billRules, validate, async (req, res) => {
  const bill = await ownedBill(req, res); if (!bill) return;
  await saveBill(req, bill);
  res.json(await billView(bill));
});

// Mark one person's share as paid (or not paid) to whoever paid the restaurant.
router.patch('/:id/settle',
  param('id').isMongoId().withMessage('Bill not found.'),
  body('name').isString().trim().notEmpty(),
  body('settled').isBoolean().toBoolean(),
  validate,
  async (req, res) => {
    const bill = await ownedBill(req, res); if (!bill) return;
    const diner = bill.diners.find((d) => d.name === req.body.name);
    if (!diner) return res.status(404).json({ error: 'That person is not on this bill.' });
    diner.settled = req.body.settled;
    await bill.save();
    return res.json(await billView(bill));
  });

router.delete('/:id', param('id').isMongoId().withMessage('Bill not found.'), validate, async (req, res) => {
  const bill = await ownedBill(req, res); if (!bill) return;
  await Assignment.deleteMany({ bill: bill._id });
  await Item.deleteMany({ bill: bill._id });
  await bill.deleteOne();
  res.status(204).end();
});

module.exports = router;
module.exports.saveBill = saveBill;
