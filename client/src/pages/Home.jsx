import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth.jsx';
import { bd, formatDate } from '../money';
import { Chevron } from '../components/Icons.jsx';

export default function Home() {
  const { user } = useAuth();
  const [bills, setBills] = useState(null);
  const [groups, setGroups] = useState([]);
  const [filter, setFilter] = useState('all');
  useEffect(() => {
    api('/bills').then((d) => setBills(d.bills)).catch(() => setBills([]));
    api('/groups').then((d) => setGroups(d.groups)).catch(() => {});
  }, []);

  const list = bills || [];
  const mine = list.filter((b) => b.payer === user.name);
  const owing = mine.flatMap((b) => b.diners.filter((d) => d.name !== b.payer && !d.settled && d.total > 0));
  const owed = owing.reduce((a, d) => a + d.total, 0);
  const people = new Set(owing.map((d) => d.name)).size;
  const shown = list.filter((b) => filter === 'all' || b.status === filter);

  const status = (b) => {
    if (b.status === 'settled') return <span className="green">Settled</span>;
    const left = b.diners.filter((d) => d.name !== b.payer && !d.settled && d.total > 0).length;
    if (!b.payer) return <span className="muted">Nobody marked as payer</span>;
    return <span className="muted">{b.payer === user.name ? 'You paid' : `${b.payer} paid`} · {left} owe</span>;
  };

  return (
    <div className="page">
      <h1>Bills</h1>
      <p className="lead">Every bill you have split, newest first.</p>
      <div className="owe">
        <div>
          <div className="muted small">Friends owe you</div>
          <div className="big num">{bd(owed)} <small>BD</small></div>
        </div>
        <div className="end muted small" style={{ marginLeft: 'auto', textAlign: 'right' }}>
          {people} {people === 1 ? 'person' : 'people'}<br />{mine.filter((b) => b.status === 'open').length} open {mine.filter((b) => b.status === 'open').length === 1 ? 'bill' : 'bills'}
        </div>
      </div>
      <div className="grid2">
        <div>
          <div className="tabs">
            {['all', 'open', 'settled'].map((f) => <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{f[0].toUpperCase() + f.slice(1)}</button>)}
          </div>
          <div className="group">
            {bills && shown.length === 0 && <div className="row muted">No bills here yet.</div>}
            {shown.map((b) => (
              <Link key={b._id} to={`/bills/${b._id}`} className="row">
                <div><div style={{ fontWeight: 600 }}>{b.restaurant || 'Bill'}</div><div className="sub">{formatDate(b.date)} · {b.diners.length} people</div></div>
                <div className="end"><div className="num" style={{ fontWeight: 700 }}>{bd(b.grandTotal)}</div><div style={{ fontSize: 12.5, marginTop: 2 }}>{status(b)}</div></div>
                <Chevron />
              </Link>
            ))}
          </div>
        </div>
        <div>
          <div className="cap" style={{ marginTop: 6 }}>Saved groups</div>
          <div className="group">
            {groups.length === 0 && <div className="row muted small">Save the people you usually eat with.</div>}
            {groups.map((g) => (
              <Link key={g._id} to="/groups" className="row"><div><div>{g.name}</div><div className="sub">{g.members.join(', ')}</div></div><span className="end muted small">{g.members.length}</span><Chevron /></Link>
            ))}
          </div>
        </div>
      </div>
      <div className="actionbar"><span className="note">{list.length ? `${list.length} ${list.length === 1 ? 'bill' : 'bills'}` : ''}</span><Link to="/bills/new" className="btn">Split a new bill</Link></div>
    </div>
  );
}
