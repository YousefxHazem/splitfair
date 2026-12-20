'use strict';
const express = require('express');
const { body, param } = require('express-validator');
const { Group, GroupMember, Bill } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = express.Router();
router.use(requireAuth);

const memberRules = [
  body('name').trim().isLength({ min: 1, max: 60 }).withMessage('Give the group a name.'),
  body('members').isArray({ min: 1, max: 30 }).withMessage('A group needs at least one member.'),
  body('members.*').isString().trim().isLength({ min: 1, max: 40 }).withMessage('Member names must be 1 to 40 characters.'),
];

function cleanNames(list) {
  const seen = new Set();
  return list.map((n) => n.trim()).filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()));
}

async function withMembers(groups) {
  const members = await GroupMember.find({ group: { $in: groups.map((g) => g._id) } }).sort('position');
  return groups.map((g) => ({ ...g.toObject(), members: members.filter((m) => String(m.group) === String(g._id)).map((m) => m.name) }));
}

// Loads a group and makes sure the caller owns it (FR-14).
async function ownedGroup(req, res) {
  const group = await Group.findById(req.params.id);
  if (!group) { res.status(404).json({ error: 'Group not found.' }); return null; }
  if (String(group.owner) !== req.user.id) { res.status(403).json({ error: 'Only the owner of this group can change it.' }); return null; }
  return group;
}

router.get('/', async (req, res) => {
  const groups = await Group.find({ owner: req.user.id }).sort('-updatedAt');
  res.json({ groups: await withMembers(groups) });
});

router.post('/', memberRules, validate, async (req, res) => {
  const group = await Group.create({ owner: req.user.id, name: req.body.name });
  const names = cleanNames(req.body.members);
  await GroupMember.insertMany(names.map((name, position) => ({ group: group._id, name, position })));
  const [full] = await withMembers([group]);
  res.status(201).json({ group: full });
});

router.get('/:id', param('id').isMongoId().withMessage('Group not found.'), validate, async (req, res) => {
  const group = await ownedGroup(req, res); if (!group) return;
  const [full] = await withMembers([group]);
  res.json({ group: full });
});

router.put('/:id', param('id').isMongoId().withMessage('Group not found.'), memberRules, validate, async (req, res) => {
  const group = await ownedGroup(req, res); if (!group) return;
  group.name = req.body.name;
  await group.save();
  await GroupMember.deleteMany({ group: group._id });
  const names = cleanNames(req.body.members);
  await GroupMember.insertMany(names.map((name, position) => ({ group: group._id, name, position })));
  const [full] = await withMembers([group]);
  res.json({ group: full });
});

router.delete('/:id', param('id').isMongoId().withMessage('Group not found.'), validate, async (req, res) => {
  const group = await ownedGroup(req, res); if (!group) return;
  await GroupMember.deleteMany({ group: group._id });
  await Bill.updateMany({ group: group._id }, { $set: { group: null } });
  await group.deleteOne();
  res.status(204).end();
});

module.exports = router;
