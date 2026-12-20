import { createContext, useContext, useEffect, useState } from 'react';
import { api, tokenStore } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const out = () => setUser(null);
    window.addEventListener('splitfair:signedout', out);
    if (!tokenStore.get()) { setReady(true); return () => window.removeEventListener('splitfair:signedout', out); }
    api('/auth/me').then((d) => setUser(d.user)).catch(() => {}).finally(() => setReady(true));
    return () => window.removeEventListener('splitfair:signedout', out);
  }, []);

  const signIn = async (path, body) => {
    const d = await api(path, { method: 'POST', body });
    tokenStore.set(d.token); setUser(d.user);
  };
  const value = {
    user, ready,
    login: (email, password) => signIn('/auth/login', { email, password }),
    register: (name, email, password) => signIn('/auth/register', { name, email, password }),
    logout: () => { tokenStore.set(null); setUser(null); },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
