import React, { useMemo, useState } from 'react';
import { Users, CheckCircle2, XCircle, Loader2, Search, ShieldCheck, Mail, Send, Clock, RefreshCw } from 'lucide-react';
import { formatDateTime } from '../lib/dateUtils';

export interface ReferralAdminRow {
  id: string;
  referrer_id: string;
  referred_user_id: string;
  reward_amount: number;
  status: string;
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

export type NormalizedReferralCategory = 'Pending' | 'Active' | 'Expired';

export function normalizeReferralCategory(status: unknown): NormalizedReferralCategory {
  const s = String(status || '').trim().toLowerCase();
  if (s === 'completed' || s === 'approved' || s === 'active') return 'Active';
  if (s === 'expired' || s === 'rejected') return 'Expired';
  return 'Pending';
}

interface ReferralsAdminPanelProps {
  referrals: ReferralAdminRow[];
  defaultBonus: number;
  requiredGmailCount?: number;
  onApproveReferral: (ref: ReferralAdminRow) => Promise<void>;
  onExpireReferral: (ref: ReferralAdminRow) => Promise<void>;
  actioningId: string | null;
  onRefresh?: () => Promise<void> | void;
}

export default function ReferralsAdminPanel({
  referrals,
  defaultBonus,
  requiredGmailCount = 1,
  onApproveReferral,
  onExpireReferral,
  actioningId,
  onRefresh,
}: ReferralsAdminPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Active' | 'Expired'>('All');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const counts = useMemo(() => {
    let pending = 0;
    let active = 0;
    let expired = 0;
    for (const r of referrals) {
      const cat = normalizeReferralCategory(r.status);
      if (cat === 'Pending') pending++;
      else if (cat === 'Active') active++;
      else if (cat === 'Expired') expired++;
    }
    return { pending, active, expired, total: referrals.length };
  }, [referrals]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return referrals.filter((r) => {
      const cat = normalizeReferralCategory(r.status);
      if (statusFilter !== 'All' && cat !== statusFilter) return false;
      if (!q) return true;
      return (
        r.referrer_name.toLowerCase().includes(q) ||
        r.referrer_email.toLowerCase().includes(q) ||
        (r.referrer_tg_username || '').toLowerCase().includes(q) ||
        r.referred_name.toLowerCase().includes(q) ||
        r.referred_email.toLowerCase().includes(q) ||
        (r.referred_tg_username || '').toLowerCase().includes(q) ||
        (r.referred_tg_id || '').toLowerCase().includes(q) ||
        String(r.status || '').toLowerCase().includes(q)
      );
    });
  }, [referrals, statusFilter, search]);

  const handleRefreshClick = async () => {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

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
              নতুন ইউজার অন্তত <span className="text-emerald-300 font-bold">{requiredGmailCount}টি জিমেইল (Gmail)</span> কাজ এপ্রুভ করালে রেফার অটো-এক্টিভ হবে (FB, IG, Micro বা Daily জবে রেফার এক্টিভ হবে না)। অথবা আপনি এখান থেকে সরাসরি ভেরিফাই করে বোনাস (৳{defaultBonus.toFixed(2)}) অ্যাপ্রুভ / বাতিল করতে পারবেন।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="px-3 py-1.5 rounded-lg bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
              Total: {counts.total}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
              Active / Completed: {counts.active}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20">
              Pending: {counts.pending}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-300 border border-rose-500/20">
              Expired: {counts.expired}
            </span>
            {onRefresh && (
              <button
                type="button"
                onClick={handleRefreshClick}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-700 transition disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            )}
          </div>
        </div>

        {/* Filters & Search */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-5">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: 'All', label: `All (${counts.total})` },
                { key: 'Active', label: `Active / Completed (${counts.active})` },
                { key: 'Pending', label: `Pending (${counts.pending})` },
                { key: 'Expired', label: `Expired (${counts.expired})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition border ${
                  statusFilter === tab.key
                    ? 'bg-emerald-600 text-white border-emerald-500 shadow'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {tab.label}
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
              const category = normalizeReferralCategory(ref.status);
              const rawStatusLower = String(ref.status || '').trim().toLowerCase();
              const cleanReferrerTg = ref.referrer_tg_username?.replace(/^@/, '').trim();
              const cleanReferredTg = ref.referred_tg_username?.replace(/^@/, '').trim();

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
                      <p className="text-sm font-bold text-white truncate">
                        {ref.referrer_name && ref.referrer_name !== 'Unknown'
                          ? ref.referrer_name
                          : cleanReferrerTg
                          ? `@${cleanReferrerTg}`
                          : 'Unknown'}
                      </p>
                      <p className="text-xs font-mono text-slate-400 truncate flex items-center gap-1.5">
                        {ref.referrer_auth_provider === 'telegram' || cleanReferrerTg ? (
                          <>
                            <Send className="w-3 h-3 text-sky-400 shrink-0" />
                            <span>{cleanReferrerTg ? `@${cleanReferrerTg}` : ref.referrer_email}</span>
                          </>
                        ) : (
                          <span>{ref.referrer_email || 'No email'}</span>
                        )}
                      </p>
                    </div>

                    {/* Referred New User */}
                    <div className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wider font-black text-emerald-400">
                        Referred User (নতুন ইউজার)
                      </span>
                      <p className="text-sm font-bold text-white truncate">
                        {ref.referred_name && ref.referred_name !== 'Unknown'
                          ? ref.referred_name
                          : cleanReferredTg
                          ? `@${cleanReferredTg}`
                          : 'Unknown'}
                      </p>
                      <p className="text-xs font-mono text-slate-400 truncate flex items-center gap-1.5">
                        {ref.referred_auth_provider === 'telegram' || cleanReferredTg ? (
                          <>
                            <Send className="w-3 h-3 text-sky-400 shrink-0" />
                            <span>
                              {cleanReferredTg ? `@${cleanReferredTg}` : 'Telegram User'}
                              {ref.referred_tg_id ? ` (ID: ${ref.referred_tg_id})` : ''}
                            </span>
                          </>
                        ) : (
                          <span>{ref.referred_email || 'No email'}</span>
                        )}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            ref.gmail_approved_count >= requiredGmailCount
                              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                              : ref.gmail_approved_count > 0
                              ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                              : 'bg-slate-900 text-slate-400 border-slate-700'
                          }`}
                        >
                          <Mail className="w-3 h-3" />
                          Gmail Approved: {ref.gmail_approved_count} / {requiredGmailCount}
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

                    {category === 'Pending' ? (
                      <>
                        <span className="inline-flex items-center gap-1 text-xs font-black text-amber-300 bg-amber-500/10 border border-amber-500/30 px-3 py-1.5 rounded-xl">
                          <Clock className="w-3.5 h-3.5" />
                          Pending
                        </span>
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
                    ) : category === 'Active' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-xl capitalize">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {rawStatusLower === 'completed'
                          ? 'Completed (Active)'
                          : rawStatusLower === 'approved'
                          ? 'Approved (Active)'
                          : 'Active (Paid)'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-black text-rose-400 bg-rose-500/10 border border-rose-500/30 px-3 py-1.5 rounded-xl capitalize">
                        <XCircle className="w-3.5 h-3.5" />
                        {rawStatusLower === 'rejected' ? 'Rejected (Expired)' : 'Expired'}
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
