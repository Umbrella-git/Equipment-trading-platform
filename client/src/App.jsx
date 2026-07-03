import { Routes, Route, Navigate } from 'react-router-dom';
import { App as AntApp } from 'antd';
import { useAuth } from './store/AuthContext';
import AdminLayout from './components/AdminLayout';
import Login from './pages/Login';
import Activate from './pages/Activate';
import Dashboard from './pages/admin/Dashboard';
import Items from './pages/admin/Items';
import Users from './pages/admin/Users';
import Settings from './pages/admin/Settings';

function ProtectedRoute({ children, permission, adminOnly }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  const isAdmin = user?.role === 'admin' || user?.is_owner;
  if (adminOnly && !isAdmin) return <Navigate to="/" />;
  if (permission) {
    const perms = isAdmin ? { manageUsers: true } : (user?.permissions || {});
    if (!perms[permission]) return <Navigate to="/" />;
  }
  return children;
}

export default function App() {
  return (
    <AntApp>
      <Routes>
        <Route path="/activate" element={<Activate onActivated={() => window.location.href = '/'} />} />
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<ProtectedRoute><AdminLayout /></ProtectedRoute>}>
          <Route index element={<Dashboard />} />
          <Route path="items" element={<Items />} />
          <Route path="users" element={<ProtectedRoute permission="manageUsers"><Users /></ProtectedRoute>} />
          <Route path="settings" element={<ProtectedRoute adminOnly><Settings /></ProtectedRoute>} />
        </Route>
      </Routes>
    </AntApp>
  );
}
