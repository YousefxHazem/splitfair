'use strict';
// The five main splitting scenarios, each checked to the last fils.
const test = require('node:test');
const assert = require('node:assert/strict');
const { computeSplit, allocate, splitEqually, toFils, formatBD } = require('../src/services/splitEngine');

const item = (key, name, lineTotal) => ({ key, name, lineTotal });
const totals = (r) => Object.fromEntries(r.people.map((p) => [p.name, p.total]));

test('Scenario 1: equal split when everyone shares everything', () => {
  const r = computeSplit({
    diners: ['A', 'B', 'C', 'D'],
    items: [item('1', 'Family platter', 20000)],
    assignments: { 1: ['A', 'B', 'C', 'D'] },
    vat: 2000, serviceCharge: 0,
  });
  assert.deepEqual(totals(r), { A: 5500, B: 5500, C: 5500, D: 5500 });
  assert.equal(r.grandTotal, 22000);
});

test('Scenario 2: fully itemised split, one person per item', () => {
  const r = computeSplit({
    diners: ['A', 'B'],
    items: [item('1', 'Steak', 12000), item('2', 'Soft drink', 2000)],
    assignments: { 1: ['A'], 2: ['B'] },
    vat: 0, serviceCharge: 0,
  });
  assert.deepEqual(totals(r), { A: 12000, B: 2000 });
});

test('Scenario 3: shared dish split only among the people who shared it', () => {
  const r = computeSplit({
    diners: ['A', 'B', 'C', 'D'],
    items: [item('1', 'Hummus', 1800), item('2', 'Grill', 7900), item('3', 'Tawook', 4200)],
    assignments: { 1: ['A', 'B', 'C'], 2: ['D'], 3: ['A'] },
    vat: 0, serviceCharge: 0,
  });
  assert.deepEqual(totals(r), { A: 4800, B: 600, C: 600, D: 7900 });
});

test('Scenario 4: VAT and service charge follow what each person ordered', () => {
  const r = computeSplit({
    diners: ['A', 'B'],
    items: [item('1', 'Ribeye', 15000), item('2', 'Salad', 5000)],
    assignments: { 1: ['A'], 2: ['B'] },
    vat: 2200, serviceCharge: 2000,
  });
  const a = r.people[0]; const b = r.people[1];
  assert.equal(a.serviceShare, 1500); assert.equal(b.serviceShare, 500);
  assert.equal(a.vatShare, 1650); assert.equal(b.vatShare, 550);
  assert.equal(a.total + b.total, 24200);
});

test('Scenario 5: uneven group and prices that do not divide evenly still add up exactly', () => {
  const r = computeSplit({
    diners: ['A', 'B', 'C'],
    items: [item('1', 'Mezze', 1000), item('2', 'Bread', 100), item('3', 'Tea', 900)],
    assignments: { 1: ['A', 'B', 'C'], 2: ['A', 'B', 'C'], 3: ['B'] },
    vat: 200, serviceCharge: 77, payer: 'A',
  });
  const sum = r.people.reduce((s, p) => s + p.total, 0);
  assert.equal(sum, 1000 + 100 + 900 + 200 + 77);
  for (const p of r.people) assert.ok(Number.isInteger(p.total));
  // no one is more than 1 fils away from an exact equal share of a shared dish
  const mezze = r.people.map((p) => p.lines.find((l) => l.name === 'Mezze').amount);
  assert.ok(Math.max(...mezze) - Math.min(...mezze) <= 1);
  assert.deepEqual(r.transfers.map((t) => t.from), ['B', 'C']);
});

test('the real Beit Al Mezze receipt splits to the printed total', () => {
  const r = computeSplit({
    diners: ['Yousef', 'Khalid', 'Sara', 'Yaqoob'],
    items: [item('1', 'Hummus', 1800), item('2', 'Moutabal', 1800), item('3', 'Fattoush', 2200),
      item('4', 'Mixed Grill', 7900), item('5', 'Shish Tawook', 4200), item('6', 'Lamb Kofta', 4500),
      item('7', 'Lemon Mint x2', 3000), item('8', 'Pepsi x2', 1200)],
    assignments: { 1: ['Yousef', 'Khalid', 'Sara', 'Yaqoob'], 2: ['Yousef', 'Khalid', 'Sara', 'Yaqoob'],
      3: ['Khalid', 'Sara'], 4: ['Yousef', 'Yaqoob'], 5: ['Khalid'], 6: ['Sara'], 7: ['Khalid', 'Sara'], 8: ['Yousef', 'Yaqoob'] },
    vat: 2660, serviceCharge: 0, payer: 'Yousef',
  });
  assert.equal(r.grandTotal, 29260);
});

test('items nobody was given are reported by name', () => {
  assert.throws(() => computeSplit({
    diners: ['A'], items: [item('1', 'Tea', 300), item('2', 'Cake', 1200)], assignments: { 1: ['A'] },
  }), (e) => e.status === 422 && e.details.unassigned[0] === 'Cake');
});

test('a diner who is not on the bill is rejected', () => {
  assert.throws(() => computeSplit({ diners: ['A'], items: [item('1', 'Tea', 300)], assignments: { 1: ['Z'] } }), /not one of the diners/);
});

test('helpers: allocate, splitEqually, toFils, formatBD', () => {
  assert.deepEqual(allocate(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(allocate(0, [5, 5]), [0, 0]);
  assert.deepEqual(splitEqually(100, 3, 1), [33, 34, 33]);
  assert.equal(toFils('12.35'), 12350);
  assert.equal(toFils('0.005'), 5);
  assert.ok(Number.isNaN(toFils('1.2345')));
  assert.ok(Number.isNaN(toFils('-1')));
  assert.equal(formatBD(29260), '29.260');
});
