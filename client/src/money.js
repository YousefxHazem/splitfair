// Money is kept in whole fils (1 BD = 1000 fils), exactly like the server.
export function bd(fils) {
  if (fils == null || Number.isNaN(fils)) return '';
  const sign = fils < 0 ? '-' : '';
  const abs = Math.abs(fils);
  return `${sign}${Math.floor(abs / 1000)}.${String(abs % 1000).padStart(3, '0')}`;
}

export function toFils(text) {
  const t = String(text ?? '').trim();
  if (t === '') return 0;
  if (!/^\d+(\.\d{0,3})?$/.test(t)) return NaN;
  const [w, f = ''] = t.split('.');
  return Number(w) * 1000 + Number(f.padEnd(3, '0'));
}

export const formatDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
