import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  X,
  User,
  Globe,
  RefreshCw,
  Headphones,
  Wallet,
  TrendingUp,
  ArrowDownCircle,
  CheckCircle2,
  Clock,
  XCircle,
  Copy,
  Mail,
  Facebook,
  Instagram,
  Briefcase,
  Calendar,
  Users,
  Sparkles,
  Target,
  Gift,
  Loader2,
  CreditCard,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatDateTime } from '../lib/dateUtils';
import { getUserPresence } from '../lib/presence';

export type UserModalTab = 'overview' | 'earnings' | 'withdrawals';

interface EarningItem {
  id: string;
  source: 'account' | 'micro_job' | 'daily_job' | 'referral' | 'spin' | 'target' | 'gift_code';
  categoryLabel: string;
  title: string;
  detail: string;
  amount: number;
  status: 'Approved' | 'Pending' | 'Rejected';
  rawStatus: string;
  createdAt: string;
}

interface WithdrawItem {
  id: string;
  method: string;
  accountNumber: string;
  amount: number;
  feeAmount?: number;
  netAmount?: number;
  status: 'Approved' | 'Pending' | 'Rejected';
  rawStatus: string;
  createdAt: string;
  note?: string;
}

interface AdminUserHistoryModalProps {
  user: any | null;
  initialTab?: UserModalTab;
  presenceNow: number;
  minSuccessRate: number;
  onClose: () => void;
  onEnterSupportMode: (usr: any) => void;
  onCopy?: (text: string, label: string) => void;
}

function normalizeStatus(status: unknown): 'Approved' | 'Pending' | 'Rejected' {
  const s = String(status || '').trim().toLowerCase();
  if (['approved', 'paid', 'completed', 'active', 'success'].includes(s)) return 'Approved';
  if (['rejected', 'expired', 'cancelled', 'canceled', 'failed'].includes(s)) return 'Rejected';
  return 'Pending';
}

function parseJsonSafe(raw: any): any {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export default function AdminUserHistoryModal({
  user,
  initialTab = 'overview',
  presenceNow,
  minSuccessRate,
  onClose,
  onEnterSupportMode,
  onCopy,
}: AdminUserHistoryModalProps) {
  const [tab, setTab] = useState<UserModalTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [earnings, setEarnings] = useState<EarningItem[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawItem[]>([]);
  const [earningStatusFilter, setEarningStatusFilter] = useState<'all' | 'Approved' | 'Pending' | 'Rejected'>('all');
  const [earningSourceFilter, setEarningSourceFilter] = useState<'all' | EarningItem['source']>('all');
  const [withdrawFilter, setWithdrawFilter] = useState<'all' | 'Pending' | 'Approved' | 'Rejected'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, user?.id]);

  const handleCopyText = (text: string, label: string, key?: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    if (key) {
      setCopiedId(key);
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1500);
    }
    onCopy?.(text, label);
  };

  const fetchUserHistories = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);

    try {
      const uid = user.id;

      const [
        subsRes,
        microRes,
        dailyRes,
        refsRes,
        spinRes,
        targetRes,
        giftRes,
        withdrawRes,
      ] = await Promise.all([
        supabase
          .from('submissions')
          .select('*')
          .eq('user_id', uid)
          .order('created_at', { ascending: false })
          .limit(300),
        supabase
          .from('micro_job_submissions')
          .select('*, micro_jobs(title, reward_amount)')
          .eq('user_id', uid)
          .order('created_at', { ascending: false })
          .limit(300),
        supabase
          .from('daily_job_submissions')
          .select('*, daily_jobs(title, reward_amount)')
          .eq('user_id', uid)
          .order('created_at', { ascending: false })
          .limit(300),
        supabase
          .from('referrals')
          .select('id, referred_user_id, reward_amount, status, created_at, profiles!referred_user_id(full_name, email)')
          .eq('referrer_id', uid)
          .order('created_at', { ascending: false })
          .limit(200),
        supabase
          .from('lucky_spin_logs')
          .select('*')
          .eq('user_id', uid)
          .order('created_at', { ascending: false })
          .limit(200),
        supabase
          .from('daily_target_claims')
          .select('*')
          .eq('user_id', uid)
          .order('created_at', { ascending: false })
          .limit(200),
        supabase
          .from('gift_code_claims')
          .select('id, claimed_at, gift_codes(code, reward_amount)')
          .eq('user_id', uid)
          .order('claimed_at', { ascending: false })
          .limit(100),
        supabase
          .from('withdrawals')
          .select('*')
          .eq('user_id', uid)
          .order('created_at', { ascending: false })
          .limit(300),
      ]);

      const items: EarningItem[] = [];

      // 1. Account Sell Submissions (Gmail / FB / IG / GiftCode)
      if (!subsRes.error && subsRes.data) {
        for (const s of subsRes.data as any[]) {
          const creds = parseJsonSafe(s.credentials_json);
          const sType = String(s.type || '').toLowerCase();
          let label = 'Account Sell';
          let detail = '';
          if (sType === 'gmail') {
            label = 'Gmail Sell';
            detail = creds.email || creds.identifier || '';
          } else if (sType === 'facebook') {
            label = 'Facebook Sell';
            detail = creds.fbUid || creds.identifier || '';
          } else if (sType === 'instagram') {
            label = 'Instagram Sell';
            detail = creds.identifier || creds.igUid || creds.username || '';
          } else if (sType === 'giftcode') {
            label = 'Gift Code';
            detail = creds.code || '';
          }

          items.push({
            id: `sub-${s.id}`,
            source: sType === 'giftcode' ? 'gift_code' : 'account',
            categoryLabel: label,
            title: label,
            detail,
            amount: Number(s.price_at_submission || 0),
            status: normalizeStatus(s.status),
            rawStatus: String(s.status || 'Pending'),
            createdAt: s.created_at,
          });
        }
      }

      // 2. Micro Jobs
      if (!microRes.error && microRes.data) {
        for (const m of microRes.data as any[]) {
          const jobObj = Array.isArray(m.micro_jobs) ? m.micro_jobs[0] : m.micro_jobs;
          const amount = Number(m.reward_amount ?? jobObj?.reward_amount ?? 0);
          items.push({
            id: `micro-${m.id}`,
            source: 'micro_job',
            categoryLabel: 'Micro Job',
            title: jobObj?.title || 'Micro Job',
            detail: m.proof_text ? String(m.proof_text).slice(0, 80) : '',
            amount,
            status: normalizeStatus(m.status),
            rawStatus: String(m.status || 'Pending'),
            createdAt: m.created_at,
          });
        }
      }

      // 3. Daily Jobs
      if (!dailyRes.error && dailyRes.data) {
        for (const d of dailyRes.data as any[]) {
          const jobObj = Array.isArray(d.daily_jobs) ? d.daily_jobs[0] : d.daily_jobs;
          const amount = Number(d.reward_amount ?? jobObj?.reward_amount ?? 0);
          items.push({
            id: `daily-${d.id}`,
            source: 'daily_job',
            categoryLabel: 'Daily Job',
            title: jobObj?.title || 'Daily Job',
            detail: d.proof_text ? String(d.proof_text).slice(0, 80) : '',
            amount,
            status: normalizeStatus(d.status),
            rawStatus: String(d.status || 'Pending'),
            createdAt: d.created_at,
          });
        }
      }

      // 4. Referrals (earned by this user as referrer)
      if (!refsRes.error && refsRes.data) {
        for (const r of refsRes.data as any[]) {
          const refProfile = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
          items.push({
            id: `ref-${r.id}`,
            source: 'referral',
            categoryLabel: 'Referral Bonus',
            title: refProfile?.full_name || 'Referred User',
            detail: refProfile?.email || r.referred_user_id?.slice(0, 8) || '',
            amount: Number(r.reward_amount || 0),
            status: normalizeStatus(r.status),
            rawStatus: String(r.status || 'Pending'),
            createdAt: r.created_at,
          });
        }
      }

      // 5. Lucky Spin Rewards
      if (!spinRes.error && spinRes.data) {
        for (const sp of spinRes.data as any[]) {
          const win = Number(sp.win_amount || 0);
          const isFree = Boolean(sp.is_free || sp.tier === 'free');
          items.push({
            id: `spin-${sp.id}`,
            source: 'spin',
            categoryLabel: isFree ? 'Free Spin' : 'Lucky Spin',
            title: sp.segment_label || (isFree ? 'Free Spin' : `Spin (${sp.tier || 'medium'})`),
            detail: isFree
              ? 'ফ্রি স্পিন'
              : `Cost: ৳${Number(sp.spin_cost || 0)} • Net: ${Number(sp.net_change || 0) >= 0 ? '+' : ''}৳${Number(sp.net_change || 0)}`,
            amount: win,
            status: 'Approved',
            rawStatus: 'Approved',
            createdAt: sp.created_at,
          });
        }
      }

      // 6. Daily Target Claims
      if (!targetRes.error && targetRes.data) {
        for (const tc of targetRes.data as any[]) {
          items.push({
            id: `target-${tc.id}`,
            source: 'target',
            categoryLabel: 'Daily Target',
            title: tc.target_title || `Target (${tc.task_type || ''})`,
            detail: `Date: ${tc.claim_date || ''} • Required: ${tc.required_count || 0}`,
            amount: Number(tc.bonus_amount || 0),
            status: 'Approved',
            rawStatus: 'Approved',
            createdAt: tc.created_at,
          });
        }
      }

      // 7. Gift Code Claims
      if (!giftRes.error && giftRes.data) {
        for (const g of giftRes.data as any[]) {
          const codeObj = Array.isArray(g.gift_codes) ? g.gift_codes[0] : g.gift_codes;
          items.push({
            id: `gift-${g.id}`,
            source: 'gift_code',
            categoryLabel: 'Gift Code',
            title: `Gift Code: ${codeObj?.code || 'CODE'}`,
            detail: 'Claimed bonus',
            amount: Number(codeObj?.reward_amount || 0),
            status: 'Approved',
            rawStatus: 'Approved',
            createdAt: g.claimed_at,
          });
        }
      }

      items.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      setEarnings(items);

      // 8. Withdrawals
      if (!withdrawRes.error && withdrawRes.data) {
        const wItems: WithdrawItem[] = (withdrawRes.data as any[]).map((w) => ({
          id: w.id,
          method: w.payment_method || w.method || 'Unknown',
          accountNumber: w.account_number || w.number || '',
          amount: Number(w.amount || 0),
          feeAmount: w.fee_amount !== undefined && w.fee_amount !== null ? Number(w.fee_amount) : undefined,
          netAmount: w.net_amount !== undefined && w.net_amount !== null ? Number(w.net_amount) : undefined,
          status: normalizeStatus(w.status),
          rawStatus: String(w.status || 'Pending'),
          createdAt: w.created_at,
          note: w.admin_note || w.reject_reason || '',
        }));
        setWithdrawals(wItems);
      } else {
        setWithdrawals([]);
      }
    } catch (err) {
      console.error('Error loading user histories:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (user?.id) {
      void fetchUserHistories();
    } else {
      setEarnings([]);
      setWithdrawals([]);
    }
  }, [user?.id, fetchUserHistories]);

  const earningSummary = useMemo(() => {
    let approvedTotal = 0;
    let pendingTotal = 0;
    let approvedCount = 0;
    let pendingCount = 0;
    let rejectedCount = 0;

    for (const item of earnings) {
      if (item.status === 'Approved') {
        approvedTotal += item.amount;
        approvedCount += 1;
      } else if (item.status === 'Pending') {
        pendingTotal += item.amount;
        pendingCount += 1;
      } else {
        rejectedCount += 1;
      }
    }

    return { approvedTotal, pendingTotal, approvedCount, pendingCount, rejectedCount };
  }, [earnings]);

  const withdrawSummary = useMemo(() => {
    let paidTotal = 0;
    let pendingTotal = 0;
    let rejectedTotal = 0;
    let paidCount = 0;
    let pendingCount = 0;
    let rejectedCount = 0;

    for (const w of withdrawals) {
      if (w.status === 'Approved') {
        paidTotal += w.amount;
        paidCount += 1;
      } else if (w.status === 'Pending') {
        pendingTotal += w.amount;
        pendingCount += 1;
      } else {
        rejectedTotal += w.amount;
        rejectedCount += 1;
      }
    }

    return { paidTotal, pendingTotal, rejectedTotal, paidCount, pendingCount, rejectedCount };
  }, [withdrawals]);

  const filteredEarnings = useMemo(() => {
    return earnings.filter((item) => {
      if (earningStatusFilter !== 'all' && item.status !== earningStatusFilter) return false;
      if (earningSourceFilter !== 'all' && item.source !== earningSourceFilter) return false;
      return true;
    });
  }, [earnings, earningStatusFilter, earningSourceFilter]);

  const filteredWithdrawals = useMemo(() => {
    return withdrawals.filter((w) => {
      if (withdrawFilter !== 'all' && w.status !== withdrawFilter) return false;
      return true;
    });
  }, [withdrawals, withdrawFilter]);

  if (!user) return null;

  const modalPresence = getUserPresence(user.last_seen_at, presenceNow);

  const getSourceIcon = (item: EarningItem) => {
    if (item.source === 'account') {
      if (item.categoryLabel.includes('Gmail')) return <Mail className="w-4 h-4 text-rose-400" />;
      if (item.categoryLabel.includes('Facebook')) return <Facebook className="w-4 h-4 text-blue-400" />;
      return <Instagram className="w-4 h-4 text-pink-400" />;
    }
    if (item.source === 'micro_job') return <Briefcase className="w-4 h-4 text-indigo-400" />;
    if (item.source === 'daily_job') return <Calendar className="w-4 h-4 text-cyan-400" />;
    if (item.source === 'referral') return <Users className="w-4 h-4 text-emerald-400" />;
    if (item.source === 'spin') return <Sparkles className="w-4 h-4 text-amber-400" />;
    if (item.source === 'target') return <Target className="w-4 h-4 text-violet-400" />;
    return <Gift className="w-4 h-4 text-fuchsia-400" />;
  };

  const renderStatusBadge = (status: 'Approved' | 'Pending' | 'Rejected', rawStatus: string) => {
    const display = String(rawStatus || status).toUpperCase();
    if (status === 'Approved') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          <CheckCircle2 className="w-3 h-3" />
          {display}
        </span>
      );
    }
    if (status === 'Rejected') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/15 text-rose-300 border border-rose-500/30">
          <XCircle className="w-3 h-3" />
          {display}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-300 border border-amber-500/30">
        <Clock className="w-3 h-3" />
        {display}
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl max-h-[92vh] shadow-2xl relative overflow-hidden flex flex-col">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 via-cyan-500 to-emerald-500" />

        {/* Header */}
        <div className="p-5 sm:p-6 pb-4 border-b border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-indigo-400 font-black text-lg shrink-0">
              {user.full_name ? user.full_name[0].toUpperCase() : <User className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-black text-white truncate">
                {user.full_name || 'N/A'}
              </h3>
              <p className="text-xs text-slate-400 font-mono truncate">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onEnterSupportMode(user)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition active:scale-95 cursor-pointer"
              title="সাপোর্ট মোডে এই ইউজারের একাউন্টে প্রবেশ করুন"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">সাপোর্ট মোড</span>
            </button>
            <button
              type="button"
              onClick={fetchUserHistories}
              disabled={loading}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-750 border border-slate-700 text-slate-300 transition cursor-pointer"
              title="Refresh histories"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-400' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 sm:px-6 pt-3 pb-0 border-b border-slate-800 flex items-center gap-2 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`px-4 py-2.5 text-xs font-black border-b-2 transition whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'overview'
                ? 'border-indigo-500 text-indigo-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            Overview
          </button>
          <button
            type="button"
            onClick={() => setTab('earnings')}
            className={`px-4 py-2.5 text-xs font-black border-b-2 transition whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'earnings'
                ? 'border-emerald-500 text-emerald-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Earning History ({earnings.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('withdrawals')}
            className={`px-4 py-2.5 text-xs font-black border-b-2 transition whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'withdrawals'
                ? 'border-amber-500 text-amber-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <ArrowDownCircle className="w-3.5 h-3.5" />
            Withdraw History ({withdrawals.length})
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {tab === 'overview' && (
            <div className="space-y-5">
              {/* Support Mode Action Callout */}
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Headphones className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-black text-amber-200">Admin Support Mode</p>
                    <p className="text-[11px] text-amber-200/75">
                      সরাসরি এই ইউজারের একাউন্টে প্রবেশ করে ড্যাশবোর্ড, কাজ, উইথড্র, হিস্টরি ইত্যাদি পরিচালনা করুন।
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterSupportMode(user)}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition active:scale-95 shrink-0 cursor-pointer"
                >
                  একাউন্টে প্রবেশ করুন
                </button>
              </div>

              {/* Bio Grid */}
              <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <p className="text-slate-500 font-bold">Role</p>
                  <p className="text-slate-200 font-black uppercase text-[11px] mt-0.5">{user.role || 'User'}</p>
                </div>
                <div>
                  <p className="text-slate-500 font-bold">Status</p>
                  <p className={`font-black text-[11px] mt-0.5 ${user.is_blocked ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {user.is_blocked ? 'Blocked' : 'Active'}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <p className="text-slate-500 font-bold">Last IP Address</p>
                  <div className="inline-flex items-center gap-2 mt-0.5">
                    {user.last_ip ? (
                      <button
                        type="button"
                        onClick={() => handleCopyText(user.last_ip, `IP copied: ${user.last_ip}`, 'ip')}
                        className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 font-mono font-bold text-[11px]"
                      >
                        <Globe className="w-3 h-3 text-cyan-400" />
                        {user.last_ip}
                      </button>
                    ) : (
                      <span className="text-slate-500 font-semibold text-[11px]">Not recorded yet</span>
                    )}
                    {modalPresence.status === 'online' && (
                      <span
                        title="অনলাইনে আছেন (Active now)"
                        className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)] animate-pulse shrink-0"
                      />
                    )}
                    {modalPresence.status === 'recent' && modalPresence.label && (
                      <span
                        title={`${modalPresence.label} আগে অফলাইন হয়েছেন`}
                        className="px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[10px] font-black leading-none tabular-nums shrink-0"
                      >
                        {modalPresence.label}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Financial Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-950/40 p-3.5 rounded-xl border border-slate-800">
                  <p className="text-[10px] text-slate-500 font-bold flex items-center gap-1">
                    <Wallet className="w-3 h-3 text-emerald-400" /> Current Balance
                  </p>
                  <p className="text-base text-emerald-400 font-black mt-1">৳{Number(user.wallet_balance || 0).toFixed(2)}</p>
                </div>
                <div className="bg-slate-950/40 p-3.5 rounded-xl border border-slate-800">
                  <p className="text-[10px] text-slate-500 font-bold">Total Earned (Live)</p>
                  <p className="text-base text-cyan-300 font-black mt-1">৳{earningSummary.approvedTotal.toFixed(2)}</p>
                </div>
                <div className="bg-slate-950/40 p-3.5 rounded-xl border border-slate-800">
                  <p className="text-[10px] text-slate-500 font-bold">Total Paid Withdraw</p>
                  <p className="text-base text-indigo-300 font-black mt-1">৳{withdrawSummary.paidTotal.toFixed(2)}</p>
                </div>
                <div className="bg-slate-950/40 p-3.5 rounded-xl border border-slate-800">
                  <p className="text-[10px] text-slate-500 font-bold">Pending Withdraw</p>
                  <p className="text-base text-amber-300 font-black mt-1">৳{withdrawSummary.pendingTotal.toFixed(2)}</p>
                </div>
              </div>

              {/* Activity Stats */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-950/30 p-3.5 rounded-xl border border-slate-800/80">
                  <p className="text-[10px] text-slate-500 font-bold">Registration Date</p>
                  <p className="text-xs text-slate-300 font-extrabold mt-1">{formatDateTime(user.createdAt || user.created_at)}</p>
                </div>
                <div className="bg-slate-950/30 p-3.5 rounded-xl border border-slate-800/80">
                  <p className="text-[10px] text-slate-500 font-bold">Account Submissions</p>
                  <p className="text-xs text-slate-300 font-extrabold mt-1">
                    {user.totalSubmissions ?? 0}{' '}
                    <span className="text-slate-500 font-medium">({user.approvedSubmissions ?? 0} approved)</span>
                  </p>
                </div>
                <div className="bg-indigo-500/5 p-3.5 rounded-xl border border-indigo-500/15 flex justify-between items-center">
                  <span className="text-xs font-bold text-slate-400">Success Rate</span>
                  <span
                    className={`text-sm font-black ${
                      user.successRate === null || user.successRate === undefined
                        ? 'text-slate-400'
                        : user.successRate >= minSuccessRate
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {user.successRate !== null && user.successRate !== undefined ? `${user.successRate}%` : 'N/A'}
                  </span>
                </div>
                <div className="bg-emerald-500/10 p-3.5 rounded-xl border border-emerald-500/20 flex justify-between items-center">
                  <span className="text-xs font-bold text-emerald-300">Referrals</span>
                  <span className="text-xs font-black text-emerald-300">
                    {user.activeReferrals || 0} Active / {user.pendingReferrals || 0} Pending
                  </span>
                </div>
              </div>
            </div>
          )}

          {tab === 'earnings' && (
            <div className="space-y-4">
              {/* Summary Strip */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                  <p className="text-[10px] font-bold text-emerald-300/80">মোট আয় (Approved)</p>
                  <p className="text-sm sm:text-base font-black text-emerald-300 mt-0.5">৳{earningSummary.approvedTotal.toFixed(2)}</p>
                  <p className="text-[10px] text-emerald-300/70 font-semibold">{earningSummary.approvedCount} টি কাজ</p>
                </div>
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25">
                  <p className="text-[10px] font-bold text-amber-300/80">পেন্ডিং (Pending)</p>
                  <p className="text-sm sm:text-base font-black text-amber-300 mt-0.5">৳{earningSummary.pendingTotal.toFixed(2)}</p>
                  <p className="text-[10px] text-amber-300/70 font-semibold">{earningSummary.pendingCount} টি কাজ</p>
                </div>
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25">
                  <p className="text-[10px] font-bold text-rose-300/80">রিজেক্টেড (Rejected)</p>
                  <p className="text-sm sm:text-base font-black text-rose-300 mt-0.5">{earningSummary.rejectedCount}</p>
                  <p className="text-[10px] text-rose-300/70 font-semibold">টি কাজ</p>
                </div>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'Approved', 'Pending', 'Rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setEarningStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        earningStatusFilter === st
                          ? 'bg-indigo-600/25 border-indigo-500/50 text-indigo-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {st === 'all' ? 'সব স্ট্যাটাস' : st}
                    </button>
                  ))}
                </div>
                <select
                  value={earningSourceFilter}
                  onChange={(e) => setEarningSourceFilter(e.target.value as any)}
                  className="bg-slate-950 border border-slate-800 text-slate-300 rounded-lg px-2.5 py-1.5 text-[11px] font-bold outline-none focus:border-indigo-500"
                >
                  <option value="all">সব ক্যাটাগরি</option>
                  <option value="account">Account Sell</option>
                  <option value="micro_job">Micro Job</option>
                  <option value="daily_job">Daily Job</option>
                  <option value="referral">Referral</option>
                  <option value="spin">Lucky / Free Spin</option>
                  <option value="target">Daily Target</option>
                  <option value="gift_code">Gift Code</option>
                </select>
              </div>

              {/* Earning List */}
              {loading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs font-bold">
                  <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
                  লোড হচ্ছে...
                </div>
              ) : filteredEarnings.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs font-bold bg-slate-950/40 rounded-xl border border-slate-800">
                  কোনো Earning History পাওয়া যায়নি।
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredEarnings.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 hover:border-slate-700 flex items-center justify-between gap-3 transition"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                          {getSourceIcon(item)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-black text-slate-100 truncate">{item.title}</span>
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                              {item.categoryLabel}
                            </span>
                          </div>
                          {item.detail && (
                            <p className="text-[11px] text-slate-400 font-mono truncate max-w-[320px] mt-0.5">
                              {item.detail}
                            </p>
                          )}
                          <p className="text-[10px] text-slate-500 mt-0.5">{formatDateTime(item.createdAt)}</p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className={`text-xs sm:text-sm font-black ${item.status === 'Rejected' ? 'text-slate-500 line-through' : 'text-emerald-400'}`}>
                          +৳{item.amount.toFixed(2)}
                        </span>
                        {renderStatusBadge(item.status, item.rawStatus)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'withdrawals' && (
            <div className="space-y-4">
              {/* Summary Strip */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                  <p className="text-[10px] font-bold text-emerald-300/80">মোট পেইড (Paid)</p>
                  <p className="text-sm sm:text-base font-black text-emerald-300 mt-0.5">৳{withdrawSummary.paidTotal.toFixed(2)}</p>
                  <p className="text-[10px] text-emerald-300/70 font-semibold">{withdrawSummary.paidCount} টি রিকোয়েস্ট</p>
                </div>
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25">
                  <p className="text-[10px] font-bold text-amber-300/80">পেন্ডিং (Pending)</p>
                  <p className="text-sm sm:text-base font-black text-amber-300 mt-0.5">৳{withdrawSummary.pendingTotal.toFixed(2)}</p>
                  <p className="text-[10px] text-amber-300/70 font-semibold">{withdrawSummary.pendingCount} টি রিকোয়েস্ট</p>
                </div>
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25">
                  <p className="text-[10px] font-bold text-rose-300/80">রিজেক্টেড (Rejected)</p>
                  <p className="text-sm sm:text-base font-black text-rose-300 mt-0.5">৳{withdrawSummary.rejectedTotal.toFixed(2)}</p>
                  <p className="text-[10px] text-rose-300/70 font-semibold">{withdrawSummary.rejectedCount} টি রিকোয়েস্ট</p>
                </div>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'Pending', 'Approved', 'Rejected'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setWithdrawFilter(st)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      withdrawFilter === st
                        ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {st === 'all' ? 'সব উইথড্র' : st}
                  </button>
                ))}
              </div>

              {/* Withdraw List */}
              {loading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs font-bold">
                  <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
                  লোড হচ্ছে...
                </div>
              ) : filteredWithdrawals.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs font-bold bg-slate-950/40 rounded-xl border border-slate-800">
                  কোনো Withdraw History পাওয়া যায়নি।
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredWithdrawals.map((w) => (
                    <div
                      key={w.id}
                      className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 hover:border-slate-700 flex items-center justify-between gap-3 transition"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0 text-amber-400">
                          <CreditCard className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-black text-white">{w.method}</span>
                            {w.accountNumber && (
                              <button
                                type="button"
                                onClick={() => handleCopyText(w.accountNumber, `Number copied: ${w.accountNumber}`, w.id)}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[11px] font-mono text-cyan-300 hover:border-cyan-500/40"
                              >
                                {w.accountNumber}
                                <Copy className="w-3 h-3" />
                                {copiedId === w.id && <span className="text-[9px] text-emerald-400">Copied</span>}
                              </button>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-500 mt-1">{formatDateTime(w.createdAt)}</p>
                          {(w.feeAmount !== undefined && w.feeAmount > 0) && (
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              Fee: ৳{w.feeAmount.toFixed(2)}
                              {w.netAmount !== undefined ? ` • Net: ৳${w.netAmount.toFixed(2)}` : ''}
                            </p>
                          )}
                          {w.note && (
                            <p className="text-[10px] text-rose-300/90 mt-0.5">{w.note}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="text-sm font-black text-white">৳{w.amount.toFixed(2)}</span>
                        {renderStatusBadge(w.status, w.rawStatus)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-slate-950/40">
          <button
            type="button"
            onClick={() => onEnterSupportMode(user)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-black transition cursor-pointer"
          >
            <Headphones className="w-3.5 h-3.5" />
            সাপোর্ট মোডে প্রবেশ করুন
          </button>
          <button
            type="button"
            onClick={onClose}
            className="bg-slate-800 hover:bg-slate-750 text-slate-200 px-5 py-2 rounded-xl text-xs font-black transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
