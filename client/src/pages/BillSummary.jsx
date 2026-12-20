import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Chart as ChartJS, BarElement, CategoryScale, LinearScale, Tooltip } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { api } from '../api';
import { bd, formatDate } from '../money';
import { useAuth } from '../auth.jsx';
import ShareSheet from '../components/ShareSheet.jsx';

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip);

const names = (list) => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

// The result of a split (FR-8 to FR-11).
export default function BillSummary() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [open, setOpen] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  useEffect(() => { api(`/bills/${id}`).then(setData).catch((e) => setError(e.message)); }, [id]);
  if (error && !data) return <div className="page"><div className="banner error">{error}</div><Link to="/" className="linkbtn">Back to bills</Link></div>;
  if (!data) return <div className="page"><div className="loading muted">Loading the bill</div></div>;

  const { bill, people, transfers, items, grandTotal, difference } = data;
  const payer = bill.payer;
  const isMe = (n) => n === user.name;
  const owing = transfers.filter((t) => !t.settled);
  const owingTotal = owing.reduce((a, t) => a + t.amount, 0);
  const title = bill.restaurant || 'Bill';

  async function settle(name, settled) {
    try { setData(await api(`/bills/${id}/settle`, { method: 'PATCH', body: { name, settled } })); } catch (e) { setError(e.message); }
  }
  async function remove() {
    try { await api(`/bills/${id}`, { method: 'DELETE' }); nav('/'); } catch (e) { setError(e.message); setConfirm(false); }
  }
  const text = [
    `${title} · ${formatDate(bill.date)}`, `Total ${bd(grandTotal)} BD`, '',
    ...people.map((p) => `${p.name}: ${bd(p.total)} BD`),
    ...(payer ? ['', `Please send your share to ${payer}.`] : []), '', 'Split with SplitFair',
  ].join('\n');
  const wa = `https://wa.me/?text=${encodeURIComponent(text)}`;
  async function share() {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* clipboard blocked */ }
  }

  let headline;
  if (!payer) headline = 'Nobody is marked as the payer, so these are just the shares.';
  else if (owing.length === 0) headline = 'Everyone has paid back. This bill is settled.';
  else headline = <>{names(owing.map((t) => t.from))} still {owing.length === 1 ? 'owes' : 'owe'} {isMe(payer) ? 'you' : payer} <b>{bd(owingTotal)} BD</b>.</>;

  const chart = {
    labels: people.map((p) => p.name),
    datasets: [{ data: people.map((p) => p.total / 1000), backgroundColor: people.map((p) => (p.name === open ? '#F2F2F3' : '#48484C')), borderRadius: 6, barThickness: 18 }],
  };
  const chartOpts = {
    indexAxis: 'y', responsive: true, maintainAspectRatio: false, animation: false,
    plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.raw.toFixed(3)} BD` } } },
    scales: { x: { grid: { color: '#232326' }, ticks: { color: '#8E8E93', font: { family: 'Plus Jakarta Sans' } } }, y: { grid: { display: false }, ticks: { color: '#BDBDC2', font: { family: 'Plus Jakarta Sans', weight: 600 } } } },
  };

  return (
    <div className="page">
      <div className="crumb"><Link to="/">Bills</Link> · {title}</div>
      <div className="result-head">
        <div>
          <div className="muted">{title} · {formatDate(bill.date)} · {people.length} people</div>
          <div className="big num" style={{ margin: '6px 0 8px' }}>{bd(grandTotal)} <small>BD</small></div>
          <div style={{ fontSize: 16 }}>{headline}</div>
        </div>
      </div>
      {error && <div className="banner error">{error}</div>}
      <div className="result">
        <div>
          <div className="cap">Each person</div>
          <div className="group">
            <div className="row head"><span style={{ flex: 1 }}>Person</span><span className="t-food">Food</span><span className="t-vat">VAT</span><span className="t-svc">Service</span><span className="t-total">Total</span></div>
            {people.map((p) => (
              <div key={p.name}>
                <button className="row" onClick={() => setOpen(open === p.name ? '' : p.name)} aria-expanded={open === p.name}>
                  <span className="av">{p.name[0].toUpperCase()}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{p.name}{isMe(p.name) && <span className="muted" style={{ fontWeight: 500 }}> (you)</span>}</div>
                    <div className="sub">{p.name === payer ? 'Paid the restaurant' : `${p.lines.length} ${p.lines.length === 1 ? 'item' : 'items'}`}{open === p.name ? ' · hide' : ''}</div>
                  </div>
                  <span className="t-food num">{bd(p.itemsShare)}</span><span className="t-vat num">{bd(p.vatShare)}</span><span className="t-svc num">{bd(p.serviceShare)}</span>
                  <span className="t-total num">{bd(p.total)}</span>
                </button>
                {open === p.name && p.lines.map((l) => (
                  <div className="row small" key={l.itemKey} style={{ paddingLeft: 62 }}>
                    <span className="soft" style={{ flex: 1 }}>{l.name}{l.sharedWith > 1 && <span className="muted"> · shared by {l.sharedWith}</span>}</span>
                    <span className="num muted">{bd(l.amount)}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          {payer && transfers.length > 0 && (
            <>
              <div className="cap" style={{ marginTop: 22 }}>Paid {isMe(payer) ? 'you' : payer} back</div>
              <div className="group">
                {transfers.map((t) => (
                  <div className="row" key={t.from}>
                    <span style={{ flex: 1 }}>{t.from}</span>
                    <span className={`num ${t.settled ? 'green' : 'muted'}`} style={{ marginRight: 12 }}>{bd(t.amount)}</span>
                    <button className={`switch ${t.settled ? 'on' : ''}`} role="switch" aria-checked={!!t.settled} aria-label={`${t.from} paid back`} onClick={() => settle(t.from, !t.settled)} />
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        <div>
          <div className="cap">Shares</div>
          <div className="group chartbox"><div style={{ height: Math.max(120, people.length * 34) }}><Bar data={chart} options={chartOpts} /></div></div>
          <div className="cap" style={{ marginTop: 22 }}>Receipt</div>
          <div className="group">
            <div className="row"><span className="muted">Read by</span><span className="end">{bill.source === 'ai' ? 'Claude' : bill.source === 'demo' ? 'Claude (saved reading)' : 'Typed in'}</span></div>
            <div className="row"><span className="muted">Items</span><span className="end num">{items.length}</span></div>
            <div className="row"><span className="muted">VAT</span><span className="end num">{bd(bill.vat)}</span></div>
            {bill.serviceCharge > 0 && <div className="row"><span className="muted">Service charge</span><span className="end num">{bd(bill.serviceCharge)}</span></div>}
            <div className="row">
              <span className="muted">Printed total</span>
              <span className={`end num ${difference === 0 ? 'green' : ''}`}>{bill.receiptTotal == null ? 'not given' : `${bd(bill.receiptTotal)}${difference === 0 ? ' · matches' : ''}`}</span>
            </div>
          </div>
          <div className="muted small" style={{ margin: '10px 4px' }}>The photo is not kept. Only the lines read from it are saved.</div>
          <button className="linkbtn red" style={{ margin: '14px 4px' }} onClick={() => setConfirm(true)}>Delete this bill</button>
        </div>
      </div>
      {sharing && <ShareSheet data={data} text={text} onClose={() => setSharing(false)} />}
      {confirm && (
        <div className="modal" role="dialog" aria-label="Delete bill">
          <div className="box" style={{ width: 'min(420px, 100%)' }}>
            <h2>Delete {title}?</h2>
            <p className="muted">The bill and everyone's shares will be removed. This cannot be undone.</p>
            <div className="btns"><button className="btn ghost" onClick={() => setConfirm(false)}>Keep it</button><button className="btn danger" onClick={remove}>Delete</button></div>
          </div>
        </div>
      )}
      <div className="actionbar">
        <span className="note">{copied ? 'Totals copied. Paste them in any chat.' : `${people.length} shares add up to ${bd(grandTotal)} BD`}</span>
        <Link className="btn ghost" to={`/bills/${id}/edit`}>Edit split</Link>
        <button className="btn" onClick={() => setSharing(true)}>Share on WhatsApp</button>
      </div>
    </div>
  );
}
