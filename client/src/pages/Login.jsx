import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Mark } from '../components/Icons.jsx';

const DEMO = { name: 'Yousef', email: 'yousef@splitfair.bh', password: 'SplitFair2026' };

export default function Login({ mode }) {
  const { user, login, register } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={location.state?.from || '/'} replace />;
  const isReg = mode === 'register';
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  // One tap into the demonstration account.
  async function demo() {
    setError(''); setBusy(true);
    try { await login(DEMO.email, DEMO.password); nav(location.state?.from || '/', { replace: true }); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function submit(e) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      if (isReg) await register(f.name, f.email, f.password); else await login(f.email, f.password);
      nav(location.state?.from || '/', { replace: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <div className="auth">
      <section className="auth-left">
        <div className="wordmark" style={{ padding: 0 }}><Mark />splitfair</div>
        <div>
          <h1>Split the bill by what each person actually ate.</h1>
          <p>Add a photo of the receipt, tap who had what, and everyone sees a fair total with VAT and service charge included.</p>
        </div>
        <p className="hide-sm small">Built by Yousef Hazem Abdulwahed</p>
      </section>
      <section className="auth-right">
        <form className="auth-form" onSubmit={submit}>
          <h2>{isReg ? 'Create your account' : 'Sign in'}</h2>
          <p className="muted" style={{ margin: '0 0 22px' }}>{isReg ? 'It takes less than a minute.' : 'Welcome back.'}</p>
          {!isReg && (
            <>
              <button type="button" className="democard" onClick={demo} disabled={busy}>
                <span className="av lg">{DEMO.name[0]}</span>
                <span className="dc-text"><strong>Try the demo account</strong><span className="muted small">{DEMO.name} · no typing needed</span></span>
                <span className="dc-go">{busy ? 'Signing in' : 'Sign in'}</span>
              </button>
              <div className="or"><span>or sign in with your e-mail</span></div>
            </>
          )}
          {error && <div className="banner error" role="alert">{error}</div>}
          {isReg && <label className="field">Your name<input value={f.name} onChange={set('name')} autoComplete="name" required minLength={2} /></label>}
          <label className="field">E-mail<input type="email" value={f.email} onChange={set('email')} autoComplete="email" required /></label>
          <label className="field">Password<input type="password" value={f.password} onChange={set('password')} autoComplete={isReg ? 'new-password' : 'current-password'} required minLength={isReg ? 8 : 1} /></label>
          {isReg && <p className="muted small" style={{ marginTop: -6 }}>At least 8 characters.</p>}
          <button className="btn wide" disabled={busy}>{busy ? 'Please wait' : isReg ? 'Create account' : 'Sign in'}</button>
          <p className="switchline">{isReg ? <>Already have an account? <Link to="/login">Sign in</Link></> : <>New here? <Link to="/register">Create an account</Link></>}</p>
        </form>
      </section>
    </div>
  );
}
