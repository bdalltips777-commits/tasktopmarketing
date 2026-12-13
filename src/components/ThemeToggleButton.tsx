import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ThemeToggleButtonProps {
  variant?: 'header' | 'menu';
  className?: string;
}

export default function ThemeToggleButton({
  variant = 'header',
  className = '',
}: ThemeToggleButtonProps) {
  const { isDark, toggleTheme } = useTheme();

  if (variant === 'menu') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        className={`w-full px-2.5 py-2 rounded-xl border transition flex items-center justify-between gap-2 text-[11px] font-black cursor-pointer ${
          isDark
            ? 'bg-slate-950/70 border-slate-800 text-slate-200 hover:bg-slate-800'
            : 'bg-gradient-to-r from-indigo-50 to-amber-50 border-indigo-200/80 text-indigo-900 hover:from-indigo-100 hover:to-amber-100'
        } ${className}`}
        title={isDark ? 'লাইট থিম চালু করুন' : 'ডার্ক থিম চালু করুন'}
      >
        <span className="flex items-center gap-1.5">
          {isDark ? (
            <Sun className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-indigo-600" />
          )}
          <span>{isDark ? 'Light Theme' : 'Dark Theme'}</span>
        </span>
        <span
          className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
            isDark
              ? 'bg-amber-400/15 text-amber-300'
              : 'bg-indigo-600 text-white'
          }`}
        >
          Switch
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={`p-2.5 sm:px-3.5 sm:py-2 rounded-xl border transition shadow-sm flex items-center gap-1.5 active:scale-95 cursor-pointer ${
        isDark
          ? 'bg-slate-900 border-slate-800 hover:bg-slate-800 hover:border-amber-400/40 text-slate-100'
          : 'bg-gradient-to-r from-indigo-50 via-white to-sky-50 border-indigo-200/90 hover:border-indigo-400 hover:from-indigo-100/80 hover:to-sky-100/80 text-indigo-900 shadow-indigo-500/5'
      } ${className}`}
      aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
      title={isDark ? 'লাইট থিম চালু করুন' : 'ডার্ক থিম চালু করুন'}
    >
      {isDark ? (
        <>
          <Sun className="w-4 h-4 sm:w-4 sm:h-4 text-amber-400" />
          <span className="hidden sm:inline text-xs font-black tracking-wide">Light</span>
        </>
      ) : (
        <>
          <Moon className="w-4 h-4 sm:w-4 sm:h-4 text-indigo-600" />
          <span className="hidden sm:inline text-xs font-black tracking-wide">Dark</span>
        </>
      )}
    </button>
  );
}
