// Draws the result of a split as a picture for WhatsApp: the bill total,
// then one card per person with what they had and what they pay.
import { bd, formatDate } from './money';

const C = {
  bg: '#0A0A0B', card: '#161618', line: '#2C2C2F', text: '#F2F2F3', soft: '#BDBDC2', muted: '#8E8E93', green: '#34C759', orange: '#FF9F0A',
};
const FONT = "'Plus Jakarta Sans', system-ui, sans-serif";
const W = 1080; const PAD = 64; const CARD_PAD = 40;

function fit(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export async function drawSplitImage(data) {
  if (document.fonts?.load) {
    await Promise.all([400, 600, 700, 800].map((w) => document.fonts.load(`${w} 30px 'Plus Jakarta Sans'`).catch(() => {})));
  }
  const { bill, people, grandTotal } = data;
  const payer = bill.payer;
  const title = bill.restaurant || 'Bill';

  // Height: header + one card per person (row per item).
  const LINE = 46;
  const cardH = (p) => CARD_PAD * 2 + 64 + 22 + p.lines.length * LINE + 30 + 40;
  const headH = 300;
  const footH = payer ? 190 : 130;
  const H = headH + people.reduce((a, p) => a + cardH(p) + 24, 0) + footH;

  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';

  // Header
  let y = PAD + 30;
  ctx.fillStyle = C.muted; ctx.font = `600 30px ${FONT}`;
  ctx.fillText(fit(ctx, `${title} · ${formatDate(bill.date)} · ${people.length} people`, W - PAD * 2), PAD, y);
  y += 104;
  ctx.fillStyle = C.text; ctx.font = `800 96px ${FONT}`;
  const total = bd(grandTotal); ctx.fillText(total, PAD, y);
  const tw = ctx.measureText(total).width;
  ctx.fillStyle = C.muted; ctx.font = `700 38px ${FONT}`; ctx.fillText('BD', PAD + tw + 16, y);
  y += 62;
  ctx.fillStyle = C.soft; ctx.font = `500 32px ${FONT}`;
  ctx.fillText(payer ? `${payer} paid the restaurant. Here is what each person owes.` : 'Here is what each person pays.', PAD, y);
  y = headH;

  // One card per person
  for (const p of people) {
    const h = cardH(p);
    ctx.fillStyle = C.card; roundRect(ctx, PAD, y, W - PAD * 2, h, 28); ctx.fill();
    const L = PAD + CARD_PAD; const R = W - PAD - CARD_PAD;
    let cy = y + CARD_PAD + 44;
    // name + total
    ctx.fillStyle = C.text; ctx.font = `700 44px ${FONT}`; ctx.textAlign = 'left';
    ctx.fillText(fit(ctx, p.name, R - L - 300), L, cy);
    ctx.textAlign = 'right'; ctx.font = `800 52px ${FONT}`; ctx.fillText(bd(p.total), R, cy);
    ctx.textAlign = 'left';
    cy += 34;
    ctx.font = `600 26px ${FONT}`;
    if (p.name === payer) { ctx.fillStyle = C.muted; ctx.fillText('Paid the restaurant', L, cy); }
    else if (p.settled) { ctx.fillStyle = C.green; ctx.fillText('Paid back ✓', L, cy); }
    else if (payer) { ctx.fillStyle = C.orange; ctx.fillText(`Owes ${payer}`, L, cy); }
    cy += 28;
    ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(L, cy); ctx.lineTo(R, cy); ctx.stroke();
    cy += 8;
    // items
    for (const l of p.lines) {
      cy += LINE;
      ctx.font = `500 32px ${FONT}`; ctx.fillStyle = C.soft;
      const shared = l.sharedWith > 1 ? `  · shared by ${l.sharedWith}` : '';
      const nameW = ctx.measureText(l.name).width;
      ctx.fillText(fit(ctx, l.name, R - L - 200), L, cy);
      if (shared && nameW < R - L - 420) { ctx.fillStyle = C.muted; ctx.font = `500 26px ${FONT}`; ctx.fillText(shared, L + nameW, cy); }
      ctx.textAlign = 'right'; ctx.fillStyle = C.text; ctx.font = `600 32px ${FONT}`; ctx.fillText(bd(l.amount), R, cy); ctx.textAlign = 'left';
    }
    cy += 40;
    ctx.font = `500 26px ${FONT}`; ctx.fillStyle = C.muted;
    const extras = [`Food ${bd(p.itemsShare)}`, `VAT ${bd(p.vatShare)}`];
    if (p.serviceShare) extras.push(`Service ${bd(p.serviceShare)}`);
    ctx.fillText(extras.join('   ·   '), L, cy);
    y += h + 24;
  }

  // Footer
  y += 30;
  if (payer) {
    ctx.fillStyle = C.text; ctx.font = `700 34px ${FONT}`;
    ctx.fillText(`Please send your share to ${payer}.`, PAD, y); y += 60;
  }
  ctx.fillStyle = C.muted; ctx.font = `600 26px ${FONT}`;
  ctx.fillText(fit(ctx, 'Split with SplitFair · VAT and service follow what each person ordered', W - PAD * 2), PAD, y);

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
