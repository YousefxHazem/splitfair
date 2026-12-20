import { useEffect, useState } from 'react';
import { api } from '../api';
import { Chevron } from '../components/Icons.jsx';

// Saved groups (FR-12 to FR-14).
export default function Groups() {
  const [groups, setGroups] = useState(null);
  const [edit, setEdit] = useState(null); // { _id?, name, members[] }
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null);

  const load = () => api('/groups').then((d) => setGroups(d.groups)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function save(g) {
    setError('');
    try {
      await api(g._id ? `/groups/${g._id}` : '/groups', { method: g._id ? 'PUT' : 'POST', body: { name: g.name, members: g.members } });
      setEdit(null); load();
    } catch (e) { setError(e.message); }
  }
  async function remove(g) {
    try { await api(`/groups/${g._id}`, { method: 'DELETE' }); setConfirm(null); setEdit(null); load(); } catch (e) { setError(e.message); setConfirm(null); }
  }

  return (
    <div className="page">
      <h1>Saved groups</h1>
      <p className="lead">People you often eat with. Pick a group when you split a bill and everyone is added at once.</p>
      {error && <div className="banner error">{error}</div>}
      <div className="grid2">
        <div>
          <div className="cap">Your groups</div>
          <div className="group">
            {groups?.map((g) => (
              <button key={g._id} className={`row ${edit?._id === g._id ? 'sel' : ''}`} onClick={() => setEdit({ ...g, members: [...g.members] })}>
                <div style={{ flex: 1 }}><div style={{ fontWeight: 600 }}>{g.name}</div><div className="sub">{g.members.join(', ')}</div></div>
                <span className="muted small">{g.members.length} people</span><span className="chev"><Chevron /></span>
              </button>
            ))}
            {groups && groups.length === 0 && <div className="row muted">No groups yet.</div>}
            {!groups && <div className="row muted">Loading</div>}
            <button className="row muted" onClick={() => setEdit({ name: '', members: [] })}>+ New group</button>
          </div>
        </div>
        <div>{edit && <Editor key={edit._id || 'new'} group={edit} onSave={save} onCancel={() => setEdit(null)} onDelete={() => setConfirm(edit)} />}</div>
      </div>
      {confirm && (
        <div className="modal" role="dialog" aria-label="Delete group">
          <div className="box" style={{ width: 'min(420px, 100%)' }}>
            <h2>Delete {confirm.name}?</h2>
            <p className="muted">Bills already split with this group stay as they are.</p>
            <div className="btns"><button className="btn ghost" onClick={() => setConfirm(null)}>Keep it</button><button className="btn danger" onClick={() => remove(confirm)}>Delete</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

function Editor({ group, onSave, onCancel, onDelete }) {
  const [g, setG] = useState(group);
  const [name, setName] = useState('');
  const add = (e) => {
    e.preventDefault(); const n = name.trim();
    if (!n || g.members.some((m) => m.toLowerCase() === n.toLowerCase())) return;
    setG({ ...g, members: [...g.members, n] }); setName('');
  };
  return (
    <>
      <div className="cap">{g._id ? 'Edit group' : 'New group'}</div>
      <div className="group" style={{ padding: 16 }}>
        <label className="muted small" htmlFor="gname">Group name</label>
        <input id="gname" className="input" value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} placeholder="For example, Friday Dinner Crew" maxLength={60} />
        <div className="muted small" style={{ margin: '14px 0 8px' }}>Members ({g.members.length})</div>
        <div className="chips">
          {g.members.map((m) => <span className="chip" key={m}>{m}<button onClick={() => setG({ ...g, members: g.members.filter((x) => x !== m) })} aria-label={`Remove ${m}`}>×</button></span>)}
          {g.members.length === 0 && <span className="muted">Nobody yet</span>}
        </div>
        <form className="addrow" onSubmit={add}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a name" aria-label="Member name" maxLength={40} />
          <button className="btn ghost">Add</button>
        </form>
      </div>
      <div style={{ display: 'flex', gap: 10, marginTop: 14, alignItems: 'center' }}>
        {g._id && <button className="linkbtn red" onClick={onDelete}>Delete group</button>}
        <span style={{ flex: 1 }} />
        <button className="btn ghost" onClick={onCancel}>Cancel</button>
        <button className="btn" onClick={() => onSave(g)} disabled={!g.name.trim() || g.members.length === 0}>Save group</button>
      </div>
    </>
  );
}
