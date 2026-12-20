import { NavLink, Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { IconBills, IconPlus, IconGroups, Mark } from './Icons.jsx';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  return (
    <div className="shell">
      <aside className="side">
        <Link to="/" className="wordmark"><Mark />splitfair</Link>
        <NavLink to="/" end className="side-link"><IconBills />Bills</NavLink>
        <NavLink to="/bills/new" className="side-link"><IconPlus />New bill</NavLink>
        <NavLink to="/groups" className="side-link"><IconGroups />Saved groups</NavLink>
        <div className="side-me">
          <span className="av">{user.name[0].toUpperCase()}</span>
          <div style={{ minWidth: 0 }}>
            <div>{user.name}</div>
            <button className="linkbtn" onClick={logout}>Sign out</button>
          </div>
        </div>
      </aside>
      <div className="main">
        <header className="mobilebar">
          <Link to="/" className="wordmark"><Mark size={20} />splitfair</Link>
          <nav>
            <NavLink to="/" end>Bills</NavLink>
            <NavLink to="/groups">Groups</NavLink>
          </nav>
          <button className="av" onClick={logout} title="Sign out" style={{ border: 0, cursor: 'pointer' }}>{user.name[0].toUpperCase()}</button>
        </header>
        {children}
      </div>
    </div>
  );
}
