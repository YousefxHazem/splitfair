'use strict';
// SplitFair splitting engine.
// All money is handled as whole fils (1 BD = 1000 fils) so that no rounding
// error can creep in through floating point arithmetic. Every function here
// is pure: same input, same output, no database access.

class SplitError extends Error {
  constructor(message, details) {
    super(message);
    this.name = 'SplitError';
    this.status = 422;
    this.details = details;
  }
}

// Divide `amount` fils into parts proportional to `weights`.
// Uses the largest remainder method, so the parts always add up to `amount`
// exactly. Ties are broken by position, which keeps the result deterministic.
function allocate(amount, weights) {
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  if (amount === 0 || totalWeight === 0) return weights.map(() => 0);
  const exact = weights.map((w) => (amount * w) / totalWeight);
  const parts = exact.map(Math.floor);
  let left = amount - parts.reduce((a, b) => a + b, 0);
  const order = exact
    .map((x, i) => ({ i, frac: x - Math.floor(x) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; left > 0; k++, left--) parts[order[k % order.length].i] += 1;
  return parts;
}

// Divide a shared item equally among the diners who shared it.
// The leftover fils (if the price does not divide evenly) go one each to the
// diners in turn, starting from a position that moves with every item, so the
// same person does not always absorb the extra fils.
function splitEqually(amount, count, startAt = 0) {
  const base = Math.floor(amount / count);
  let left = amount - base * count;
  const parts = new Array(count).fill(base);
  for (let k = 0; left > 0; k++, left--) parts[(startAt + k) % count] += 1;
  return parts;
}

/**
 * Calculate what every diner owes.
 * @param {object} bill
 * @param {string[]} bill.diners           names, in display order
 * @param {object[]} bill.items            { key, name, lineTotal } with lineTotal in fils
 * @param {object}   bill.assignments      item key -> array of diner names
 * @param {number}   bill.vat              VAT on the receipt, in fils
 * @param {number}   bill.serviceCharge    service charge on the receipt, in fils
 * @param {string}   [bill.payer]          the diner who paid the restaurant
 */
function computeSplit(bill) {
  const diners = bill.diners || [];
  const items = bill.items || [];
  const assignments = bill.assignments || {};
  const vat = bill.vat || 0;
  const service = bill.serviceCharge || 0;

  if (diners.length === 0) throw new SplitError('Add at least one diner.');
  if (new Set(diners).size !== diners.length) throw new SplitError('Two diners have the same name.');
  if (items.length === 0) throw new SplitError('The bill has no items.');
  for (const n of [vat, service]) {
    if (!Number.isInteger(n) || n < 0) throw new SplitError('VAT and service charge must be zero or more.');
  }

  const index = new Map(diners.map((d, i) => [d, i]));
  const itemsShare = new Array(diners.length).fill(0);
  const lines = diners.map(() => []);
  const unassigned = [];

  items.forEach((item, itemNo) => {
    if (!Number.isInteger(item.lineTotal) || item.lineTotal < 0) {
      throw new SplitError(`The price of "${item.name}" is not valid.`);
    }
    const who = [...new Set(assignments[item.key] || [])];
    if (who.length === 0) { unassigned.push(item.name); return; }
    for (const name of who) {
      if (!index.has(name)) throw new SplitError(`"${name}" is not one of the diners.`);
    }
    const ordered = who.map((n) => index.get(n)).sort((a, b) => a - b);
    const parts = splitEqually(item.lineTotal, ordered.length, itemNo % ordered.length);
    ordered.forEach((d, k) => {
      itemsShare[d] += parts[k];
      lines[d].push({
        itemKey: item.key,
        name: item.name,
        sharedWith: ordered.length,
        shareFraction: 1 / ordered.length,
        amount: parts[k],
      });
    });
  });

  if (unassigned.length) {
    throw new SplitError('Some items have not been given to anyone yet.', { unassigned });
  }

  // Tax and service charge follow what each person actually ordered.
  const vatShare = allocate(vat, itemsShare);
  const serviceShare = allocate(service, itemsShare);
  const itemsTotal = itemsShare.reduce((a, b) => a + b, 0);

  const people = diners.map((name, d) => ({
    name,
    itemsShare: itemsShare[d],
    vatShare: vatShare[d],
    serviceShare: serviceShare[d],
    total: itemsShare[d] + vatShare[d] + serviceShare[d],
    lines: lines[d],
  }));

  const grandTotal = people.reduce((a, p) => a + p.total, 0);
  const payer = bill.payer && index.has(bill.payer) ? bill.payer : null;
  const transfers = payer
    ? people.filter((p) => p.name !== payer && p.total > 0)
        .map((p) => ({ from: p.name, to: payer, amount: p.total }))
    : [];

  return { people, itemsTotal, vat, serviceCharge: service, grandTotal, payer, transfers };
}

// Check the numbers on the receipt add up. Returns the difference in fils
// (0 means items + VAT + service equals the printed total).
function receiptDifference({ items, vat = 0, serviceCharge = 0, receiptTotal }) {
  if (receiptTotal == null) return 0;
  const sum = items.reduce((a, i) => a + i.lineTotal, 0) + vat + serviceCharge;
  return receiptTotal - sum;
}

// "12.350" or 12.35 -> 12350 fils. Rejects more than three decimal places.
function toFils(value) {
  if (typeof value === 'number') value = String(value);
  if (typeof value !== 'string' || !/^\d+(\.\d{1,3})?$/.test(value.trim())) return NaN;
  const [whole, frac = ''] = value.trim().split('.');
  return Number(whole) * 1000 + Number(frac.padEnd(3, '0'));
}

function formatBD(fils) {
  const sign = fils < 0 ? '-' : '';
  const abs = Math.abs(fils);
  return `${sign}${Math.floor(abs / 1000)}.${String(abs % 1000).padStart(3, '0')}`;
}

module.exports = { computeSplit, allocate, splitEqually, receiptDifference, toFils, formatBD, SplitError };
