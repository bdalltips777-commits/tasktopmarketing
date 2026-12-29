import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, LogOut, Wallet, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function SupportModeBanner() {
  const { isSupportMode, supportTargetProfile, exitSupportMode } = useAuth();
  const navigate = useNavigate();

  if (!isSupportMode || !supportTargetProfile) return null;

  const displayName = supportTargetProfile.fullName || 'User';
  const identity =
    supportTargetProfile.authProvider === 'telegram' && supportTargetProfile.telegramId
      ? `TG ID: ${supportTargetProfile.telegramId}`
      : supportTargetProfile.email || supportTargetProfile.id.slice(0, 8);

  const handleExit = () => {
    exitSupportMode();
    navigate('/', { replace: true });
  };

  return (
    <div className="sticky top-0 z-[70] w-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white shadow-lg border-b border-white/20">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-black leading-tight">
              <span className="uppercase tracking-wider bg-black/20 px-1.5 py-0.5 rounded text-[10px]">
                Support Mode
              </span>
              <span className="inline-flex items-center gap-1 truncate max-w-[180px] sm:max-w-[260px]">
                <UserIcon className="w-3 h-3 shrink-0" />
                {displayName}
              </span>
              <span className="hidden sm:inline text-white/85 font-mono text-[11px] font-bold truncate max-w-[220px]">
                ({identity})
              </span>
            </div>
            <p className="text-[10px] sm:text-[11px] font-bold text-white/90 flex items-center gap-1.5 mt-0.5">
              <span className="inline-flex items-center gap-1 bg-white/15 px-1.5 py-0.2 rounded font-mono">
                <Wallet className="w-3 h-3" />
                ৳{Number(supportTargetProfile.balance || 0).toFixed(2)}
              </span>
              <span className="truncate">আপনি এখন এই ইউজারের একাউন্ট পরিচালনা করছেন</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExit}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/90 hover:bg-slate-950 text-white text-xs font-black shadow-md transition active:scale-95 shrink-0 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          এডমিন প্যানেলে ফিরুন
        </button>
      </div>
    </div>
  );
}
