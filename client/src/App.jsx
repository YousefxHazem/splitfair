import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import NewBill from './pages/NewBill.jsx';
import BillSummary from './pages/BillSummary.jsx';
import Groups from './pages/Groups.jsx';

function Private({ children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <div className="loading">Loading</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login mode="login" />} />
      <Route path="/register" element={<Login mode="register" />} />
      <Route path="/" element={<Private><Home /></Private>} />
      <Route path="/bills" element={<Navigate to="/" replace />} />
      <Route path="/bills/new" element={<Private><NewBill /></Private>} />
      <Route path="/bills/:id" element={<Private><BillSummary /></Private>} />
      <Route path="/bills/:id/edit" element={<Private><NewBill /></Private>} />
      <Route path="/groups" element={<Private><Groups /></Private>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
