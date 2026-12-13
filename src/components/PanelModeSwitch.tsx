import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface PanelModeSwitchProps {
  variant?: 'admin-header' | 'user-header';
}

export default function PanelModeSwitch({ variant = 'user-header' }: PanelModeSwitchProps) {
  const { isAdmin, panelMode, switchPanelMode } = useAuth();
  const navigate = useNavigate();

  // Strictly hidden for all non-admin accounts — renders zero DOM nodes
  if (!isAdmin) {
    return null;
  }

  const handleSelect = (nextMode: 'admin' | 'user') => {
    if (panelMode === nextMode) return;
    switchPanelMode(nextMode);
    navigate('/', { replace: true });
  };

  const isAdminTheme = variant === 'admin-header';

  return (
    <div
      role="group"
      aria-label="Panel Switch"
      className={`inline-flex items-center p-1 rounded-full border shadow-sm transition-colors ${
        isAdminTheme
          ? 'bg-slate-950/90 border-slate-700/80'
          : 'bg-white/85 dark:bg-slate-900/90 border-indigo-200 dark:border-slate-700/80 backdrop-blur-md'
      }`}
    >
      <button
        type="button"
        onClick={() => handleSelect('admin')}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-black transition-all cursor-pointer ${
          panelMode === 'admin'
            ? 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white shadow-md shadow-indigo-500/30'
            : isAdminTheme
            ? 'text-slate-400 hover:text-white'
            : 'text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-white'
        }`}
      >
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>Admin</span>
      </button>

      <button
        type="button"
        onClick={() => handleSelect('user')}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-black transition-all cursor-pointer ${
          panelMode === 'user'
            ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/30'
            : isAdminTheme
            ? 'text-slate-400 hover:text-white'
            : 'text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-white'
        }`}
      >
        <User className="w-3.5 h-3.5 shrink-0" />
        <span>User</span>
      </button>
    </div>
  );
}
