// Entry for the live Claude link: same app, no server. The in-browser API is
// swapped in by vite.live.config.js; pages move with an in-memory router.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import '../styles.css';
import './live.css';
import App from '../App.jsx';
import { AuthProvider } from '../auth.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <MemoryRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>
  </StrictMode>,
);
