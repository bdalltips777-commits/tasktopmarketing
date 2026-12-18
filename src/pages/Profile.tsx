import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, User, Mail, Loader2, Key, Star, ShieldCheck, CheckCircle2, XCircle, Clock, AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import ActivityLog from '../components/ActivityLog';
import SiteLegalFooter from '../components/SiteLegalFooter';
import {
  AutoBanConfig,
  DEFAULT_AUTO_BAN_CONFIG,
  UserSuccessStats,
  fetchUserSuccessStats,
  loadAutoBanConfig,
} from '../lib/autoBanConfig';

export default function Profile() {
  const { profile, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const [statsLoading, setStatsLoading] = useState(true);
  const [successStats, setSuccessStats] = useState<UserSuccessStats>({
    approvedCount: 0,
    rejectedCount: 0,
    pendingCount: 0,
    totalReviewed: 0,
    totalSubmissions: 0,
    successRate: null,
    ratingOutOfFive: null,
  });
  const [autoBanConfig, setAutoBanConfig] = useState<AutoBanConfig>(DEFAULT_AUTO_BAN_CONFIG);

  useEffect(() => {
    if (profile?.fullName) {
      setFullName(profile.fullName);
    }
  }, [profile?.fullName]);

  useEffect(() => {
    const loadStats = async () => {
      if (!profile?.id) return;
      setStatsLoading(true);
      try {
        const [stats, banCfg] = await Promise.all([
          fetchUserSuccessStats(profile.id),
          loadAutoBanConfig(),
        ]);
        setSuccessStats(stats);
        setAutoBanConfig(banCfg);
      } finally {
        setStatsLoading(false);
      }
    };
    loadStats();
  }, [profile?.id]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setUpdating(true);
    setError('');
    setSuccess(false);

    try {
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ full_name: fullName })
        .eq('id', profile.id);

      if (updateError) {
        throw new Error(updateError.message);
      }

      setSuccess(true);
      await refreshProfile();
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Error updating profile');
    } finally {
      setUpdating(false);
    }
  };

  const rate = successStats.successRate;
  const starRating = successStats.ratingOutOfFive;
  const isAtRisk =
    profile?.role !== 'admin' &&
    autoBanConfig.enabled &&
    rate !== null &&
    rate < autoBanConfig.min_success_rate;

  const getRatingTier = () => {
    if (rate === null) {
      return {
        label: 'নতুন একাউন্ট',
        badgeClass: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
        barClass: 'from-slate-400 to-slate-500 dark:from-slate-500 dark:to-slate-600',
        textClass: 'text-slate-700 dark:text-slate-300',
      };
    }
    if (rate >= 80) {
      return {
        label: 'চমৎকার (Excellent)',
        badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
        barClass: 'from-emerald-500 to-teal-400',
        textClass: 'text-emerald-600 dark:text-emerald-400',
      };
    }
    if (rate >= 55) {
      return {
        label: 'ভালো (Good)',
        badgeClass: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 border-cyan-500/30',
        barClass: 'from-cyan-500 to-indigo-400',
        textClass: 'text-cyan-600 dark:text-cyan-400',
      };
    }
    if (rate >= (autoBanConfig.enabled ? autoBanConfig.min_success_rate : 35)) {
      return {
        label: 'মোটামুটি (Average)',
        badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
        barClass: 'from-amber-500 to-orange-400',
        textClass: 'text-amber-600 dark:text-amber-400',
      };
    }
    return {
      label: 'ঝুঁকিপূর্ণ (Low)',
      badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30',
      barClass: 'from-rose-500 to-red-400',
      textClass: 'text-rose-600 dark:text-rose-400',
    };
  };

  const tier = getRatingTier();

  return (
    <div className="min-h-screen bg-transparent dark:bg-slate-950 font-sans pb-20 relative text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <div className="absolute top-0 left-0 w-full h-64 bg-gradient-to-b from-indigo-100/70 via-slate-50 to-transparent dark:from-slate-900 dark:via-transparent dark:to-transparent -z-10"></div>
      
      <header className="sticky top-0 z-10 backdrop-blur-md bg-white/85 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center gap-4">
          <Link to="/" className="p-3 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm transition"><ArrowLeft className="w-5 h-5 text-slate-700 dark:text-slate-300" /></Link>
          <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">My Profile (প্রোফাইল)</h1>
        </div>
      </header>

      <div className="px-4 sm:px-6 lg:px-8 py-6 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Profile Card + Account Rating / Success Rate */}
          <div className="lg:col-span-4 space-y-6">
            <section className="bg-white dark:bg-slate-900/60 backdrop-blur-md border border-slate-200 dark:border-slate-850 rounded-[2rem] p-8 shadow-lg dark:shadow-xl flex flex-col items-center text-center">
              <div className="w-24 h-24 bg-gradient-to-tr from-indigo-100 to-indigo-200 dark:from-slate-800 dark:to-indigo-950 rounded-[2rem] border border-indigo-200 dark:border-slate-800 flex items-center justify-center font-black text-4xl text-indigo-600 dark:text-indigo-400 shadow-md dark:shadow-xl mb-6 relative overflow-hidden">
                 {profile?.fullName?.charAt(0).toUpperCase() || 'U'}
                 <div className="absolute inset-0 bg-white/10 dark:bg-white/5"></div>
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">{profile?.fullName}</h2>
              <p className="text-slate-500 dark:text-slate-400 font-bold text-xs mt-0.5 break-all">
                {profile?.authProvider === 'telegram'
                  ? profile.telegramUsername
                    ? `@${profile.telegramUsername}`
                    : `Telegram ID: ${profile.telegramId || 'Connected'}`
                  : profile?.email}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <span className="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
                  {profile?.authProvider === 'telegram' ? 'Telegram Member' : 'Member'}
                </span>
                {profile?.isVerified && (
                  <span className="inline-flex items-center gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 px-3 py-1 rounded-full text-[10px] font-black">
                    <ShieldCheck className="w-3 h-3" /> Verified
                  </span>
                )}
              </div>
            </section>

            {/* Account Rating & Success Rate Card */}
            <section className="bg-white dark:bg-slate-900/60 backdrop-blur-md border border-slate-200 dark:border-slate-850 rounded-[2rem] p-6 shadow-lg dark:shadow-xl space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Star className="w-4 h-4 text-amber-500 dark:text-amber-400 fill-amber-500 dark:fill-amber-400" />
                  একাউন্ট রেটিং ও সাকসেস রেট
                </h3>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${tier.badgeClass}`}>
                  {tier.label}
                </span>
              </div>

              {statsLoading ? (
                <div className="py-6 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-indigo-600 dark:text-indigo-400" />
                </div>
              ) : (
                <>
                  <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 space-y-3">
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">সাকসেস রেট (Success Rate)</p>
                        <p className={`text-3xl font-black mt-0.5 ${tier.textClass}`}>
                          {rate !== null ? `${rate}%` : '—'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">একাউন্ট রেটিং</p>
                        <div className="flex items-center justify-end gap-1 mt-1">
                          {[1, 2, 3, 4, 5].map((idx) => {
                            const filled = starRating !== null && starRating >= idx - 0.3;
                            return (
                              <Star
                                key={idx}
                                className={`w-3.5 h-3.5 ${
                                  filled
                                    ? 'text-amber-500 dark:text-amber-400 fill-amber-500 dark:fill-amber-400'
                                    : 'text-slate-300 dark:text-slate-700'
                                }`}
                              />
                            );
                          })}
                          <span className="text-xs font-black text-amber-600 dark:text-amber-300 ml-1">
                            {starRating !== null ? `${starRating}/5` : 'N/A'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full bg-gradient-to-r ${tier.barClass} rounded-full transition-all duration-500`}
                        style={{ width: `${rate !== null ? Math.min(100, Math.max(0, rate)) : 0}%` }}
                      />
                    </div>

                    {rate === null && (
                      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 text-center pt-1">
                        কাজ সাবমিট ও অ্যাপ্রুভ হলে এখানে আপনার সাকসেস রেট ও রেটিং দেখাবে।
                      </p>
                    )}
                  </div>

                  {/* Approved / Rejected / Pending Breakdown */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 rounded-xl p-2.5 text-center">
                      <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> Approved
                      </p>
                      <p className="text-sm font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {successStats.approvedCount}
                      </p>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 rounded-xl p-2.5 text-center">
                      <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                        <XCircle className="w-3 h-3 text-rose-600 dark:text-rose-400" /> Rejected
                      </p>
                      <p className="text-sm font-black text-rose-600 dark:text-rose-400 mt-0.5">
                        {successStats.rejectedCount}
                      </p>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 rounded-xl p-2.5 text-center">
                      <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                        <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" /> Pending
                      </p>
                      <p className="text-sm font-black text-amber-600 dark:text-amber-300 mt-0.5">
                        {successStats.pendingCount}
                      </p>
                    </div>
                  </div>

                  {autoBanConfig.enabled && isAtRisk && (
                    <div className="bg-rose-500/10 border border-rose-500/25 rounded-xl p-3 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <p className="text-[11px] font-bold text-rose-700 dark:text-rose-200 leading-relaxed">
                        সতর্কতা: আপনার সাকসেস রেট {autoBanConfig.min_success_rate}%-এর নিচে রয়েছে। একাউন্ট নিরাপদ রাখতে সঠিক তথ্য দিয়ে কাজ সাবমিট করুন।
                      </p>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>

          {/* Profile Form */}
          <section className="lg:col-span-4 bg-white dark:bg-slate-900/60 backdrop-blur-md border border-slate-200 dark:border-slate-850 rounded-[2rem] p-6 sm:p-8 shadow-lg dark:shadow-xl">
            <h3 className="text-base font-black text-slate-900 dark:text-white mb-6">Account Details</h3>
            
            <form onSubmit={handleUpdate} className="space-y-5">
              {error && (
                <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold rounded-2xl">
                  {error}
                </div>
              )}
              
              {success && (
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs font-bold rounded-2xl">
                  প্রোফাইল সফলভাবে আপডেট করা হয়েছে!
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-2">Full Name</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                    <User className="w-5 h-5" />
                  </div>
                  <input 
                    type="text" 
                    value={fullName}
                    onChange={e => setFullName(e.target.value)} 
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-2xl pl-11 pr-4 py-4 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500 transition-all shadow-inner font-bold" 
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-2">
                  {profile?.authProvider === 'telegram' ? 'Telegram Account' : 'Email Address'}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                    <Mail className="w-5 h-5" />
                  </div>
                  <input 
                    type="text" 
                    readOnly 
                    value={
                      profile?.authProvider === 'telegram'
                        ? profile.telegramUsername
                          ? `@${profile.telegramUsername} (ID: ${profile.telegramId || ''})`
                          : `Telegram ID: ${profile.telegramId || ''}`
                        : profile?.email || ''
                    } 
                    className="w-full bg-slate-100 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-900 rounded-2xl pl-11 pr-4 py-4 text-xs text-slate-500 outline-none font-bold" 
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-2">Referral Code</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                    <Key className="w-5 h-5" />
                  </div>
                  <input 
                    type="text" 
                    readOnly 
                    value={profile?.referralCode || ''} 
                    className="w-full bg-slate-100 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-900 rounded-2xl pl-11 pr-4 py-4 text-xs text-indigo-600 dark:text-indigo-400 outline-none font-mono font-bold" 
                  />
                </div>
              </div>

              <button 
                type="submit" 
                disabled={updating} 
                className="w-full py-4 mt-6 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl shadow-lg font-black text-xs active:scale-[0.98] transition flex justify-center items-center"
              >
                {updating ? <Loader2 className="w-5 h-5 animate-spin" /> : 'তথ্য সেভ করুন (Save Changes)'}
              </button>
            </form>
          </section>

          {/* Activity Log */}
          <section className="lg:col-span-4 bg-white dark:bg-slate-900/60 backdrop-blur-md border border-slate-200 dark:border-slate-850 rounded-[2rem] p-6 sm:p-8 shadow-lg dark:shadow-xl">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-base font-black text-slate-900 dark:text-white">Recent Activity</h3>
              <Link to="/history" className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 dark:hover:text-indigo-300">View All</Link>
            </div>
            <ActivityLog />
          </section>
        </div>

        <SiteLegalFooter className="mt-8" />
      </div>
    </div>
  );
}
