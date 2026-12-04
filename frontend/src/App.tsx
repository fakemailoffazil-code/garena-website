import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { isLoggedIn, isAdmin } from './lib/auth';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { Dashboard } from './pages/Dashboard';
import { BuyCredits } from './pages/BuyCredits';
import { AdminPanel } from './pages/AdminPanel';

// Protected route — redirect to /login if not authenticated
const Protected: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  if (!isLoggedIn()) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

// Admin-only route
const AdminOnly: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  if (!isLoggedIn()) return <Navigate to="/login" replace />;
  if (!isAdmin()) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
};

export default function App() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/login"    element={<Login />} />
      <Route path="/register" element={<Register />} />

      {/* Protected */}
      <Route path="/dashboard"   element={<Protected><Dashboard /></Protected>} />
      <Route path="/buy-credits" element={<Protected><BuyCredits /></Protected>} />

      {/* Admin */}
      <Route path="/admin" element={<AdminOnly><AdminPanel /></AdminOnly>} />

      {/* Root → dashboard (or login if not authenticated) */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

      {/* 404 fallback */}
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
