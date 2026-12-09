import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  ChevronDown,
  Calendar,
  Briefcase,
  Mail,
  Facebook,
  Instagram,
  Target,
  Disc,
  Trophy,
  Gift,
  Users,
  ArrowUpRight,
  Wallet,
  UserCircle,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface SiteMenuProps {
  userName?: string;
  userEmail?: string;
  balance?: number;
  isAdmin?: boolean;
  onLogout: () => Promise<void> | void;
}

export default function SiteMenu({
  userName = 'ইউজার',
  userEmail = '',
  balance = 0,
  isAdmin = false,
  onLogout,
}: SiteMenuProps) {
  const [open, setOpen] = useState(false);
  const [jobOpen, setJobOpen] = useState(false);
  const [workOpen, setWorkOpen] = useState(false);
  const location = useLocation();

  // Close drawer automatically on route change
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const directItems = [
    { label: 'Daily Target', path: '/daily-target', icon: Target, color: 'text-emerald-400' },
    { label: 'Lucky Spin', path: '/lucky-spin', icon: Disc, color: 'text-amber-400' },
    { label: 'Leaderboard', path: '/leaderboard', icon: Trophy, color: 'text-yellow-400' },
    { label: 'Gift Code', path: '/gift-code', icon: Gift, color: 'text-purple-400' },
    { label: 'Refer & Earn', path: '/refer', icon: Users, color: 'text-orange-400' },
    { label: 'Withdraw', path: '/withdraw', icon: ArrowUpRight, color: 'text-indigo-400' },
    { label: 'Deposit', path: '/deposit', icon: Wallet, color: 'text-cyan-400' },
    { label: 'Profile', path: '/profile', icon: UserCircle, color: 'text-teal-400' },
  ];

  const isActive = (path: string) => location.pathname === path;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="p-2.5 sm:px-3.5 sm:py-2 bg-slate-900 border border-slate-800 hover:bg-slate-800 hover:border-indigo-500/40 rounded-xl transition shadow-lg text-slate-100 flex items-center gap-1.5"
        aria-label="Open menu"
        title="মেনু"
      >
        <Menu className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-400" />
        <span className="hidden sm:inline text-xs font-black tracking-wide">Menu</span>
      </button>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50">
            {/* Light Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 bg-slate-950/35"
            />

            {/* Compact Floating Menu (< half screen) */}
            <motion.aside
              initial={{ opacity: 0, scale: 0.94, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: -6 }}
              transition={{ duration: 0.16 }}
              className="fixed top-14 right-3 sm:right-6 z-10 w-[46vw] min-w-[180px] max-w-[230px] max-h-[46vh] bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden origin-top-right"
            >
              {/* Compact Header */}
              <div className="px-2.5 py-2 border-b border-slate-800 flex items-center justify-between gap-1.5 bg-slate-950/70 shrink-0">
                <div className="min-w-0">
                  <p className="text-[11px] font-black text-white truncate">{userName}</p>
                  <p className="text-[10px] font-black text-emerald-400 truncate">
                    ৳{Number(balance || 0).toFixed(2)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white transition shrink-0"
                  aria-label="Close menu"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Compact Scrollable Menu Links */}
              <nav className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
                {/* Job Section */}
                <div className="bg-slate-950/50 border border-slate-800/80 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setJobOpen((v) => !v)}
                    className="w-full px-2.5 py-1.5 flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-slate-300 hover:text-white hover:bg-slate-800/50 transition"
                  >
                    <span className="flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-indigo-400" />
                      Job
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                        jobOpen ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </button>
                  {jobOpen && (
                    <div className="px-1 pb-1 space-y-0.5">
                      <Link
                        to="/daily-jobs"
                        className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] font-bold transition ${
                          isActive('/daily-jobs')
                            ? 'bg-indigo-600/20 text-white border border-indigo-500/30'
                            : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                        }`}
                      >
                        <Calendar className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
                        <span className="truncate">Daily Job</span>
                      </Link>
                      <Link
                        to="/micro-jobs"
                        className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] font-bold transition ${
                          isActive('/micro-jobs')
                            ? 'bg-indigo-600/20 text-white border border-indigo-500/30'
                            : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                        }`}
                      >
                        <Briefcase className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span className="truncate">Micro Job</span>
                      </Link>
                    </div>
                  )}
                </div>

                {/* Work Section */}
                <div className="bg-slate-950/50 border border-slate-800/80 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setWorkOpen((v) => !v)}
                    className="w-full px-2.5 py-1.5 flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-slate-300 hover:text-white hover:bg-slate-800/50 transition"
                  >
                    <span className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-rose-400" />
                      Work
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                        workOpen ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </button>
                  {workOpen && (
                    <div className="px-1 pb-1 space-y-0.5">
                      <Link
                        to="/sell/gmail"
                        className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] font-bold transition ${
                          isActive('/sell/gmail')
                            ? 'bg-indigo-600/20 text-white border border-indigo-500/30'
                            : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        <span className="truncate">Gmail Work</span>
                      </Link>
                      <Link
                        to="/sell/fb"
                        className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] font-bold transition ${
                          isActive('/sell/fb')
                            ? 'bg-indigo-600/20 text-white border border-indigo-500/30'
                            : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                        }`}
                      >
                        <Facebook className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                        <span className="truncate">Facebook Work</span>
                      </Link>
                      <Link
                        to="/sell/ig"
                        className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] font-bold transition ${
                          isActive('/sell/ig')
                            ? 'bg-indigo-600/20 text-white border border-indigo-500/30'
                            : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                        }`}
                      >
                        <Instagram className="w-3.5 h-3.5 text-pink-400 shrink-0" />
                        <span className="truncate">Instagram Work</span>
                      </Link>
                    </div>
                  )}
                </div>

                {/* Main Menu Links */}
                <div className="space-y-0.5 pt-0.5">
                  {directItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition ${
                          isActive(item.path)
                            ? 'bg-indigo-600/20 text-white border border-indigo-500/30'
                            : 'text-slate-200 hover:bg-slate-800/80 hover:text-white'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${item.color}`} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}

                  {isAdmin && (
                    <Link
                      to="/admin"
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-black transition ${
                        isActive('/admin')
                          ? 'bg-indigo-600 text-white'
                          : 'bg-indigo-600/15 text-indigo-300 hover:bg-indigo-600 hover:text-white border border-indigo-500/30'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Admin Panel</span>
                    </Link>
                  )}
                </div>
              </nav>

              {/* Compact Logout Footer */}
              <div className="p-1.5 border-t border-slate-800 bg-slate-950/70 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onLogout();
                  }}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-600 border border-rose-500/30 text-rose-300 hover:text-white font-black text-[11px] flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Logout
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
