import React, { useMemo, useState } from 'react';
import {
  Users,
  CheckCircle2,
  XCircle,
  Loader2,
  Search,
  ShieldCheck,
  Send,
  Clock,
  RefreshCw,
  Sliders,
  Save,
  Zap,
  ShieldOff,
} from 'lucide-react';
import { formatDateTime } from '../lib/dateUtils';
import {
  ReferralRulesConfig,
  ReferralTaskType,
  DEFAULT_REFERRAL_RULES_CONFIG,
  REFERRAL_TASK_OPTIONS,
} from '../lib/referralRulesConfig';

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
  qualifying_approved_count?: number;
  qualifying_rejected_count?: number;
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
  referralRules?: ReferralRulesConfig;
  onChangeReferralRules?: (cfg: ReferralRulesConfig) => void;
  onSaveReferralRules?: (cfg: ReferralRulesConfig) => Promise<void>;
  savingRules?: boolean;
  onApproveReferral: (ref: ReferralAdminRow) => Promise<void>;
  onExpireReferral: (ref: ReferralAdminRow) => Promise<void>;
  actioningId: string | null;
  onRefresh?: () => Promise<void> | void;
}

function getTaskShortLabels(tasks: ReferralTaskType[]): string {
  const labelMap = new Map(REFERRAL_TASK_OPTIONS.map((o) => [o.key, o.shortLabel]));
  return tasks.map((t) => labelMap.get(t) || t).join(', ');
}

export default function ReferralsAdminPanel({
  referrals,
  defaultBonus,
  requiredGmailCount = 1,
  referralRules = DEFAULT_REFERRAL_RULES_CONFIG,
  onChangeReferralRules,
  onSaveReferralRules,
  savingRules = false,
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

  const toggleActivationTask = (task: ReferralTaskType) => {
    if (!onChangeReferralRules) return;
    const exists = referralRules.allowed_activation_tasks.includes(task);
    if (exists && referralRules.allowed_activation_tasks.length <= 1) return;
    const nextTasks = exists
      ? referralRules.allowed_activation_tasks.filter((t) => t !== task)
      : [...referralRules.allowed_activation_tasks, task];
    onChangeReferralRules({
      ...referralRules,
      allowed_activation_tasks: nextTasks,
      gmail_only: nextTasks.length === 1 && nextTasks[0] === 'gmail',
    });
  };

  const toggleExpireTask = (task: ReferralTaskType) => {
    if (!onChangeReferralRules) return;
    const exists = referralRules.allowed_expire_tasks.includes(task);
    if (exists && referralRules.allowed_expire_tasks.length <= 1) return;
    const nextTasks = exists
      ? referralRules.allowed_expire_tasks.filter((t) => t !== task)
      : [...referralRules.allowed_expire_tasks, task];
    onChangeReferralRules({
      ...referralRules,
      allowed_expire_tasks: nextTasks,
    });
  };

  const activationLabelSummary = referralRules.activation_condition_enabled
    ? `${referralRules.required_approved_count}টি (${getTaskShortLabels(referralRules.allowed_activation_tasks)})`
    : 'Auto Active';

  const activeRequiredCount = Math.max(
    1,
    Number(referralRules.required_approved_count || requiredGmailCount || 1)
  );

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Dynamic Referral Rules Control Card */}
      {onChangeReferralRules && onSaveReferralRules && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Sliders className="w-5 h-5 text-indigo-400" />
                Referral Rules Control (রেফার শর্ত নিয়ন্ত্রণ)
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                কয়টি ও কোন কোন কাজ সফল হলে রেফার এক্টিভ হবে এবং কয়টি রিজেক্ট হলে এক্সপায়ার হবে তা এখান থেকে নিয়ন্ত্রণ করুন।
              </p>
            </div>
            <button
              type="button"
              disabled={savingRules}
              onClick={() => void onSaveReferralRules(referralRules)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black transition shadow-lg shadow-indigo-500/20 disabled:opacity-60 cursor-pointer shrink-0"
            >
              {savingRules ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {savingRules ? 'সেভ হচ্ছে...' : 'রুলস সেভ করুন'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Activation Condition Card */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-black text-emerald-400 flex items-center gap-1.5">
                    <Zap className="w-4 h-4" />
                    এক্টিভ শর্ত (Activation Rule)
                  </p>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {referralRules.activation_condition_enabled
                      ? 'নির্বাচিত কাজগুলোর নির্ধারিত সংখ্যা অ্যাপ্রুভ হলেই পেন্ডিং রেফার এক্টিভ হবে।'
                      : 'শর্ত বন্ধ — নতুন ইউজার জয়েন করলেই রেফার অটো এক্টিভ ও বোনাস যোগ হবে!'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onChangeReferralRules({
                      ...referralRules,
                      activation_condition_enabled: !referralRules.activation_condition_enabled,
                    })
                  }
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black border transition cursor-pointer shrink-0 ${
                    referralRules.activation_condition_enabled
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  }`}
                >
                  {referralRules.activation_condition_enabled ? 'শর্ত চালু (ON)' : 'Auto Active (OFF)'}
                </button>
              </div>

              <div
                className={`space-y-4 transition ${
                  referralRules.activation_condition_enabled ? '' : 'opacity-45 pointer-events-none'
                }`}
              >
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1.5">
                    কয়টি কাজ সফল (Approved) হলে রেফার এক্টিভ হবে?
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={referralRules.required_approved_count}
                    onChange={(e) => {
                      const val = Math.max(1, Math.floor(Number(e.target.value) || 1));
                      onChangeReferralRules({
                        ...referralRules,
                        required_approved_count: val,
                        required_gmail_count: val,
                      });
                    }}
                    className="w-full bg-slate-900 border border-slate-700 focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-2">
                    কোন কোন কাজ সফল হলে গণনা হবে?
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {REFERRAL_TASK_OPTIONS.map((opt) => {
                      const selected = referralRules.allowed_activation_tasks.includes(opt.key);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => toggleActivationTask(opt.key)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            selected
                              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                          }`}
                        >
                          {selected ? '✓ ' : ''}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Expiration Condition Card */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-black text-rose-400 flex items-center gap-1.5">
                    <ShieldOff className="w-4 h-4" />
                    এক্সপায়ার শর্ত (Expiration Rule)
                  </p>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {referralRules.expire_condition_enabled
                      ? 'নির্বাচিত কাজগুলোর নির্ধারিত সংখ্যা রিজেক্ট হলে পেন্ডিং রেফার অটো এক্সপায়ার হবে।'
                      : 'শর্ত বন্ধ — কাজ রিজেক্ট হলেও কোনো রেফার অটো এক্সপায়ার হবে না।'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onChangeReferralRules({
                      ...referralRules,
                      expire_condition_enabled: !referralRules.expire_condition_enabled,
                    })
                  }
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black border transition cursor-pointer shrink-0 ${
                    referralRules.expire_condition_enabled
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  {referralRules.expire_condition_enabled ? 'শর্ত চালু (ON)' : 'এক্সপায়ার বন্ধ (OFF)'}
                </button>
              </div>

              <div
                className={`space-y-4 transition ${
                  referralRules.expire_condition_enabled ? '' : 'opacity-45 pointer-events-none'
                }`}
              >
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1.5">
                    কয়টি কাজ রিজেক্ট (Rejected) হলে রেফার এক্সপায়ার হবে?
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={referralRules.max_rejected_count}
                    onChange={(e) => {
                      const val = Math.max(1, Math.floor(Number(e.target.value) || 1));
                      onChangeReferralRules({
                        ...referralRules,
                        max_rejected_count: val,
                      });
                    }}
                    className="w-full bg-slate-900 border border-slate-700 focus:border-rose-500 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-2">
                    কোন কোন কাজ রিজেক্ট হলে এক্সপায়ার গণনা হবে?
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {REFERRAL_TASK_OPTIONS.map((opt) => {
                      const selected = referralRules.allowed_expire_tasks.includes(opt.key);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => toggleExpireTask(opt.key)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            selected
                              ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                          }`}
                        >
                          {selected ? '✓ ' : ''}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Referral List Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5 mb-5">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-400" />
              Referral Verification &amp; Approval
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              এক্টিভ শর্ত: <span className="text-emerald-300 font-bold">{activationLabelSummary}</span> •{' '}
              এক্সপায়ার শর্ত:{' '}
              <span className="text-rose-300 font-bold">
                {referralRules.expire_condition_enabled
                  ? `${referralRules.max_rejected_count}টি রিজেক্ট (${getTaskShortLabels(referralRules.allowed_expire_tasks)})`
                  : 'বন্ধ'}
              </span>{' '}
              • বোনাস: <span className="text-amber-300 font-bold">৳{defaultBonus.toFixed(2)}</span>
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
              const approvedCount = Number(
                ref.qualifying_approved_count ?? ref.gmail_approved_count ?? 0
              );
              const rejectedCount = Number(ref.qualifying_rejected_count ?? 0);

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
                        {referralRules.activation_condition_enabled && (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                              approvedCount >= activeRequiredCount
                                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                                : approvedCount > 0
                                ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                : 'bg-slate-900 text-slate-400 border-slate-700'
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Approved ({getTaskShortLabels(referralRules.allowed_activation_tasks)}): {approvedCount} / {activeRequiredCount}
                          </span>
                        )}
                        {referralRules.expire_condition_enabled && (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                              rejectedCount >= referralRules.max_rejected_count
                                ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                : rejectedCount > 0
                                ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                : 'bg-slate-900 text-slate-400 border-slate-700'
                            }`}
                          >
                            <XCircle className="w-3 h-3" />
                            Rejected ({getTaskShortLabels(referralRules.allowed_expire_tasks)}): {rejectedCount} / {referralRules.max_rejected_count}
                          </span>
                        )}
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
