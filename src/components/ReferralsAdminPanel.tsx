import React, { useMemo, useState } from 'react';
import { Users, CheckCircle2, XCircle, Loader2, Search, ShieldCheck, Mail, Send } from 'lucide-react';
import { formatDateTime } from '../lib/dateUtils';

interface ReferralAdminRow {
  id: string;
  referrer_id: string;
  referred_user_id: string;
  reward_amount: number;
  status: 'Pending' | 'Active' | 'Expired';
  created_at: string;
  referrer_name: string;
  referrer_email: string;
  referrer_tg_username?: string | null;
  referrer_auth_provider?: string;
  referred_name: string;
  referred_email: string;
  referred_tg_username?: string | null;
  referred_tg_id?: string | null;
  referred_auth_provider?: string;
  gmail_approved_count: number;
}

interface ReferralsAdminPanelProps {
  referrals: ReferralAdminRow[];
  defaultBonus: number;
  onApproveReferral: (ref: ReferralAdminRow) => Promise<void>;
  onExpireReferral: (ref: ReferralAdminRow) => Promise<void>;
  actioningId: string | null;
}

export default function ReferralsAdminPanel({
  referrals,
  defaultBonus,
  onApproveReferral,
  onExpireReferral,
  actioningId,
}: ReferralsAdminPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'Pending' | 'Active' | 'Expired' | 'All'>('Pending');
  const [search, setSearch] = useState('');

  const counts = useMemo(() => {
    let pending = 0;
    let active = 0;
    let expired = 0;
    for (const r of referrals) {
      if (r.status === 'Pending') pending++;
      else if (r.status === 'Active') active++;
      else if (r.status === 'Expired') expired++;
    }
    return { pending, active, expired, total: referrals.length };
  }, [referrals]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return referrals.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.referrer_name.toLowerCase().includes(q) ||
        r.referrer_email.toLowerCase().includes(q) ||
        (r.referrer_tg_username || '').toLowerCase().includes(q) ||
        r.referred_name.toLowerCase().includes(q) ||
        r.referred_email.toLowerCase().includes(q) ||
        (r.referred_tg_username || '').toLowerCase().includes(q) ||
        (r.referred_tg_id || '').toLowerCase().includes(q)
      );
    });
  }, [referrals, statusFilter, search]);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5 mb-5">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-400" />
              Referral Verification &amp; Approval
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              নতুন ইউজার অন্তত ১টি Gmail কাজ কমপ্লিট করলে অটো-অ্যাপ্রুভ হবে, অথবা আপনি এখান থেকে সরাসরি ভেরিফাই করে বোনাস (৳{defaultBonus.toFixed(2)}) অ্যাপ্রুভ / বাতিল করতে পারবেন।
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-bold">
            <span className="px-3 py-1.5 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20">
              Pending: {counts.pending}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
              Active: {counts.active}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-300 border border-rose-500/20">
              Expired: {counts.expired}
            </span>
          </div>
        </div>

        {/* Filters & Search */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-5">
          <div className="flex flex-wrap gap-2">
            {(['Pending', 'Active', 'Expired', 'All'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition border ${
                  statusFilter === tab
                    ? 'bg-emerald-600 text-white border-emerald-500 shadow'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search referrer, referred user or TG ID..."
              className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-200 outline-none"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-sm font-bold">
            কোনো রেফারেল রেকর্ড পাওয়া যায়নি।
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((ref) => {
              const isActioning = actioningId === ref.id;
              return (
                <div
                  key={ref.id}
                  className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
                    {/* Referrer */}
                    <div className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wider font-black text-indigo-400">
                        Referrer (বোনাস পাবে)
                      </span>
                      <p className="text-sm font-bold text-white truncate">{ref.referrer_name}</p>
                      <p className="text-xs font-mono text-slate-400 truncate flex items-center gap-1.5">
                        {ref.referrer_auth_provider === 'telegram' ? (
                          <>
                            <Send className="w-3 h-3 text-sky-400 shrink-0" />
                            <span>{ref.referrer_tg_username ? `@${ref.referrer_tg_username}` : ref.referrer_email}</span>
                          </>
                        ) : (
                          <span>{ref.referrer_email}</span>
                        )}
                      </p>
                    </div>

                    {/* Referred New User */}
                    <div className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wider font-black text-emerald-400">
                        Referred User (নতুন ইউজার)
                      </span>
                      <p className="text-sm font-bold text-white truncate">{ref.referred_name}</p>
                      <p className="text-xs font-mono text-slate-400 truncate flex items-center gap-1.5">
                        {ref.referred_auth_provider === 'telegram' ? (
                          <>
                            <Send className="w-3 h-3 text-sky-400 shrink-0" />
                            <span>
                              {ref.referred_tg_username ? `@${ref.referred_tg_username}` : 'Telegram User'}
                              {ref.referred_tg_id ? ` (ID: ${ref.referred_tg_id})` : ''}
                            </span>
                          </>
                        ) : (
                          <span>{ref.referred_email}</span>
                        )}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                          ref.gmail_approved_count > 0
                            ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                            : 'bg-slate-900 text-slate-400 border-slate-700'
                        }`}>
                          <Mail className="w-3 h-3" />
                          Gmail Approved: {ref.gmail_approved_count}
                        </span>
                        <span className="text-[10px] text-slate-500">{formatDateTime(ref.created_at)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Status + Actions */}
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <span className="text-xs font-black text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 rounded-lg">
                      ৳{Number(ref.reward_amount || defaultBonus).toFixed(2)}
                    </span>

                    {ref.status === 'Pending' ? (
                      <>
                        <button
                          type="button"
                          disabled={isActioning}
                          onClick={() => onApproveReferral(ref)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition disabled:opacity-50"
                        >
                          {isActioning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                          Approve Bonus
                        </button>
                        <button
                          type="button"
                          disabled={isActioning}
                          onClick={() => onExpireReferral(ref)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 text-xs font-bold transition disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject Fake
                        </button>
                      </>
                    ) : ref.status === 'Active' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-xl">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Active (Paid)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-black text-rose-400 bg-rose-500/10 border border-rose-500/30 px-3 py-1.5 rounded-xl">
                        <XCircle className="w-3.5 h-3.5" />
                        Expired
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
