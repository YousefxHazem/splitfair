import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { bd, toFils } from '../money';
import { IconCamera, IconPhotos, IconType, IconUpload, Chevron } from '../components/Icons.jsx';

let seed = 0;
const newKey = () => `k${Date.now().toString(36)}${(seed++).toString(36)}`;
const blankLine = () => ({ key: newKey(), name: '', qty: 1, price: '' });
const STEPS = ['Receipt', 'Items', 'People', 'Who had what'];
const LIVE = import.meta.env.VITE_LIVE === '1';
const SAMPLE_FILES = [['Beit Al Mezze', 'receiptMezzeHouse.jpg'], ['Seef Grill Room', 'receiptSeefGrill.jpg'], ['Karak Corner', 'receiptKarakCorner.jpg']];
const today = () => new Date().toISOString().slice(0, 10);

// The four steps of a bill (activity diagram, Figure 4.9).
export default function NewBill() {
  const { id } = useParams();
  const nav = useNavigate();
  const [step, setStep] = useState(1);
  const [reached, setReached] = useState(1);
  const [bill, setBill] = useState({
    restaurant: '', date: today(), source: 'manual', lines: [], vat: '', service: '', total: '', warnings: [],
    groupId: null, diners: [], payer: '', assignments: {},
  });
  const [groups, setGroups] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => { api('/groups').then((d) => setGroups(d.groups)).catch(() => {}); }, []);
  useEffect(() => {
    if (!id) return;
    api(`/bills/${id}`).then((d) => {
      setBill({
        restaurant: d.bill.restaurant, date: d.bill.date.slice(0, 10), source: d.bill.source, warnings: [],
        lines: d.items.map((i) => ({ key: i._id, name: i.name, qty: i.qty, price: bd(i.unitPrice) })),
        vat: bd(d.bill.vat), service: bd(d.bill.serviceCharge), total: d.bill.receiptTotal == null ? '' : bd(d.bill.receiptTotal),
        groupId: d.bill.group, diners: d.bill.diners.map((x) => x.name), payer: d.bill.payer || '',
        assignments: Object.fromEntries(d.items.map((i) => [i._id, i.diners])),
      });
      setStep(4); setReached(4);
    }).catch((e) => setError(e.message));
  }, [id]);

  const update = (patch) => setBill((b) => ({ ...b, ...patch }));
  const go = (n) => { setError(''); setStep(n); setReached((r) => Math.max(r, n)); window.scrollTo(0, 0); };

  const items = useMemo(() => bill.lines.map((l) => {
    const unitPrice = toFils(l.price); const qty = Number(l.qty);
    return { key: l.key, name: l.name.trim(), qty, unitPrice, lineTotal: Number.isNaN(unitPrice) ? NaN : unitPrice * qty };
  }), [bill.lines]);

  async function calculate() {
    setSaving(true); setError('');
    const body = {
      restaurant: bill.restaurant, date: bill.date, source: bill.source, groupId: bill.groupId,
      diners: bill.diners, payer: bill.payer || null,
      items: items.map(({ key, name, qty, unitPrice, lineTotal }) => ({ key, name, qty, unitPrice, lineTotal })),
      assignments: bill.assignments, vat: toFils(bill.vat), serviceCharge: toFils(bill.service),
      receiptTotal: bill.total === '' ? null : toFils(bill.total),
    };
    try {
      const d = await api(id ? `/bills/${id}` : '/bills', { method: id ? 'PUT' : 'POST', body });
      nav(`/bills/${d.bill._id}`);
    } catch (e) { setError(e.details?.unassigned ? `${e.message} (${e.details.unassigned.join(', ')})` : e.message); setSaving(false); }
  }

  return (
    <div className="page">
      <div className="crumb">{id ? 'Edit split' : 'New bill'}{bill.restaurant ? ` · ${bill.restaurant}` : ''}</div>
      <div className="stepcount">Step {step} of 4</div>
      {step === 1 && <><h1>Add the receipt</h1><p className="lead">Upload a photo you already have, or take one now. You can also type the items yourself.</p></>}
      {step === 2 && <><h1>Check the items</h1><p className="lead">{bill.source === 'manual' ? 'Type each line from the receipt.' : 'Compare each line with the receipt and fix anything that was read wrongly.'}</p></>}
      {step === 3 && <><h1>Who is at the table?</h1><p className="lead">Start from a saved group or add names. Changes here only affect this bill.</p></>}
      {step === 4 && <><h1>Who had what?</h1><p className="lead">Pick a person, then tick everything they ate or shared. A shared dish is divided only between the people who ticked it.</p></>}
      <div className="steps">
        {STEPS.map((s, i) => (
          <button key={s} disabled={i + 1 > reached} onClick={() => go(i + 1)} className={i + 1 === step ? 'now' : i + 1 < reached || i + 1 < step ? 'done' : ''}><i />{s}</button>
        ))}
      </div>
      {error && <div className="banner error" role="alert">{error}</div>}
      {step === 1 && <ReceiptStep update={update} next={() => go(2)} setError={setError} />}
      {step === 2 && <ItemsStep bill={bill} items={items} update={update} back={() => go(1)} next={() => go(3)} />}
      {step === 3 && <PeopleStep bill={bill} groups={groups} update={update} back={() => go(2)} next={() => go(4)} />}
      {step === 4 && <AssignStep bill={bill} items={items} update={update} back={() => go(3)} calculate={calculate} saving={saving} />}
    </div>
  );
}

/* ---------- Step 1: receipt ---------- */
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

// Big phone photos are re-saved as a smaller JPEG before upload.
async function shrink(file) {
  if (file.size < 4 * 1024 * 1024) return file;
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 2400 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
}

function ReceiptStep({ update, next, setError }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [origin, setOrigin] = useState('');
  const [reading, setReading] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [mode, setMode] = useState('');
  const [over, setOver] = useState(false);
  const [camera, setCamera] = useState(false);
  const pick = useRef(null);
  const shoot = useRef(null);

  useEffect(() => { api('/receipts/mode').then((d) => setMode(d.mode)).catch(() => {}); }, []);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);
  useEffect(() => {
    if (!reading) return undefined;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [reading]);
  // Ctrl + V a screenshot anywhere on the page
  useEffect(() => {
    const onPaste = (e) => {
      const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
      if (f) choose(f, 'Pasted screenshot');
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  async function choose(f, from) {
    if (!f) return;
    setError('');
    if (/heic|heif/i.test(f.type) || /\.hei[cf]$/i.test(f.name)) {
      setError('This photo is in HEIC format. On an iPhone, pick it from Photos and it is converted for you, or take a screenshot of it.');
      return;
    }
    if (!OK_TYPES.includes(f.type)) { setError('Please choose a JPG, PNG or WebP photo.'); return; }
    const ready = await shrink(f).catch(() => f);
    setFile(ready); setOrigin(from); setPreview(URL.createObjectURL(ready));
  }

  async function read() {
    setReading(true); setSeconds(0); setError('');
    const form = new FormData(); form.append('photo', file);
    try {
      const d = await api('/receipts/extract', { method: 'POST', form });
      update({
        restaurant: d.restaurant, source: d.source, warnings: d.warnings, ...(d.date ? { date: d.date } : {}),
        lines: d.items.map((i) => ({ key: newKey(), name: i.name, qty: i.qty, price: bd(i.unitPrice) })),
        vat: bd(d.vat), service: bd(d.serviceCharge), total: d.receiptTotal == null ? '' : bd(d.receiptTotal),
      });
      next();
    } catch (e) { setError(e.message); } finally { setReading(false); }
  }

  function manual() { update({ source: 'manual', lines: [blankLine(), blankLine()], warnings: [], vat: '', service: '', total: '' }); next(); }
  const size = file ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : '';
  const useCamera = () => (navigator.mediaDevices?.getUserMedia ? setCamera(true) : shoot.current.click());

  return (
    <>
      {mode === 'demo' && <div className="banner info">{LIVE ? 'Claude cannot read photos in this view, so only the sample receipts below can be read. Any receipt can still be typed in.' : 'No AI key is set on this computer, so the three sample receipts in server/demo show the reading Claude made of them earlier. Add a key to read any receipt, or type one in.'}</div>}
      <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => { choose(e.target.files[0], 'From your photos'); e.target.value = ''; }} />
      <input ref={shoot} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { choose(e.target.files[0], 'Taken now'); e.target.value = ''; }} />
      <div className="two">
        <div>
          <div className={`drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files[0], 'Dropped in'); }}>
            <div className="icon"><IconUpload /></div>
            <strong>Drag a receipt photo here</strong>
            <span className="muted small">JPG, PNG or WebP, up to 8 MB</span>
            <div className="btns">
              <button className="btn" onClick={() => pick.current.click()}>Choose from computer</button>
              {!LIVE && <button className="btn ghost" onClick={useCamera}>Use the camera</button>}
            </div>
            <span className="muted small">or paste a screenshot with Ctrl + V</span>
          </div>
          <div className="choices">
            <div className="group">
              <button className="row" onClick={() => shoot.current.click()}><span className="av lg"><IconCamera /></span><div><div style={{ fontWeight: 700 }}>Take a photo</div><div className="sub">Opens the camera</div></div><span className="end"><Chevron /></span></button>
              <button className="row" onClick={() => pick.current.click()}><span className="av lg"><IconPhotos /></span><div><div style={{ fontWeight: 700 }}>Choose from Photos</div><div className="sub">Photos, screenshots or Files</div></div><span className="end"><Chevron /></span></button>
              <button className="row" onClick={manual}><span className="av lg"><IconType /></span><div><div style={{ fontWeight: 700 }}>Type the items myself</div><div className="sub">For when there is no receipt</div></div><span className="end"><Chevron /></span></button>
            </div>
          </div>
        </div>
        <div>
          {file && (
            <>
              <div className="cap">Selected</div>
              <div className="group preview">
                <img src={preview} alt="Receipt to read" />
                <div>
                  <div style={{ fontWeight: 600 }}>{file.name}</div>
                  <div className="muted small" style={{ marginTop: 4 }}>{size} · {origin}</div>
                  <div style={{ marginTop: 12, display: 'flex', gap: 14 }}>
                    <button className="linkbtn" onClick={() => pick.current.click()}>Replace</button>
                    <button className="linkbtn" onClick={() => { setFile(null); setPreview(''); }}>Remove</button>
                  </div>
                </div>
              </div>
              {reading && <div className="reading"><div className="progress"><span /></div><p className="muted small">Reading the receipt{mode === 'demo' ? ' (demo)' : ' with Claude'}... {seconds}s</p></div>}
            </>
          )}
          {LIVE && (
            <div style={{ marginBottom: 22, marginTop: file ? 22 : 0 }}>
              <div className="cap">No receipt to hand? Try a sample</div>
              <div className="samples">
                {SAMPLE_FILES.map(([label, name]) => (
                  <button key={name} className="btn ghost small" onClick={async () => {
                    try { const blob = await (await fetch(name)).blob(); choose(new File([blob], name, { type: 'image/jpeg' }), 'Sample receipt'); } catch { setError('The sample could not be loaded.'); }
                  }}>{label}</button>
                ))}
              </div>
            </div>
          )}
          <div className="cap" style={{ marginTop: file && !LIVE ? 22 : 0 }}>For a good reading</div>
          <div className="group">
            <div className="row soft small">The whole receipt is in the photo, from the first item to the total</div>
            <div className="row soft small">Flat, with no shadow or fold across the numbers</div>
            <div className="row soft small">Faded receipts read better without flash</div>
            <div className="row soft small">Screenshots of e-receipts work too</div>
          </div>
        </div>
      </div>
      {camera && <CameraModal onClose={() => setCamera(false)} onShot={(f) => { setCamera(false); choose(f, 'Taken with the camera'); }} fallback={() => { setCamera(false); shoot.current.click(); }} />}
      <div className="actionbar">
        <button className="linkbtn note" style={{ textAlign: 'left', fontSize: 14 }} onClick={manual}>Type the items myself</button>
        <button className="btn" onClick={read} disabled={!file || reading}>{reading ? 'Reading' : 'Read receipt'}</button>
      </div>
    </>
  );
}

// Laptop webcam: live view, then one frame saved as a JPEG.
function CameraModal({ onClose, onShot, fallback }) {
  const video = useRef(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let stream;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } } })
      .then((s) => { stream = s; video.current.srcObject = s; return video.current.play(); })
      .catch(() => setErr('The camera could not be opened. Check the browser permission, or choose a photo instead.'));
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, []);
  const capture = () => {
    const v = video.current; const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
    c.toBlob((b) => onShot(new File([b], 'camera-photo.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.9);
  };
  return (
    <div className="modal" role="dialog" aria-label="Camera">
      <div className="box">
        <h2>Hold the receipt up to the camera</h2>
        {err ? <div className="banner error">{err}</div> : <video ref={video} playsInline muted />}
        <div className="btns">
          <button className="btn ghost" onClick={err ? fallback : onClose}>{err ? 'Choose a photo' : 'Cancel'}</button>
          {!err && <button className="btn" onClick={capture}>Take photo</button>}
        </div>
      </div>
    </div>
  );
}

/* ---------- Step 2: items ---------- */
function ItemsStep({ bill, items, update, back, next }) {
  const setLine = (key, patch) => update({ lines: bill.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) });
  const remove = (key) => { const { [key]: _, ...rest } = bill.assignments; update({ lines: bill.lines.filter((l) => l.key !== key), assignments: rest }); };
  const vat = toFils(bill.vat); const service = toFils(bill.service); const total = bill.total === '' ? null : toFils(bill.total);
  const itemsTotal = items.reduce((a, i) => a + (Number.isNaN(i.lineTotal) ? 0 : i.lineTotal), 0);
  const sum = itemsTotal + (vat || 0) + (service || 0);
  const bad = items.length === 0 || items.some((i) => !i.name || Number.isNaN(i.lineTotal) || !(i.qty >= 1 && i.qty <= 99)) || [vat, service, total].some((n) => Number.isNaN(n));
  const diff = total == null || Number.isNaN(total) ? null : total - sum;

  return (
    <>
      {bill.warnings?.length > 0 && <div className="banner error">{bill.warnings.map((w) => <div key={w}>{w}</div>)}</div>}
      <div className="grid2">
        <div>
          <div className="cap">Items {bill.source === 'ai' ? '· read by Claude' : bill.source === 'demo' ? '· read by Claude (saved reading)' : ''}</div>
          <div className="group">
            <div className="row head"><span style={{ flex: 1 }}>Item</span><span style={{ width: 48, textAlign: 'center' }}>Qty</span><span style={{ width: 96, textAlign: 'right' }}>Price</span><span style={{ width: 84, textAlign: 'right' }}>Total</span><span style={{ width: 24 }} /></div>
            {bill.lines.map((l, i) => {
              const it = items[i];
              return (
                <div className="row" key={l.key}>
                  <input className={`cell ${!it.name ? 'bad' : ''}`} value={l.name} onChange={(e) => setLine(l.key, { name: e.target.value })} placeholder="Item name" aria-label="Item name" />
                  <input className="cell qty num" type="number" min="1" max="99" value={l.qty} onChange={(e) => setLine(l.key, { qty: e.target.value })} aria-label="Quantity" />
                  <input className={`cell price num ${Number.isNaN(it.unitPrice) ? 'bad' : ''}`} inputMode="decimal" value={l.price} onChange={(e) => setLine(l.key, { price: e.target.value })} placeholder="0.000" aria-label="Unit price" />
                  <span className="num" style={{ width: 84, textAlign: 'right', fontWeight: 600 }}>{Number.isNaN(it.lineTotal) ? '?' : bd(it.lineTotal)}</span>
                  <button className="linkbtn" style={{ width: 24, fontSize: 20 }} onClick={() => remove(l.key)} aria-label={`Remove ${l.name}`}>×</button>
                </div>
              );
            })}
            <button className="row muted" onClick={() => update({ lines: [...bill.lines, blankLine()] })}>+ Add an item</button>
          </div>
        </div>
        <div>
          <div className="cap">Bill</div>
          <div className="group">
            <div className="row"><span className="muted" style={{ width: 120 }}>Restaurant</span><input className="cell" value={bill.restaurant} onChange={(e) => update({ restaurant: e.target.value })} placeholder="Optional" /></div>
            <div className="row"><span className="muted" style={{ width: 120 }}>Date</span><input className="cell" type="date" value={bill.date} onChange={(e) => update({ date: e.target.value })} /></div>
          </div>
          <div className="cap" style={{ marginTop: 22 }}>Charges</div>
          <div className="group">
            <div className="row"><span className="muted">Items</span><span className="end num">{bd(itemsTotal)}</span></div>
            <div className="row"><span className="muted">VAT</span><input className={`cell price num end ${Number.isNaN(vat) ? 'bad' : ''}`} inputMode="decimal" value={bill.vat} onChange={(e) => update({ vat: e.target.value })} placeholder="0.000" aria-label="VAT" /></div>
            <div className="row"><span className="muted">Service charge</span><input className={`cell price num end ${Number.isNaN(service) ? 'bad' : ''}`} inputMode="decimal" value={bill.service} onChange={(e) => update({ service: e.target.value })} placeholder="0.000" aria-label="Service charge" /></div>
            <div className="row"><span style={{ fontWeight: 700 }}>Total on receipt</span><input className={`cell price num end ${Number.isNaN(total) ? 'bad' : ''}`} style={{ fontWeight: 700 }} inputMode="decimal" value={bill.total} onChange={(e) => update({ total: e.target.value })} placeholder="optional" aria-label="Total on receipt" /></div>
          </div>
          {diff === 0 && <div className="check green"><span className="dot" style={{ background: 'var(--green)' }} />Same as the total printed on the receipt</div>}
          {diff != null && diff !== 0 && !Number.isNaN(diff) && <div className="check orange"><span className="dot" style={{ background: 'var(--orange)' }} />{bd(Math.abs(diff))} BD {diff > 0 ? 'missing' : 'too much'}: the lines add up to {bd(sum)}</div>}
          {diff == null && <div className="check muted">Add the printed total to check the lines</div>}
        </div>
      </div>
      <div className="actionbar">
        <span className={`note ${diff ? 'warn' : ''}`}>{items.length} {items.length === 1 ? 'item' : 'items'} · {bd(sum)} BD</span>
        <button className="btn ghost" onClick={back}>Back</button>
        <button className="btn" onClick={next} disabled={bad}>Next</button>
      </div>
    </>
  );
}

/* ---------- Step 3: people ---------- */
function PeopleStep({ bill, groups, update, back, next }) {
  const [name, setName] = useState('');
  const chosen = groups.find((g) => g._id === bill.groupId);
  const pickGroup = (g) => update({ groupId: g._id, diners: [...g.members], payer: g.members.includes(bill.payer) ? bill.payer : g.members[0] });
  const add = (e) => {
    e.preventDefault(); const n = name.trim();
    if (!n || bill.diners.some((d) => d.toLowerCase() === n.toLowerCase())) return;
    update({ diners: [...bill.diners, n], payer: bill.payer || n }); setName('');
  };
  const remove = (n) => update({
    diners: bill.diners.filter((d) => d !== n), payer: bill.payer === n ? '' : bill.payer,
    assignments: Object.fromEntries(Object.entries(bill.assignments).map(([k, v]) => [k, v.filter((d) => d !== n)])),
  });
  const changed = chosen && (chosen.members.length !== bill.diners.length || chosen.members.some((m) => !bill.diners.includes(m)));

  return (
    <>
      <div className="grid2">
        <div>
          <div className="cap">At the table ({bill.diners.length})</div>
          <div className="group" style={{ padding: 16 }}>
            <div className="chips">
              {bill.diners.map((d) => <span key={d} className="chip">{d}<button onClick={() => remove(d)} aria-label={`Remove ${d}`}>×</button></span>)}
              {bill.diners.length === 0 && <span className="muted">Nobody yet. Pick a group or add a name.</span>}
            </div>
            <form className="addrow" onSubmit={add}>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a name" aria-label="Name" maxLength={40} />
              <button className="btn ghost">Add</button>
            </form>
          </div>
          {changed && <div className="check muted">Changed for this bill only. The saved group &ldquo;{chosen.name}&rdquo; stays as it is.</div>}
          <div className="cap" style={{ marginTop: 22 }}>Who paid the restaurant?</div>
          <div className="group">
            {bill.diners.map((d) => (
              <button key={d} className="row" onClick={() => update({ payer: d })}>
                <span className={`tick ${bill.payer === d ? 'on' : ''}`}>{bill.payer === d ? '✓' : ''}</span>{d}
              </button>
            ))}
            {bill.diners.length === 0 && <div className="row muted small">Add the people first.</div>}
          </div>
        </div>
        <div>
          <div className="cap">Saved groups</div>
          <div className="group">
            {groups.map((g) => (
              <button key={g._id} className="row" onClick={() => pickGroup(g)}>
                <span className={`tick ${bill.groupId === g._id ? 'on' : ''}`}>{bill.groupId === g._id ? '✓' : ''}</span>
                <div><div style={{ fontWeight: 600 }}>{g.name}</div><div className="sub">{g.members.join(', ')}</div></div>
              </button>
            ))}
            {groups.length === 0 && <div className="row muted small">No saved groups yet. You can make one on the Groups page.</div>}
          </div>
        </div>
      </div>
      <div className="actionbar">
        <span className="note">{bill.payer ? `${bill.payer} paid the restaurant` : 'Choose who paid'}</span>
        <button className="btn ghost" onClick={back}>Back</button>
        <button className="btn" onClick={next} disabled={bill.diners.length === 0}>Next</button>
      </div>
    </>
  );
}

/* ---------- Step 4: who had what ---------- */
function AssignStep({ bill, items, update, back, calculate, saving }) {
  const [who, setWho] = useState(bill.diners[0]);
  const person = bill.diners.includes(who) ? who : bill.diners[0];
  const toggle = (key) => {
    const cur = bill.assignments[key] || [];
    update({ assignments: { ...bill.assignments, [key]: cur.includes(person) ? cur.filter((n) => n !== person) : [...cur, person] } });
  };
  const everyone = (key) => {
    const cur = bill.assignments[key] || [];
    update({ assignments: { ...bill.assignments, [key]: cur.length === bill.diners.length ? [] : [...bill.diners] } });
  };
  const running = Object.fromEntries(bill.diners.map((d) => [d, 0]));
  for (const i of items) {
    const w = (bill.assignments[i.key] || []).filter((d) => d in running);
    for (const d of w) running[d] += i.lineTotal / w.length;
  }
  const left = items.filter((i) => !(bill.assignments[i.key] || []).length);
  const describe = (w, total) => {
    if (w.length === 0) return <span className="orange">Nobody yet</span>;
    if (w.length === 1) return `${w[0]} only`;
    if (w.length === bill.diners.length) return `Everyone · ${bd(Math.round(total / w.length))} each`;
    return `${w.join(', ')} · ${bd(Math.round(total / w.length))} each`;
  };

  return (
    <>
      <div className="assign">
        <div>
          <div className="cap">People</div>
          <div className="group people">
            {bill.diners.map((d) => (
              <button key={d} className={`row person ${d === person ? 'on' : ''}`} onClick={() => setWho(d)}>
                <span className="av">{d[0].toUpperCase()}</span><span style={{ fontWeight: 600 }}>{d}</span><span className="end num">{bd(Math.round(running[d]))}</span>
              </button>
            ))}
          </div>
          <div className="muted small" style={{ margin: '10px 4px' }}>Running totals, before VAT and service</div>
        </div>
        <div>
          <div className="cap">Ticking for {person}</div>
          <div className="group">
            {items.map((i) => {
              const w = bill.assignments[i.key] || [];
              const on = w.includes(person);
              return (
                <div className="row" key={i.key}>
                  <button className={`tick ${on ? 'on' : ''}`} onClick={() => toggle(i.key)} aria-pressed={on} aria-label={`${person} had ${i.name}`} style={{ cursor: 'pointer' }}>{on ? '✓' : ''}</button>
                  <button onClick={() => toggle(i.key)} style={{ all: 'unset', cursor: 'pointer', flex: 1 }}>
                    <div className={on ? '' : 'soft'}>{i.name}{i.qty > 1 && <span className="muted"> × {i.qty}</span>}</div>
                    <div className="sub">{describe(w, i.lineTotal)}</div>
                  </button>
                  <span className="num muted">{bd(i.lineTotal)}</span>
                  <button className="everyone" onClick={() => everyone(i.key)}>{w.length === bill.diners.length ? 'Clear' : 'Everyone'}</button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="actionbar">
        <span className={`note ${left.length ? 'warn' : ''}`}>{left.length ? `${left.length} ${left.length === 1 ? 'item has' : 'items have'} nobody yet: ${left.map((i) => i.name).join(', ')}` : 'Every item has someone.'}</span>
        <button className="btn ghost" onClick={back}>Back</button>
        <button className="btn" onClick={calculate} disabled={left.length > 0 || saving}>{saving ? 'Calculating' : 'Calculate'}</button>
      </div>
    </>
  );
}
