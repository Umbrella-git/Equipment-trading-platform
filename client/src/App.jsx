import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './store/AuthContext';
import AdminLayout from './components/AdminLayout';
import Login from './pages/Login';
import Dashboard from './pages/admin/Dashboard';
import Items from './pages/admin/Items';
import Users from './pages/admin/Users';
import Settings from './pages/admin/Settings';

function ProtectedRoute({ children, permission, adminOnly }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  if (adminOnly && user?.role !== 'admin') return <Navigate to="/" />;
  if (permission) {
    const isAdmin = user?.role === 'admin';
    const perms = isAdmin ? { manageUsers: true } : (user?.permissions || {});
    if (!perms[permission]) return <Navigate to="/" />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<ProtectedRoute><AdminLayout /></ProtectedRoute>}>
        <Route index element={<Dashboard />} />
        <Route path="items" element={<Items />} />
        <Route path="users" element={<ProtectedRoute permission="manageUsers"><Users /></ProtectedRoute>} />
        <Route path="settings" element={<ProtectedRoute adminOnly><Settings /></ProtectedRoute>} />
      </Route>
    </Routes>
  );
}
