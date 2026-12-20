// In-browser stand-in for the SplitFair server, used by the live Claude link.
// It answers the same paths with the same shapes as the Express API, so the
// pages are unchanged. Data is saved per viewer in the artifact database when
// it is available, otherwise in this browser.
import { computeSplit, receiptDifference, toFils } from './splitEngine.js';
import { SAMPLES } from './samples.js';

const DEMO = { name: 'Yousef', email: 'yousef@splitfair.bh', password: 'SplitFair2026' };
const LOCAL_KEY = 'splitfair.live.store';
const TOKEN_KEY = 'splitfair.live.token';

const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
const now = () => new Date().toISOString();
async function sha256(data) {
  const buf = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function fail(status, message, details) { const e = new Error(message); e.status = status; e.details = details; throw e; }

/* ---------- storage ---------- */
let state = null;
let dbDoc = null;
let saving = Promise.resolve();
let loading = null;

function claudeUse(name) {
  if (!window.claude?.use) return Promise.resolve(null);
  return Promise.race([window.claude.use(name).catch(() => null), new Promise((r) => setTimeout(() => r(null), 10000))]);
}

async function load() {
  if (state) return state;
  if (!loading) {
    loading = (async () => {
      const [db, user] = await Promise.all([claudeUse('db'), claudeUse('user')]);
      const uid = user ? await user.id().catch(() => null) : null;
      if (db && uid) {
        try {
          dbDoc = db.doc(`data/users/${uid}/store`);
          const snap = await dbDoc.get();
          const data = snap.exists ? snap.data() : null;
          state = data?.json ? JSON.parse(data.json) : null;
        } catch { dbDoc = null; }
      }
      if (!state && !dbDoc) state = safe(() => JSON.parse(localStorage.getItem(LOCAL_KEY)), null);
      if (!state) { state = await seed(); persist(); }
      return state;
    })();
  }
  return loading;
}

function persist() {
  const json = JSON.stringify(state);
  saving = saving.then(async () => {
    if (dbDoc) { try { await dbDoc.set({ json, savedAt: now() }); return; } catch { /* keep a local copy below */ } }
    safe(() => localStorage.setItem(LOCAL_KEY, json));
  });
  return saving;
}

const memToken = { value: safe(() => localStorage.getItem(TOKEN_KEY), null) };
export const tokenStore = {
  get: () => memToken.value,
  set: (t) => { memToken.value = t || null; safe(() => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY))); },
};

/* ---------- demo data (same as server/src/seed.js, plus one finished bill) ---------- */
async function seed() {
  const s = { users: [], groups: [], bills: [] };
  const user = { _id: newId(), name: DEMO.name, email: DEMO.email, passwordHash: await sha256(DEMO.password), createdAt: now() };
  s.users.push(user);
  const crew = { _id: newId(), owner: user._id, name: 'Friday Dinner Crew', members: ['Yousef', 'Khalid', 'Sara', 'Yaqoob'], updatedAt: now() };
  s.groups.push(crew, { _id: newId(), owner: user._id, name: 'Uni Friends', members: ['Yousef', 'Fatima', 'Hamad'], updatedAt: now() });
  const r = validateReading(SAMPLES[0].extraction);
  const who = [['Yousef', 'Khalid', 'Sara', 'Yaqoob'], ['Yousef', 'Khalid', 'Sara', 'Yaqoob'], ['Khalid', 'Sara'], ['Yousef', 'Yaqoob'], ['Khalid'], ['Sara'], ['Khalid', 'Sara'], ['Yousef', 'Yaqoob']];
  const items = r.items.map((i, k) => ({ ...i, key: `s${k}` }));
  saveBill(s, user._id, {
    restaurant: r.restaurant, date: r.date, source: 'demo', groupId: crew._id, diners: crew.members, payer: 'Yousef',
    items, assignments: Object.fromEntries(items.map((i, k) => [i.key, who[k] || ['Yousef']])),
    vat: r.vat, serviceCharge: r.serviceCharge, receiptTotal: r.receiptTotal,
  }, null);
  s.bills[0].diners.find((d) => d.name === 'Yaqoob').settled = true;
  return s;
}

/* ---------- receipt reading ---------- */
function validateReading(raw) {
  const warnings = []; const items = [];
  for (const line of raw.items || []) {
    const name = String(line.name || '').trim().slice(0, 80);
    const qty = Number.isInteger(line.qty) && line.qty > 0 ? line.qty : 1;
    let lineTotal = toFils(String(line.line_total ?? ''));
    let unitPrice = toFils(String(line.unit_price ?? ''));
    if (Number.isNaN(lineTotal) && !Number.isNaN(unitPrice)) lineTotal = unitPrice * qty;
    if (Number.isNaN(unitPrice) && !Number.isNaN(lineTotal)) unitPrice = Math.round(lineTotal / qty);
    if (!name || Number.isNaN(lineTotal)) { warnings.push(`A line could not be read: "${name || '?'}"`); continue; }
    if (unitPrice * qty !== lineTotal) warnings.push(`Check "${name}": ${qty} x price does not equal the line total.`);
    items.push({ name, qty, unitPrice, lineTotal });
  }
  const vat = toFils(String(raw.vat ?? '0')); const serviceCharge = toFils(String(raw.service_charge ?? '0')); const total = toFils(String(raw.total ?? ''));
  const result = {
    restaurant: String(raw.restaurant || '').trim().slice(0, 80),
    date: /^\d{4}-\d{2}-\d{2}$/.test(raw.date || '') ? raw.date : null,
    items, vat: Number.isNaN(vat) ? 0 : vat, serviceCharge: Number.isNaN(serviceCharge) ? 0 : serviceCharge,
    receiptTotal: Number.isNaN(total) ? null : total, warnings,
  };
  if (result.receiptTotal != null) {
    const sum = items.reduce((a, i) => a + i.lineTotal, 0) + result.vat + result.serviceCharge;
    if (sum !== result.receiptTotal) warnings.push('The lines do not add up to the printed total. Please check the table.');
  }
  return result;
}

const PROMPT = [
  'This is a photo of a restaurant receipt from Bahrain. Prices are in Bahraini dinars with three decimals (fils).',
  'List every food and drink line. Keep item names short and as printed.',
  'Do not list subtotal, VAT, service charge, discount or total lines as items.',
  'If a line shows a quantity, give the unit price and the line total. Write amounts as strings with digits only, for example "3.450".',
  'If something cannot be read, give your best reading; the user will check every line.',
  'Answer with JSON only, in exactly this shape:',
  '{"restaurant":"","date":"YYYY-MM-DD or empty","currency":"BHD","items":[{"name":"","qty":1,"unit_price":"0.000","line_total":"0.000"}],"vat":"0","service_charge":"0","total":"0.000"}',
].join(' ');

let sampleApi;
async function aiReader() {
  if (sampleApi === undefined) {
    const s = await claudeUse('sample');
    const limits = s ? await s.limits().catch(() => null) : null;
    sampleApi = s && limits?.images ? s : null;
  }
  return sampleApi;
}

async function extract(file) {
  if (!file) fail(400, 'Choose a photo of the receipt first.');
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) fail(415, 'Please upload a JPG, PNG or WebP photo.');
  const started = Date.now();
  const hash = await sha256(await file.arrayBuffer());
  const known = SAMPLES.find((s) => s.hash === hash);
  if (known) return { ...validateReading(known.extraction), source: 'demo', ms: Date.now() - started };
  const ai = await aiReader();
  if (!ai) fail(503, 'Reading new receipts needs Claude, which is not available in this view. Try a sample receipt, or add the items by hand.');
  let raw;
  try { raw = await ai.json(PROMPT, { images: [file], modelTier: 'default', cache: false }); } catch (e) {
    if (e?.code === 'not_granted') { sampleApi = null; fail(403, 'Claude was not allowed to read the photo. You can add the items by hand.'); }
    if (e?.code === 'rate_limited') fail(429, 'Claude is busy. Please wait a minute and try again, or add the items by hand.');
    fail(502, 'The receipt could not be read. Please try a clearer photo or add the items by hand.');
  }
  return { ...validateReading(raw || {}), source: 'ai', ms: Date.now() - started };
}

/* ---------- bills ---------- */
function status(bill) {
  const others = bill.diners.filter((d) => d.name !== bill.payer && d.total > 0);
  return others.length && others.every((d) => d.settled) ? 'settled' : 'open';
}
const billJSON = (b) => { const { items, ...rest } = b; return { ...rest, id: b._id, status: status(b) }; };

function billView(b) {
  const assignments = Object.fromEntries(b.items.map((i) => [i._id, i.diners]));
  const split = computeSplit({ diners: b.diners.map((d) => d.name), items: b.items.map((i) => ({ key: i._id, name: i.name, lineTotal: i.lineTotal })), assignments, vat: b.vat, serviceCharge: b.serviceCharge, payer: b.payer });
  const settled = new Map(b.diners.map((d) => [d.name, d.settled]));
  return {
    bill: billJSON(b), items: b.items.map((i) => ({ ...i })),
    people: split.people.map((p) => ({ ...p, settled: settled.get(p.name) || p.name === b.payer })),
    transfers: split.transfers.map((t) => ({ ...t, settled: settled.get(t.from) })),
    itemsTotal: split.itemsTotal, grandTotal: split.grandTotal,
    difference: receiptDifference({ items: b.items, vat: b.vat, serviceCharge: b.serviceCharge, receiptTotal: b.receiptTotal }),
  };
}

function checkBillInput(s, uid, b) {
  if (!Array.isArray(b.diners) || b.diners.length < 1 || b.diners.length > 30) fail(400, 'Add at least one diner.');
  if (b.diners.some((d) => typeof d !== 'string' || !d.trim() || d.trim().length > 40)) fail(400, 'Diner names must be 1 to 40 characters.');
  if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > 100) fail(400, 'The bill needs at least one item.');
  for (const i of b.items) {
    if (!String(i.name || '').trim()) fail(400, 'Every item needs a name.');
    if (!(Number.isInteger(i.qty) && i.qty >= 1 && i.qty <= 99)) fail(400, 'Quantity must be between 1 and 99.');
    if (!Number.isInteger(i.unitPrice) || i.unitPrice < 0 || !Number.isInteger(i.lineTotal)) fail(400, 'Prices must be zero or more.');
    if (i.unitPrice * i.qty !== i.lineTotal) fail(422, `"${i.name}": quantity times price does not equal the line total.`);
  }
  for (const [k, msg] of [['vat', 'VAT must be zero or more.'], ['serviceCharge', 'Service charge must be zero or more.']]) {
    if (!Number.isInteger(b[k]) || b[k] < 0) fail(400, msg);
  }
  if (b.groupId && !s.groups.some((g) => g._id === b.groupId && g.owner === uid)) fail(400, 'Unknown group.');
}

function saveBill(s, uid, b, existing) {
  checkBillInput(s, uid, b);
  const diners = b.diners.map((d) => d.trim());
  const payer = b.payer && diners.includes(b.payer.trim()) ? b.payer.trim() : null;
  let split;
  try { split = computeSplit({ diners, items: b.items, assignments: b.assignments || {}, vat: b.vat, serviceCharge: b.serviceCharge, payer }); } catch (e) { fail(e.status || 422, e.message, e.details); }
  const previous = existing ? new Map(existing.diners.map((d) => [d.name, d.settled])) : new Map();
  const items = b.items.map((i, position) => ({
    _id: newId(), name: i.name.trim(), qty: i.qty, unitPrice: i.unitPrice, lineTotal: i.lineTotal, position,
    diners: split.people.filter((p) => p.lines.some((l) => l.itemKey === i.key)).map((p) => p.name),
  }));
  const bill = {
    _id: existing?._id || newId(), owner: uid, group: b.groupId || null, restaurant: (b.restaurant || '').trim().slice(0, 80),
    date: b.date ? new Date(b.date).toISOString() : (existing?.date || now()), currency: 'BHD', source: b.source || 'manual',
    vat: b.vat, serviceCharge: b.serviceCharge, receiptTotal: b.receiptTotal ?? null, payer,
    diners: split.people.map((p) => ({ name: p.name, settled: previous.get(p.name) || false, itemsShare: p.itemsShare, vatShare: p.vatShare, serviceShare: p.serviceShare, total: p.total })),
    items, createdAt: existing?.createdAt || now(), updatedAt: now(),
  };
  if (existing) s.bills[s.bills.indexOf(existing)] = bill; else s.bills.unshift(bill);
  return bill;
}

/* ---------- groups ---------- */
function cleanNames(list) {
  const seen = new Set();
  return list.map((n) => String(n).trim()).filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()));
}
function checkGroup(b) {
  if (!String(b.name || '').trim() || b.name.trim().length > 60) fail(400, 'Give the group a name.');
  if (!Array.isArray(b.members) || b.members.length < 1 || b.members.length > 30) fail(400, 'A group needs at least one member.');
  if (b.members.some((m) => typeof m !== 'string' || !m.trim() || m.trim().length > 40)) fail(400, 'Member names must be 1 to 40 characters.');
}

/* ---------- router ---------- */
const publicUser = (u) => ({ _id: u._id, id: u._id, name: u.name, email: u.email });

async function route(method, path, body, form) {
  const s = await load();
  const [, a, b, c] = path.split('?')[0].split('/');
  const authUser = () => {
    const u = s.users.find((x) => x._id === tokenStore.get());
    if (!u) { const had = !!tokenStore.get(); tokenStore.set(null); if (had) window.dispatchEvent(new Event('splitfair:signedout')); fail(401, 'Please sign in.'); }
    return u;
  };

  if (a === 'auth') {
    if (method === 'POST' && b === 'register') {
      const name = String(body.name || '').trim(); const email = String(body.email || '').trim().toLowerCase();
      if (!name || name.length > 40) fail(400, 'Please enter your name.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Please enter a valid e-mail address.');
      if (String(body.password || '').length < 8) fail(400, 'The password must be at least 8 characters.');
      if (s.users.some((u) => u.email === email)) fail(409, 'An account with this e-mail already exists.');
      const u = { _id: newId(), name, email, passwordHash: await sha256(body.password), createdAt: now() };
      s.users.push(u); await persist();
      return { token: u._id, user: publicUser(u) };
    }
    if (method === 'POST' && b === 'login') {
      const u = s.users.find((x) => x.email === String(body.email || '').trim().toLowerCase());
      if (!u || u.passwordHash !== await sha256(String(body.password || ''))) fail(401, 'The e-mail or password is not correct.');
      return { token: u._id, user: publicUser(u) };
    }
    if (method === 'GET' && b === 'me') return { user: publicUser(authUser()) };
  }

  const me = authUser();

  if (a === 'receipts') {
    if (method === 'GET' && b === 'mode') return { mode: (await aiReader()) ? 'ai' : 'demo' };
    if (method === 'POST' && b === 'extract') return extract(form?.get('photo'));
  }

  if (a === 'groups') {
    const mine = s.groups.filter((g) => g.owner === me._id);
    if (!b && method === 'GET') return { groups: [...mine].sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)) };
    if (!b && method === 'POST') {
      checkGroup(body);
      const g = { _id: newId(), owner: me._id, name: body.name.trim(), members: cleanNames(body.members), updatedAt: now() };
      s.groups.push(g); await persist(); return { group: g };
    }
    const g = s.groups.find((x) => x._id === b);
    if (!g) fail(404, 'Group not found.');
    if (g.owner !== me._id) fail(403, 'Only the owner of this group can change it.');
    if (method === 'GET') return { group: g };
    if (method === 'PUT') { checkGroup(body); g.name = body.name.trim(); g.members = cleanNames(body.members); g.updatedAt = now(); await persist(); return { group: g }; }
    if (method === 'DELETE') {
      s.groups = s.groups.filter((x) => x !== g);
      for (const bill of s.bills) if (bill.group === g._id) bill.group = null;
      await persist(); return null;
    }
  }

  if (a === 'bills') {
    if (!b && method === 'GET') {
      const list = s.bills.filter((x) => x.owner === me._id).slice(0, 50);
      return { bills: list.map((x) => ({ ...billJSON(x), grandTotal: x.diners.reduce((t, d) => t + (d.total || 0), 0) })) };
    }
    if (!b && method === 'POST') { const bill = saveBill(s, me._id, body, null); await persist(); return billView(bill); }
    const bill = s.bills.find((x) => x._id === b && x.owner === me._id);
    if (!bill) fail(404, 'Bill not found.');
    if (method === 'GET' && !c) return billView(bill);
    if (method === 'PUT' && !c) { const nb = saveBill(s, me._id, body, bill); await persist(); return billView(nb); }
    if (method === 'PATCH' && c === 'settle') {
      const d = bill.diners.find((x) => x.name === body.name);
      if (!d) fail(404, 'That person is not on this bill.');
      d.settled = !!body.settled; await persist(); return billView(bill);
    }
    if (method === 'DELETE' && !c) { s.bills = s.bills.filter((x) => x !== bill); await persist(); return null; }
  }
  fail(404, 'Not found.');
}

export async function api(path, { method = 'GET', body, form } = {}) {
  try {
    const data = await route(method, path, body ? JSON.parse(JSON.stringify(body)) : {}, form);
    return data == null ? null : JSON.parse(JSON.stringify(data));
  } catch (e) {
    if (e.status) throw e;
    const err = new Error('Something went wrong. Please try again.'); err.status = 500; throw err;
  }
}

export const DEMO_ACCOUNT = DEMO;
