import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Target,
  Loader2,
  CheckCircle2,
  Clock,
  Sparkles,
  Gift,
  ArrowRight,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import {
  DailyTargetRule,
  DailyTargetTaskType,
  TASK_TYPE_META,
  getBdDayRangeISO,
  loadDailyTargetsConfig,
} from '../lib/targetsAndSpinConfig';

interface TaskCounts {
  approved: number;
  pending: number;
}

type CountsByType = Record<DailyTargetTaskType, TaskCounts>;

const EMPTY_COUNTS: CountsByType = {
  gmail: { approved: 0, pending: 0 },
  facebook: { approved: 0, pending: 0 },
  instagram: { approved: 0, pending: 0 },
  microjob: { approved: 0, pending: 0 },
  dailyjob: { approved: 0, pending: 0 },
  all_jobs: { approved: 0, pending: 0 },
  referral: { approved: 0, pending: 0 },
  any: { approved: 0, pending: 0 },
};

export default function DailyTarget() {
  const { user, profile, refreshProfile } = useAuth();
  const [targets, setTargets] = useState<DailyTargetRule[]>([]);
  const [counts, setCounts] = useState<CountsByType>(EMPTY_COUNTS);
  const [claimedTargetIdsToday, setClaimedTargetIdsToday] = useState<Set<string>>(new Set());
  const [claimHistory, setClaimHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [countdownText, setCountdownText] = useState('');

  const bdDay = useMemo(() => getBdDayRangeISO(), []);

  // Live countdown to midnight Asia/Dhaka
  useEffect(() => {
    const updateTimer = () => {
      const { endISO } = getBdDayRangeISO();
      const diffMs = Math.max(0, new Date(endISO).getTime() - Date.now());
      const hrs = Math.floor(diffMs / (1000 * 60 * 60));
      const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      const secs = Math.floor((diffMs % (1000 * 60)) / 1000);
      setCountdownText(
        `${String(hrs).padStart(2, '0')}ঘ : ${String(mins).padStart(2, '0')}মি : ${String(secs).padStart(2, '0')}সে`
      );
    };
    updateTimer();
    const id = setInterval(updateTimer, 1000);
    return () => clearInterval(id);
  }, []);

  const fetchData = async () => {
    const activeUserId = profile?.id || user?.id;
    if (!activeUserId) return;
    setLoading(true);
    try {
      const { dateStr, startISO, endISO } = getBdDayRangeISO();
      const [loadedTargets, subsRes, microRes, dailyRes, referralsRes, claimsRes] = await Promise.all([
        loadDailyTargetsConfig(),
        supabase
          .from('submissions')
          .select('type, status')
          .eq('user_id', activeUserId)
          .gte('created_at', startISO)
          .lt('created_at', endISO),
        supabase
          .from('micro_job_submissions')
          .select('status')
          .eq('user_id', activeUserId)
          .gte('created_at', startISO)
          .lt('created_at', endISO),
        supabase
          .from('daily_job_submissions')
          .select('status')
          .eq('user_id', activeUserId)
          .gte('created_at', startISO)
          .lt('created_at', endISO),
        supabase
          .from('referrals')
          .select('referred_user_id, status, created_at, updated_at')
          .eq('referrer_id', activeUserId),
        supabase
          .from('daily_target_claims')
          .select('*')
          .eq('user_id', activeUserId)
          .order('created_at', { ascending: false })
          .limit(20),
      ]);

      setTargets(loadedTargets);

      const nextCounts: CountsByType = {
        gmail: { approved: 0, pending: 0 },
        facebook: { approved: 0, pending: 0 },
        instagram: { approved: 0, pending: 0 },
        microjob: { approved: 0, pending: 0 },
        dailyjob: { approved: 0, pending: 0 },
        all_jobs: { approved: 0, pending: 0 },
        referral: { approved: 0, pending: 0 },
        any: { approved: 0, pending: 0 },
      };

      (subsRes.data || []).forEach((row: any) => {
        const t = row.type as 'gmail' | 'facebook' | 'instagram';
        if (t !== 'gmail' && t !== 'facebook' && t !== 'instagram') return;
        if (row.status === 'Approved') {
          nextCounts[t].approved += 1;
          nextCounts.any.approved += 1;
        } else if (row.status === 'Pending') {
          nextCounts[t].pending += 1;
          nextCounts.any.pending += 1;
        }
      });

      (microRes.data || []).forEach((row: any) => {
        if (row.status === 'Approved') {
          nextCounts.microjob.approved += 1;
          nextCounts.all_jobs.approved += 1;
          nextCounts.any.approved += 1;
        } else if (row.status === 'Pending') {
          nextCounts.microjob.pending += 1;
          nextCounts.all_jobs.pending += 1;
          nextCounts.any.pending += 1;
        }
      });

      (dailyRes.data || []).forEach((row: any) => {
        if (row.status === 'Approved') {
          nextCounts.dailyjob.approved += 1;
          nextCounts.all_jobs.approved += 1;
          nextCounts.any.approved += 1;
        } else if (row.status === 'Pending') {
          nextCounts.dailyjob.pending += 1;
          nextCounts.all_jobs.pending += 1;
          nextCounts.any.pending += 1;
        }
      });

      if (!referralsRes.error && Array.isArray(referralsRes.data)) {
        const startMs = new Date(startISO).getTime();
        const endMs = new Date(endISO).getTime();
        const activeRefIdsToday = new Set<string>();
        const pendingRefIdsToday = new Set<string>();

        referralsRes.data.forEach((row: any) => {
          const refUid = row?.referred_user_id;
          if (!refUid) return;
          const normalizedStatus = String(row.status || 'pending').trim().toLowerCase();

          if (
            normalizedStatus === 'completed' ||
            normalizedStatus === 'approved' ||
            normalizedStatus === 'active'
          ) {
            const ts = new Date(String(row.updated_at || row.created_at || '')).getTime();
            if (!isNaN(ts) && ts >= startMs && ts < endMs) {
              activeRefIdsToday.add(refUid);
            }
          } else if (normalizedStatus === 'pending' || normalizedStatus === '') {
            const ts = new Date(String(row.created_at || '')).getTime();
            if (!isNaN(ts) && ts >= startMs && ts < endMs) {
              pendingRefIdsToday.add(refUid);
            }
          }
        });

        activeRefIdsToday.forEach((id) => pendingRefIdsToday.delete(id));
        nextCounts.referral.approved = activeRefIdsToday.size;
        nextCounts.referral.pending = pendingRefIdsToday.size;
      }

      setCounts(nextCounts);

      if (!claimsRes.error) {
        const rows = claimsRes.data || [];
        setClaimHistory(rows);
        const todaySet = new Set<string>();
        rows.forEach((c: any) => {
          if (c.claim_date === dateStr) {
            todaySet.add(c.target_id);
          }
        });
        setClaimedTargetIdsToday(todaySet);
      }
    } catch (err) {
      console.error('Error loading daily targets:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [profile?.id, user?.id]);

  const handleClaim = async (target: DailyTargetRule) => {
    const activeUserId = profile?.id || user?.id;
    if (!activeUserId || claimingId) return;
    setClaimingId(target.id);
    setFeedback(null);

    try {
      const { data, error } = await supabase.rpc('claim_daily_target_bonus', {
        p_user_id: activeUserId,
        p_target_id: target.id,
      });

      if (error) {
        if (
          error.code === 'PGRST202' ||
          error.code === '42883' ||
          error.message?.includes('claim_daily_target_bonus')
        ) {
          throw new Error(
            'এই মুহূর্তে সার্ভিসটি সাময়িকভাবে অনুপলব্ধ। কিছুক্ষণ পর আবার চেষ্টা করুন।'
          );
        }
        throw new Error(error.message);
      }

      const result = Array.isArray(data) ? data[0] : data;
      if (!result?.success) {
        throw new Error(result?.error || 'বোনাস ক্লেইম করা যায়নি।');
      }

      setFeedback({
        type: 'success',
        message: `অভিনন্দন! "${target.title}" পূরণ করায় ৳${result.bonus_amount} বোনাস আপনার ব্যালেন্সে যোগ হয়েছে!`,
      });
      await Promise.all([refreshProfile(), fetchData()]);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'বোনাস ক্লেইম করতে সমস্যা হয়েছে।',
      });
    } finally {
      setClaimingId(null);
    }
  };

  const activeTargets = targets.filter((t) => t.active);
  const claimedCountToday = activeTargets.filter((t) => claimedTargetIdsToday.has(t.id)).length;
  const totalEarnedToday = claimHistory
    .filter((c) => c.claim_date === bdDay.dateStr)
    .reduce((sum, c) => sum + Number(c.bonus_amount || 0), 0);

  return (
    <div className="min-h-screen bg-transparent dark:bg-slate-950 font-sans pb-24 relative text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <div className="absolute top-0 left-0 w-full h-72 bg-gradient-to-b from-emerald-100/70 via-slate-50 to-transparent dark:from-emerald-950/35 dark:via-slate-950 dark:to-transparent -z-10"></div>

      <header className="sticky top-0 z-10 backdrop-blur-md bg-white/85 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Link
              to="/"
              className="p-3 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm transition"
            >
              <ArrowLeft className="w-5 h-5 text-slate-700 dark:text-slate-300" />
            </Link>
            <div>
              <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Target className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                Daily Target (ডেইলি টার্গেট)
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                প্রতিদিনের কাজ অ্যাপ্রুভ হলেই অতিরিক্ত বোনাস ক্লেইম করুন
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 transition active:scale-95 shadow-sm"
          >
            <RefreshCw className={`w-4 h-4 text-emerald-600 dark:text-emerald-400 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">রিফ্রেশ</span>
          </button>
        </div>
      </header>

      <main className="px-4 sm:px-6 lg:px-8 py-6 max-w-6xl mx-auto space-y-6">
        {/* Top Summary Banner */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 flex items-center justify-between shadow-sm">
            <div>
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">চলতি ব্যালেন্স</p>
              <p className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                ৳{profile?.balance !== undefined ? profile.balance.toFixed(2) : '0.00'}
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <Gift className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 flex items-center justify-between shadow-sm">
            <div>
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">আজকের ক্লেইম</p>
              <p className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-1">
                {claimedCountToday}
                <span className="text-sm font-bold text-slate-500 dark:text-slate-400"> / {activeTargets.length} টি</span>
              </p>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">
                আজকের বোনাস: +৳{totalEarnedToday.toFixed(2)}
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Sparkles className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 flex items-center justify-between shadow-sm">
            <div>
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">রিসেট বাকি (BD Time)</p>
              <p className="text-lg sm:text-xl font-black text-amber-600 dark:text-amber-400 font-mono mt-1">
                {countdownText || '--ঘ : --মি : --সে'}
              </p>
              <p className="text-[11px] text-slate-500 font-bold mt-0.5">তারিখ: {bdDay.dateStr}</p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <Clock className="w-6 h-6" />
            </div>
          </div>
        </motion.div>

        {feedback && (
          <div
            className={`p-4 rounded-2xl border text-xs sm:text-sm font-bold flex items-center gap-3 ${
              feedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Targets Grid */}
        {loading ? (
          <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-600 dark:text-emerald-400" />
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">ডেইলি টার্গেট লোড হচ্ছে...</p>
          </div>
        ) : activeTargets.length === 0 ? (
          <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-2">
            <Target className="w-12 h-12 text-slate-400 dark:text-slate-700 mx-auto" />
            <p className="text-base font-black text-slate-700 dark:text-slate-300">এই মুহূর্তে কোনো ডেইলি টার্গেট চালু নেই</p>
            <p className="text-xs text-slate-500 font-bold">অ্যাডমিন নতুন ডেইলি টার্গেট যোগ করলে এখানে দেখা যাবে।</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {activeTargets.map((target, idx) => {
              const meta = TASK_TYPE_META[target.task_type];
              const stats = counts[target.task_type] || { approved: 0, pending: 0 };
              const progressPct = Math.min(100, Math.round((stats.approved / target.required_count) * 100));
              const isCompleted = stats.approved >= target.required_count;
              const isClaimed = claimedTargetIdsToday.has(target.id);
              const isClaimingThis = claimingId === target.id;

              return (
                <motion.div
                  key={target.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className={`rounded-3xl p-5 sm:p-6 border flex flex-col justify-between gap-5 shadow-lg dark:shadow-xl transition ${
                    isClaimed
                      ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-500/30'
                      : isCompleted
                      ? 'bg-white dark:bg-slate-900 border-emerald-400 dark:border-emerald-500/50 shadow-emerald-500/10'
                      : 'bg-white dark:bg-slate-900/80 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black border ${meta.badgeClass}`}>
                        {meta.shortLabel}
                      </span>
                      <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-black">
                        বোনাস +৳{target.bonus_amount}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-base font-black text-slate-900 dark:text-white leading-snug">{target.title}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-1">
                        {target.task_type === 'referral'
                          ? `লক্ষ্য: আজকে ${target.required_count}টি অ্যাক্টিভ রেফার হতে হবে`
                          : `লক্ষ্য: আজকে ${target.required_count}টি ${meta.shortLabel} অ্যাপ্রুভ হতে হবে`}
                      </p>
                    </div>

                    {/* Progress bar */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-500 dark:text-slate-400">
                          {target.task_type === 'referral' ? 'অগ্রগতি (Active)' : 'অগ্রগতি (Approved)'}
                        </span>
                        <span className={isCompleted ? 'text-emerald-600 dark:text-emerald-400 font-black' : 'text-slate-900 dark:text-white font-black'}>
                          {Math.min(stats.approved, target.required_count)} / {target.required_count} ({progressPct}%)
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-950 rounded-full overflow-hidden border border-slate-200 dark:border-slate-800">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isClaimed || isCompleted
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                              : 'bg-gradient-to-r from-indigo-500 to-cyan-400'
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      {stats.pending > 0 && !isClaimed && (
                        <p className="text-[11px] text-amber-600 dark:text-amber-400 font-bold">
                          {target.task_type === 'referral'
                            ? `⏳ পেন্ডিং রেফার: ${stats.pending}টি (অ্যাক্টিভ হলেই যুক্ত হবে)`
                            : `⏳ পেন্ডিং রিভিউ: ${stats.pending}টি (অ্যাপ্রুভ হলেই যুক্ত হবে)`}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Action button */}
                  <div>
                    {isClaimed ? (
                      <div className="w-full py-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-black flex items-center justify-center gap-2">
                        <CheckCircle2 className="w-4 h-4" />
                        আজকে ক্লেইম সম্পন্ন হয়েছে
                      </div>
                    ) : isCompleted ? (
                      <button
                        type="button"
                        onClick={() => handleClaim(target)}
                        disabled={Boolean(claimingId)}
                        className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white text-xs sm:text-sm font-black shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
                      >
                        {isClaimingThis ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Gift className="w-4 h-4" />
                        )}
                        {isClaimingThis ? 'ক্লেইম হচ্ছে...' : `বোনাস ক্লেইম করুন (+৳${target.bonus_amount})`}
                      </button>
                    ) : (
                      <Link
                        to={meta.route}
                        className="w-full py-3.5 rounded-2xl bg-slate-100 hover:bg-indigo-600 dark:bg-slate-950 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-indigo-700 dark:text-indigo-300 hover:text-white text-xs font-black flex items-center justify-center gap-2 transition"
                      >
                        {target.task_type === 'referral' ? 'রেফার করতে যান' : 'কাজ জমা দিতে যান'}
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Claim History */}
        <section className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-850 rounded-3xl p-6 shadow-lg dark:shadow-xl">
          <h3 className="text-base font-black text-slate-900 dark:text-white mb-4 border-b border-slate-200 dark:border-slate-800 pb-3 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            সাম্প্রতিক টার্গেট বোনাস হিস্ট্রি
          </h3>
          {claimHistory.length === 0 ? (
            <p className="text-xs text-slate-500 font-bold py-6 text-center">
              এখনও কোনো ডেইলি টার্গেট বোনাস ক্লেইম করা হয়নি।
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {claimHistory.map((item) => (
                <div
                  key={item.id}
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-black text-slate-800 dark:text-slate-200 truncate">
                      {item.target_title || TASK_TYPE_META[item.task_type as DailyTargetTaskType]?.shortLabel || 'Daily Target'}
                    </p>
                    <p className="text-[10px] text-slate-500 font-bold mt-1">
                      তারিখ: {item.claim_date}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs font-black shrink-0">
                    +৳{item.bonus_amount}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
