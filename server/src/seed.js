'use strict';
// Demonstration data: one account, two saved groups and one finished bill.
const bcrypt = require('bcryptjs');
const { User, Group, GroupMember } = require('./models');

const DEMO = { name: 'Yousef', email: 'yousef@splitfair.bh', password: 'SplitFair2026' };

async function seed() {
  if (await User.exists({ email: DEMO.email })) return;
  const user = await User.create({ name: DEMO.name, email: DEMO.email, passwordHash: await bcrypt.hash(DEMO.password, 12) });
  const groups = [
    { name: 'Friday Dinner Crew', members: ['Yousef', 'Khalid', 'Sara', 'Yaqoob'] },
    { name: 'Uni Friends', members: ['Yousef', 'Fatima', 'Hamad'] },
  ];
  let crew = null;
  for (const g of groups) {
    const group = await Group.create({ owner: user._id, name: g.name });
    await GroupMember.insertMany(g.members.map((name, position) => ({ group: group._id, name, position })));
    if (!crew) crew = { group, members: g.members };
  }
  await seedFinishedBill(user, crew);
}

// One finished bill, from Claude's saved reading of the first sample receipt,
// so the summary page has something real to show straight away.
async function seedFinishedBill(user, crew) {
  const { ReceiptReader } = require('./services/receiptReader');
  const { saveBill } = require('./routes/bills');
  const { Bill } = require('./models');
  const sample = require('./services/demoReceipts').all()[0];
  if (!sample) return;
  const r = new ReceiptReader({ apiKey: '' }).validate(sample.extraction);
  const items = r.items.map((i, k) => ({ ...i, key: `s${k}` }));
  const everyone = crew.members;
  const who = [everyone, everyone, ['Khalid', 'Sara'], ['Yousef', 'Yaqoob'], ['Khalid'], ['Sara'], ['Khalid', 'Sara'], ['Yousef', 'Yaqoob']];
  const bill = await saveBill({ user: { id: String(user._id) }, body: {
    restaurant: r.restaurant, date: r.date, source: 'demo', groupId: crew.group._id, diners: everyone, payer: 'Yousef',
    items, assignments: Object.fromEntries(items.map((i, k) => [i.key, who[k] || ['Yousef']])),
    vat: r.vat, serviceCharge: r.serviceCharge, receiptTotal: r.receiptTotal,
  } }, null);
  await Bill.updateOne({ _id: bill._id, 'diners.name': 'Yaqoob' }, { $set: { 'diners.$.settled': true } });
}

module.exports = { seed, DEMO };

if (require.main === module) {
  const db = require('./db');
  db.connect().then(seed).then(() => { console.log('Seeded'); return db.disconnect(); });
}
