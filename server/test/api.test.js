'use strict';
// End-to-end API tests against a real (temporary) MongoDB.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { createApp } = require('../src/app');

let mongo; let app; let token; let otherToken; let groupId; let billId;
const demo = (f) => path.join(__dirname, '..', 'demo', f);
const auth = (t = token) => ({ Authorization: `Bearer ${t}` });

test.before(async () => {
  mongo = await MongoMemoryServer.create({ binary: { version: '7.0.14' } });
  await mongoose.connect(mongo.getUri('splitfair-test'));
  app = createApp();
});
test.after(async () => { await mongoose.disconnect(); await mongo.stop(); });

test('FR-1: register and log in', async () => {
  const reg = await request(app).post('/api/auth/register').send({ name: 'Yousef', email: 'm@test.bh', password: 'password123' });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.user.passwordHash, undefined);
  const login = await request(app).post('/api/auth/login').send({ email: 'm@test.bh', password: 'password123' });
  assert.equal(login.status, 200);
  token = login.body.token;
  const other = await request(app).post('/api/auth/register').send({ name: 'Other', email: 'o@test.bh', password: 'password123' });
  otherToken = other.body.token;
});

test('FR-1: wrong password and duplicate e-mail are refused', async () => {
  assert.equal((await request(app).post('/api/auth/login').send({ email: 'm@test.bh', password: 'nope12345' })).status, 401);
  assert.equal((await request(app).post('/api/auth/register').send({ name: 'Another', email: 'm@test.bh', password: 'password123' })).status, 409);
});

test('FR-2: protected routes need a valid token', async () => {
  assert.equal((await request(app).get('/api/bills')).status, 401);
  assert.equal((await request(app).get('/api/bills').set({ Authorization: 'Bearer forged.token.here' })).status, 401);
});

test('FR-3, FR-4: a sample receipt is read into items, VAT and total', async () => {
  const res = await request(app).post('/api/receipts/extract').set(auth()).attach('photo', demo('receiptSeefGrill.jpg'), { contentType: 'image/jpeg' });
  assert.equal(res.status, 200);
  assert.equal(res.body.items.length, 6);
  assert.equal(res.body.serviceCharge, 4110);
  assert.equal(res.body.vat, 4521);
  assert.equal(res.body.receiptTotal, 49731);
  assert.deepEqual(res.body.warnings, []);
});

test('FR-3: wrong file types and unknown photos get a clear message', async () => {
  const txt = await request(app).post('/api/receipts/extract').set(auth()).attach('photo', Buffer.from('hello'), { filename: 'a.txt', contentType: 'text/plain' });
  assert.equal(txt.status, 415);
  const other = await request(app).post('/api/receipts/extract').set(auth()).attach('photo', Buffer.from('not a sample'), { filename: 'x.jpg', contentType: 'image/jpeg' });
  assert.equal(other.status, 503);
  assert.match(other.body.error, /by hand/);
});

test('FR-11: save a named group', async () => {
  const res = await request(app).post('/api/groups').set(auth()).send({ name: 'Friday Dinner Crew', members: ['Yousef', 'Khalid', 'Sara', 'Yaqoob', 'sara'] });
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.group.members, ['Yousef', 'Khalid', 'Sara', 'Yaqoob']);
  groupId = res.body.group._id;
});

test('FR-14: only the owner can change or delete a group', async () => {
  const put = await request(app).put(`/api/groups/${groupId}`).set(auth(otherToken)).send({ name: 'Mine now', members: ['X'] });
  assert.equal(put.status, 403);
  const del = await request(app).delete(`/api/groups/${groupId}`).set(auth(otherToken));
  assert.equal(del.status, 403);
});

const billBody = () => ({
  restaurant: 'Beit Al Mezze', source: 'demo', groupId, payer: 'Yousef',
  diners: ['Yousef', 'Khalid', 'Sara'],
  items: [
    { key: 'a', name: 'Hummus', qty: 1, unitPrice: 1800, lineTotal: 1800 },
    { key: 'b', name: 'Mixed Grill', qty: 1, unitPrice: 7900, lineTotal: 7900 },
    { key: 'c', name: 'Lemon Mint', qty: 2, unitPrice: 1500, lineTotal: 3000 },
  ],
  assignments: { a: ['Yousef', 'Khalid', 'Sara'], b: ['Yousef'], c: ['Khalid', 'Sara'] },
  vat: 1270, serviceCharge: 0, receiptTotal: 13970,
});

test('FR-6 to FR-10, FR-13: bill with a shared dish, proportional VAT and a one-off diner list', async () => {
  const res = await request(app).post('/api/bills').set(auth()).send(billBody());
  assert.equal(res.status, 201);
  billId = res.body.bill._id;
  const t = Object.fromEntries(res.body.people.map((p) => [p.name, p.total]));
  assert.equal(t.Yousef + t.Khalid + t.Sara, 13970);
  assert.equal(res.body.difference, 0);
  assert.equal(res.body.transfers.length, 2);
  // the saved group still has four members; this bill had only three
  const g = await request(app).get(`/api/groups/${groupId}`).set(auth());
  assert.equal(g.body.group.members.length, 4);
});

test('a bill with an item nobody took is refused', async () => {
  const body = billBody(); body.assignments.c = [];
  const res = await request(app).post('/api/bills').set(auth()).send(body);
  assert.equal(res.status, 422);
  assert.deepEqual(res.body.details.unassigned, ['Lemon Mint']);
});

test('a line where quantity times price is wrong is refused', async () => {
  const body = billBody(); body.items[2].lineTotal = 2000;
  assert.equal((await request(app).post('/api/bills').set(auth()).send(body)).status, 422);
});

test('mark shares as settled, and the bill becomes settled', async () => {
  let res = await request(app).patch(`/api/bills/${billId}/settle`).set(auth()).send({ name: 'Khalid', settled: true });
  assert.equal(res.body.bill.status, 'open');
  res = await request(app).patch(`/api/bills/${billId}/settle`).set(auth()).send({ name: 'Sara', settled: true });
  assert.equal(res.body.bill.status, 'settled');
});

test('other users cannot see someone else\'s bill', async () => {
  assert.equal((await request(app).get(`/api/bills/${billId}`).set(auth(otherToken))).status, 404);
});

test('FR-12: bills list and saved group reuse', async () => {
  const list = await request(app).get('/api/bills').set(auth());
  assert.equal(list.body.bills.length, 1);
  assert.equal(list.body.bills[0].grandTotal, 13970);
  const groups = await request(app).get('/api/groups').set(auth());
  assert.equal(groups.body.groups[0].name, 'Friday Dinner Crew');
});

test('a bill typed in by hand with no printed total is saved', async () => {
  const res = await request(app).post('/api/bills').set(auth())
    .send({ restaurant: '', diners: ['A', 'B'], payer: 'A', items: [{ key: 'x', name: 'Tea', qty: 2, unitPrice: 300, lineTotal: 600 }],
      assignments: { x: ['A', 'B'] }, vat: 60, serviceCharge: 0, receiptTotal: null });
  assert.equal(res.status, 201);
  assert.equal(res.body.grandTotal, 660);
});

test('repeated wrong sign-ins are slowed down by the rate limit', async () => {
  let last = 0;
  for (let i = 0; i < 32; i++) last = (await request(app).post('/api/auth/login').send({ email: 'm@test.bh', password: 'wrong-guess' })).status;
  assert.equal(last, 429);
});
