import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2 } from 'lucide-react';

export function ProtectedRoute({ requireAdmin = false }: { requireAdmin?: boolean }) {
  const { user, profile, isAdmin, isTelegramMiniApp, panelMode, loading, authError } = useAuth();

  if (loading || (user && !profile && !authError)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600 dark:text-indigo-500" />
      </div>
    );
  }

  if (requireAdmin) {
    // Never reveal admin route existence to unauthenticated or non-admin users
    if (!user || !isAdmin) {
      return <Navigate to="/" replace />;
    }
    return <Outlet />;
  }

  if (!user) {
    return <Navigate to={isTelegramMiniApp ? '/' : '/login'} replace />;
  }

  // Keep Admin Panel completely separate: while in Admin mode, stay on Admin Panel until switched to User mode
  if (isAdmin && panelMode === 'admin') {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
