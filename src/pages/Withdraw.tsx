import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, Loader2, CheckCircle2, AlertTriangle, Lock, ShieldCheck, Users, X, ArrowRight, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { sendTelegramMessage } from '../lib/telegram';
import VerificationFeeModal from '../components/VerificationFeeModal';
import {
  VerificationFeeConfig,
  DEFAULT_VERIFICATION_FEE_CONFIG,
  loadVerificationFeeConfig,
} from '../lib/verificationFeeConfig';
import {
  WithdrawSettingsConfig,
  WithdrawMethodName,
  DEFAULT_WITHDRAW_SETTINGS,
  DEFAULT_FEE_MAP,
  loadWithdrawSettings,
  isAmountAllowedForMethod,
  getAllowedAmountsForMethod,
  getFeeForAmount,
  fetchUserHistoricalReferralCount,
} from '../lib/withdrawConfig';

export function getWithdrawalFee(amount: number): number {
  return DEFAULT_FEE_MAP[amount] || 0;
}

interface ToastMessage {
  type: 'error' | 'success';
  message: string;
}

export default function Withdraw() {
  const { user, profile, refreshProfile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [withdrawSettings, setWithdrawSettings] = useState<WithdrawSettingsConfig>(DEFAULT_WITHDRAW_SETTINGS);
  const [paymentMethod, setPaymentMethod] = useState<WithdrawMethodName>('bKash');
  const [amount, setAmount] = useState('50');
  const [accountNumber, setAccountNumber] = useState('');

  const [verificationConfig, setVerificationConfig] = useState<VerificationFeeConfig>(
    DEFAULT_VERIFICATION_FEE_CONFIG
  );
  const [latestVerifyRequest, setLatestVerifyRequest] = useState<any | null>(null);
  const [showVerifyModal, setShowVerifyModal] = useState(false);

  const [referralStats, setReferralStats] = useState<{
    totalCount: number;
    activeCount: number;
    pendingCount: number;
  }>({ totalCount: 0, activeCount: 0, pendingCount: 0 });
  const [showReferralModal, setShowReferralModal] = useState(false);

  const showToast = (type: 'error' | 'success', message: string) => {
    setToast({ type, message });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const activeConfig = withdrawSettings[paymentMethod];
  const anyMethodEnabled = withdrawSettings.bKash.enabled || withdrawSettings.Nagad.enabled;
  const allowedAmountsForMethod = React.useMemo(
    () => getAllowedAmountsForMethod(activeConfig),
    [activeConfig]
  );

  const receivableAmount = React.useMemo(() => {
    const numAmount = Number(amount);
    if (!numAmount || isNaN(numAmount)) return 0;
    const fee = getFeeForAmount(numAmount, activeConfig);
    return Math.max(0, numAmount - fee);
  }, [amount, activeConfig]);

  const fetchLatestVerificationRequest = async (uid: string) => {
    try {
      const { data, error: reqErr } = await supabase
        .from('verification_fees')
        .select('*')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(1);
      if (!reqErr && data && data.length > 0) {
        setLatestVerifyRequest(data[0]);
      } else {
        setLatestVerifyRequest(null);
      }
    } catch {
      // Ignore if verification_fees table is not provisioned yet
    }
  };

  useEffect(() => {
    const initSettings = async () => {
      setSettingsLoading(true);
      try {
        const [cfg, verifyCfg] = await Promise.all([
          loadWithdrawSettings(),
          loadVerificationFeeConfig(),
        ]);
        setWithdrawSettings(cfg);
        setVerificationConfig(verifyCfg);

        if (user?.id) {
          const [, refCounts] = await Promise.all([
            fetchLatestVerificationRequest(user.id),
            fetchUserHistoricalReferralCount(user.id, cfg.referral_requirement?.count_mode || 'active'),
          ]);
          setReferralStats(refCounts);
        }

        // Pick an enabled method automatically
        let initialMethod: WithdrawMethodName = 'bKash';
        if (!cfg.bKash.enabled && cfg.Nagad.enabled) {
          initialMethod = 'Nagad';
        }
        setPaymentMethod(initialMethod);

        // Pick first valid amount for that method
        const validAmounts = getAllowedAmountsForMethod(cfg[initialMethod]);
        if (validAmounts.length > 0) {
          setAmount(String(validAmounts[0]));
        } else {
          setAmount('');
        }
      } catch (e) {
        console.error(e);
      } finally {
        setSettingsLoading(false);
      }
    };
    initSettings();
  }, [user?.id, profile?.isVerified]);

  // Ensure amount stays valid whenever paymentMethod or settings change
  useEffect(() => {
    if (!activeConfig.enabled) return;
    const currentAmt = Number(amount);
    if (!isAmountAllowedForMethod(currentAmt, activeConfig)) {
      const valid = getAllowedAmountsForMethod(activeConfig);
      setAmount(valid.length > 0 ? String(valid[0]) : '');
    }
  }, [paymentMethod, activeConfig, amount]);

  const handleSelectMethod = (method: WithdrawMethodName) => {
    if (!withdrawSettings[method].enabled) return;
    setError('');
    setPaymentMethod(method);
    const valid = getAllowedAmountsForMethod(withdrawSettings[method]);
    if (!isAmountAllowedForMethod(Number(amount), withdrawSettings[method])) {
      setAmount(valid.length > 0 ? String(valid[0]) : '');
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !user) return;
    setLoading(true);
    setError('');

    try {
      // 1. Re-fetch latest withdraw rules so live admin toggles take effect immediately
      const latestSettings = await loadWithdrawSettings();
      setWithdrawSettings(latestSettings);
      const latestMethodConfig = latestSettings[paymentMethod];

      if (!latestMethodConfig.enabled) {
        throw new Error(
          latestMethodConfig.closed_notice?.trim() ||
            `${paymentMethod} উইথড্র বর্তমানে সাময়িকভাবে বন্ধ রয়েছে। অনুগ্রহ করে অন্য মেথড ব্যবহার করুন।`
        );
      }

      const withdrawAmount = Number(amount);
      if (!withdrawAmount || isNaN(withdrawAmount)) {
        throw new Error('অনুগ্রহ করে একটি বৈধ টাকার পরিমাণ নির্বাচন করুন।');
      }

      if (withdrawAmount < latestMethodConfig.min_amount) {
        throw new Error(`${paymentMethod}-এ সর্বনিম্ন উইথড্র লিমিট ৳${latestMethodConfig.min_amount} টাকা।`);
      }

      if (withdrawAmount > latestMethodConfig.max_amount) {
        throw new Error(`${paymentMethod}-এ সর্বোচ্চ উইথড্র লিমিট ৳${latestMethodConfig.max_amount} টাকা।`);
      }

      if (!isAmountAllowedForMethod(withdrawAmount, latestMethodConfig)) {
        throw new Error(
          `৳${withdrawAmount} টাকার উইথড্র অপশনটি বর্তমানে ${paymentMethod}-এর জন্য বন্ধ রয়েছে। অনুগ্রহ করে অন্য পরিমাণ নির্বাচন করুন।`
        );
      }

      const cleanedAccountNumber = accountNumber.trim();
      if (!cleanedAccountNumber) {
        throw new Error('অনুগ্রহ করে আপনার সঠিক পেমেন্ট একাউন্ট নম্বর লিখুন।');
      }

      // 2. Pre-check balance before verification / referral modals
      if (profile.balance < withdrawAmount) {
        throw new Error('আপনার পর্যাপ্ত ব্যালেন্স নেই!');
      }

      const { data: liveBalProfile } = await supabase
        .from('profiles')
        .select('wallet_balance, is_verified')
        .eq('id', user.id)
        .single();

      if (liveBalProfile && Number(liveBalProfile.wallet_balance || 0) < withdrawAmount) {
        throw new Error('আপনার পর্যাপ্ত ব্যালেন্স নেই!');
      }

      // 3. Check live Account Verification Fee (Add Fee)
      const latestVerifyCfg = await loadVerificationFeeConfig();
      setVerificationConfig(latestVerifyCfg);

      const isUserVerified = Boolean(profile.isVerified || liveBalProfile?.is_verified);
      if (liveBalProfile?.is_verified && !profile.isVerified) {
        await refreshProfile();
      }

      if (latestVerifyCfg.enabled && latestVerifyCfg.amount > 0 && !isUserVerified) {
        await fetchLatestVerificationRequest(user.id);
        setShowVerifyModal(true);
        setLoading(false);
        return;
      }

      // 4. Check Admin Active Referral Requirement (Pending referrals NEVER count as Active)
      const counts = await fetchUserHistoricalReferralCount(
        user.id,
        latestSettings.referral_requirement?.count_mode || 'active'
      );
      setReferralStats(counts);

      const refReq = latestSettings.referral_requirement;
      if (refReq?.enabled && refReq.required_count > 0) {
        if (counts.activeCount < refReq.required_count) {
          const msg = `উইথড্র করতে কমপক্ষে ${refReq.required_count}টি সফল (Active) রেফার প্রয়োজন। আপনার Active রেফার: ${counts.activeCount}টি (Pending: ${counts.pendingCount}টি — পেন্ডিং রেফার Active হিসেবে গণনা হয় না)।`;
          setShowReferralModal(true);
          setError(msg);
          showToast('error', msg);
          setLoading(false);
          return;
        }
      }

      // 5. Bulletproof Atomic Withdrawal via Supabase RPC (NEVER deduct wallet_balance from client)
      const { data: rpcData, error: rpcError } = await supabase.rpc('request_withdrawal_safe', {
        p_user_id: user.id,
        p_amount: withdrawAmount,
        p_method: paymentMethod,
        p_account_number: cleanedAccountNumber,
      });

      if (rpcError) {
        const cleanMessage = rpcError.message?.includes('WITHDRAW_BLOCKED:')
          ? rpcError.message.replace('WITHDRAW_BLOCKED:', '').trim()
          : rpcError.message || 'উইথড্র রিকোয়েস্ট প্রসেস করা সম্ভব হয়নি। আপনার ব্যালেন্স অপরিবর্তিত রয়েছে।';
        throw new Error(cleanMessage);
      }

      const rpcResult = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      if (!rpcResult || rpcResult.ok !== true) {
        const errMsg =
          rpcResult?.error ||
          'উইথড্র রিকোয়েস্ট সম্পন্ন হয়নি। আপনার ব্যালেন্স অপরিবর্তিত রয়েছে।';
        throw new Error(errMsg);
      }

      // Refresh profile balance only after server-side atomic RPC succeeded
      await refreshProfile();

      const message = `💰 <b>New Withdrawal Request!</b>\n👤 <b>User:</b> ${user.email || profile.full_name || user.id}\n💵 <b>Amount:</b> ${withdrawAmount} BDT\n🏦 <b>Method:</b> ${paymentMethod} (${cleanedAccountNumber})`;
      sendTelegramMessage(message);

      showToast('success', 'উইথড্র রিকোয়েস্ট সফলভাবে জমা হয়েছে!');
      setSuccess(true);
    } catch (e: any) {
      const errMsg = e?.message || 'Error processing withdrawal';
      setError(errMsg);
      showToast('error', errMsg);
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen bg-transparent dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-900 dark:text-white text-center transition-colors">
        <div className="w-20 h-20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 rounded-full flex items-center justify-center mb-6 shadow-xl">
          <CheckCircle2 className="w-10 h-10" />
        </div>
        <h2 className="text-2xl font-black mb-2">উইথড্র রিকোয়েস্ট সফল হয়েছে!</h2>
        <p className="text-slate-600 dark:text-slate-400 text-sm max-w-sm mb-8">
          আপনার টাকা তোলার রিকোয়েস্টটি এডমিন প্যানেলে জমা দেওয়া হয়েছে। সাধারণত ১-২ ঘণ্টার মধ্যে রিভিউ সম্পন্ন করে পেমেন্ট পাঠিয়ে দেওয়া হবে।
        </p>
        <Link to="/" className="w-full max-w-xs flex justify-center py-4 rounded-2xl text-xs font-black text-white bg-indigo-600 hover:bg-indigo-700 transition shadow-lg">
          ড্যাশবোর্ডে ফিরে যান (Back to Dashboard)
        </Link>
      </div>
    );
  }

  const refReq = withdrawSettings.referral_requirement;
  const isRefReqEnabled = Boolean(refReq?.enabled && refReq.required_count > 0);
  const meetsRefReq = !isRefReqEnabled || referralStats.activeCount >= (refReq?.required_count || 0);

  return (
    <div className="min-h-screen bg-transparent dark:bg-slate-950 font-sans text-slate-900 dark:text-slate-100 pb-20 transition-colors duration-200">
      {/* Floating Toast Alert */}
      {toast && (
        <div className="fixed top-4 right-4 left-4 sm:left-auto sm:max-w-md z-50 animate-in fade-in slide-in-from-top-3 duration-200">
          <div
            className={`flex items-start gap-3 p-4 rounded-2xl border shadow-2xl backdrop-blur-md ${
              toast.type === 'error'
                ? 'bg-rose-600/95 border-rose-400/40 text-white'
                : 'bg-emerald-600/95 border-emerald-400/40 text-white'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <p className="text-xs font-bold leading-relaxed flex-1">{toast.message}</p>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-1 rounded-lg hover:bg-white/15 transition shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-10 backdrop-blur-md bg-white/85 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/" className="p-3 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm transition"><ArrowLeft className="w-5 h-5 text-slate-700 dark:text-slate-300" /></Link>
            <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">Withdraw Funds (টাকা তুলুন)</h1>
          </div>
          <Link to="/history?filter=withdraw" className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20 hover:bg-orange-500/20 dark:hover:bg-slate-800">
            হিস্টরি (History)
          </Link>
        </div>
      </header>

      <div className="px-4 sm:px-6 lg:px-8 py-6 max-w-6xl mx-auto">
        {settingsLoading ? (
          <div className="max-w-lg mx-auto bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-850 p-10 rounded-[2rem] shadow-lg dark:shadow-xl flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-600 dark:text-indigo-400" />
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">উইথড্র সেটিংস লোড হচ্ছে...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Info Column on Desktop */}
            <div className="lg:col-span-5 space-y-5">
              <div className="bg-gradient-to-br from-indigo-600 to-indigo-800 text-white rounded-3xl p-6 sm:p-7 shadow-xl relative overflow-hidden border border-indigo-500/20">
                <div className="absolute -right-4 -top-4 w-28 h-28 bg-white/10 rounded-full"></div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <p className="text-xs font-bold opacity-80 uppercase tracking-wider">চলতি ব্যালেন্স (Available Balance)</p>
                  {profile?.isVerified && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/30 text-[10px] font-black text-emerald-100">
                      <ShieldCheck className="w-3 h-3" /> Verified
                    </span>
                  )}
                </div>
                <p className="text-3xl sm:text-4xl font-black flex items-center gap-1">
                  <span className="text-xl font-normal text-indigo-100">৳</span> {profile?.balance?.toFixed(2) || '0.00'}
                </p>
              </div>

              {/* Active vs Pending Referrals Status Card */}
              <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-850 p-5 rounded-2xl space-y-3 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                    রেফারেল স্ট্যাটাস (Referral Status)
                  </p>
                  {isRefReqEnabled && (
                    <span
                      className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border ${
                        meetsRefReq
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                      }`}
                    >
                      {meetsRefReq ? 'শর্ত পূরণ হয়েছে' : `প্রয়োজন: ${refReq?.required_count} Active`}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3">
                    <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      সফল (Active)
                    </p>
                    <p className="text-lg font-black text-emerald-700 dark:text-emerald-300 mt-0.5">
                      {referralStats.activeCount} টি
                      {isRefReqEnabled && (
                        <span className="text-xs font-bold opacity-75"> / {refReq?.required_count}</span>
                      )}
                    </p>
                  </div>
                  <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
                    <p className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> অপেক্ষমান (Pending)
                    </p>
                    <p className="text-lg font-black text-amber-700 dark:text-amber-300 mt-0.5">
                      {referralStats.pendingCount} টি
                    </p>
                  </div>
                </div>

                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 leading-relaxed">
                  শুধুমাত্র <span className="text-emerald-600 dark:text-emerald-400">Active (Completed)</span> রেফার উইথড্র শর্তে গণনা হয়। Pending রেফাররা অন্তত ১টি কাজ সম্পন্ন করলেই Active হবে।
                </p>
              </div>

              {!anyMethodEnabled && (
                <div className="p-5 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-center space-y-1.5">
                  <p className="text-rose-600 dark:text-rose-400 font-black text-sm flex items-center justify-center gap-2">
                    <AlertTriangle className="w-4 h-4" /> উইথড্র সাময়িকভাবে বন্ধ রয়েছে
                  </p>
                  <p className="text-rose-700/80 dark:text-rose-300/80 text-xs font-bold leading-relaxed">
                    বর্তমানে বিকাশ এবং নগদ উভয় উইথড্র সার্ভিস সাময়িকভাবে বন্ধ আছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।
                  </p>
                </div>
              )}

              <div className="bg-amber-500/10 border border-amber-400/40 dark:border-amber-500/20 p-5 rounded-2xl text-center space-y-2">
                <p className="text-amber-700 dark:text-amber-400 font-black text-sm flex items-center justify-center gap-2">⚡ সুপার ফাস্ট পেমেন্ট</p>
                <p className="text-amber-700/80 dark:text-amber-300/80 text-xs font-bold leading-relaxed">⚠️ সঠিক নাম্বার দিন, ভুল নাম্বারে টাকা গেলে কর্তৃপক্ষ দায়ী নয়।</p>
              </div>

              <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-850 p-5 rounded-2xl space-y-3 shadow-sm">
                <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">পেমেন্ট নিয়মাবলি ({paymentMethod})</p>
                <div className="flex items-center justify-between text-xs border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <span className="text-slate-600 dark:text-slate-400 font-bold">সর্বনিম্ন / সর্বোচ্চ লিমিট</span>
                  <span className="text-indigo-600 dark:text-indigo-300 font-black">৳{activeConfig.min_amount} - ৳{activeConfig.max_amount}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-400 font-bold">মেথড স্ট্যাটাস</span>
                  <span className={`font-black ${activeConfig.enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {activeConfig.enabled ? 'সক্রিয় (Active)' : 'বন্ধ (Disabled)'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Withdraw Form Column on Desktop */}
            <div className="lg:col-span-7">
              <form onSubmit={handleWithdraw} className="space-y-6 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-850 p-6 sm:p-8 rounded-[2rem] shadow-lg dark:shadow-xl">
                {error && (
                  <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold rounded-2xl flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Payment Method Selection */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Payment Method (পেমেন্ট মেথড)</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={!withdrawSettings.bKash.enabled}
                      onClick={() => handleSelectMethod('bKash')}
                      className={`py-3.5 px-3 rounded-xl border font-black text-xs transition-all shadow-sm dark:shadow-md flex flex-col items-center justify-center gap-1 ${
                        !withdrawSettings.bKash.enabled
                          ? 'bg-slate-100 dark:bg-slate-950/60 border-rose-300 dark:border-rose-500/20 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-60'
                          : paymentMethod === 'bKash'
                          ? 'bg-pink-500/10 border-pink-500 text-pink-600 dark:text-pink-400'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-850 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <span>bKash (বিকাশ)</span>
                      {!withdrawSettings.bKash.enabled && (
                        <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> সাময়িক বন্ধ
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!withdrawSettings.Nagad.enabled}
                      onClick={() => handleSelectMethod('Nagad')}
                      className={`py-3.5 px-3 rounded-xl border font-black text-xs transition-all shadow-sm dark:shadow-md flex flex-col items-center justify-center gap-1 ${
                        !withdrawSettings.Nagad.enabled
                          ? 'bg-slate-100 dark:bg-slate-950/60 border-rose-300 dark:border-rose-500/20 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-60'
                          : paymentMethod === 'Nagad'
                          ? 'bg-orange-500/10 border-orange-500 text-orange-600 dark:text-orange-400'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-850 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <span>Nagad (নগদ)</span>
                      {!withdrawSettings.Nagad.enabled && (
                        <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> সাময়িক বন্ধ
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Show helpful notice if one of the methods is turned off */}
                  {anyMethodEnabled && (!withdrawSettings.bKash.enabled || !withdrawSettings.Nagad.enabled) && (
                    <div className="mt-2.5 p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-[11px] font-bold text-rose-700 dark:text-rose-300 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <span>
                        {!withdrawSettings.Nagad.enabled
                          ? withdrawSettings.Nagad.closed_notice?.trim() ||
                            'নগদ (Nagad) উইথড্র সাময়িকভাবে বন্ধ আছে। আপনি বিকাশ (bKash)-এ উইথড্র দিতে পারবেন।'
                          : withdrawSettings.bKash.closed_notice?.trim() ||
                            'বিকাশ (bKash) উইথড্র সাময়িকভাবে বন্ধ আছে। আপনি নগদ (Nagad)-এ উইথড্র দিতে পারবেন।'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Amount Selection */}
                <div>
                  <div className="flex flex-wrap justify-between items-center gap-2 mb-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Select Amount (টাকার পরিমাণ নির্বাচন করুন)
                    </label>
                    <span className="text-[10px] font-black text-rose-600 dark:text-rose-400 bg-rose-500/10 px-2.5 py-1 rounded-full border border-rose-500/25">
                      {paymentMethod} লিমিট: ৳{activeConfig.min_amount} - ৳{activeConfig.max_amount}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2.5">
                    {activeConfig.available_amounts.map((amt) => {
                      const amtStr = String(amt);
                      const isAllowed = isAmountAllowedForMethod(amt, activeConfig);
                      const isDisabledByMinus = activeConfig.disabled_amounts.includes(amt);
                      const isSelected = amount === amtStr && isAllowed;

                      return (
                        <button
                          type="button"
                          key={amt}
                          disabled={!isAllowed}
                          onClick={() => isAllowed && setAmount(amtStr)}
                          title={
                            !isAllowed
                              ? isDisabledByMinus
                                ? 'এডমিন এই অপশনটি সাময়িকভাবে বন্ধ রেখেছেন'
                                : `লিমিটের বাইরে (৳${activeConfig.min_amount} - ৳${activeConfig.max_amount})`
                              : `৳${amt} উইথড্র করুন`
                          }
                          className={`py-2.5 px-1 rounded-xl border font-bold text-xs transition-all shadow-sm flex flex-col items-center justify-center ${
                            !isAllowed
                              ? 'bg-slate-100 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800/60 text-slate-400 dark:text-slate-600 cursor-not-allowed opacity-60'
                              : isSelected
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-850 text-slate-700 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <span className={!isAllowed && isDisabledByMinus ? 'line-through' : ''}>
                            ৳ {amt}
                          </span>
                          {!isAllowed && isDisabledByMinus && (
                            <span className="text-[9px] font-extrabold text-rose-600 dark:text-rose-400 leading-none mt-0.5">
                              বন্ধ
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {activeConfig.enabled && allowedAmountsForMethod.length === 0 && (
                    <div className="mt-3 p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-center text-xs font-bold text-rose-700 dark:text-rose-300">
                      {paymentMethod}-এ এই মুহূর্তে কোনো উইথড্র পরিমাণ সক্রিয় নেই।
                    </div>
                  )}

                  <div className="mt-4 bg-indigo-500/10 border border-indigo-500/20 rounded-xl p-3 text-center">
                    <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                      ফি বাদে আপনি পাবেন: ৳{amount && Number(amount) > 0 ? receivableAmount : 0}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Account Number ({paymentMethod})</label>
                  <input
                    type="text"
                    required
                    disabled={!anyMethodEnabled || !activeConfig.enabled}
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="যেমন: 017XXXXXXXX"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-2xl px-5 py-4 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 outline-none shadow-inner disabled:opacity-50"
                  />
                </div>

                <button
                  type="submit"
                  disabled={
                    loading ||
                    !accountNumber.trim() ||
                    !anyMethodEnabled ||
                    !activeConfig.enabled ||
                    !amount ||
                    allowedAmountsForMethod.length === 0
                  }
                  className="w-full flex justify-center items-center py-4 px-4 rounded-2xl shadow-xl text-xs font-black text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition active:scale-[0.98]"
                >
                  {loading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : !anyMethodEnabled || !activeConfig.enabled ? (
                    'উইথড্র সাময়িক বন্ধ'
                  ) : (
                    `উইথড্র করুন ৳${amount || 0}`
                  )}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      <VerificationFeeModal
        open={showVerifyModal}
        onClose={() => setShowVerifyModal(false)}
        config={verificationConfig}
        user={user}
        profile={profile}
        latestRequest={latestVerifyRequest}
        onSubmitted={async () => {
          if (user?.id) {
            await fetchLatestVerificationRequest(user.id);
          }
        }}
        onRefreshStatus={async () => {
          await refreshProfile();
          if (user?.id) {
            await fetchLatestVerificationRequest(user.id);
            const { data: freshProf } = await supabase
              .from('profiles')
              .select('is_verified')
              .eq('id', user.id)
              .single();
            if (freshProf?.is_verified) {
              setShowVerifyModal(false);
            }
          }
        }}
      />

      {/* Referral Requirement Modal */}
      {showReferralModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 dark:bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-cyan-300 dark:border-cyan-500/30 rounded-3xl p-6 shadow-2xl space-y-5 relative animate-in fade-in zoom-in-95 duration-200">
            <button
              type="button"
              onClick={() => setShowReferralModal(false)}
              className="absolute top-4 right-4 p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 pr-8">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-600 dark:text-cyan-400 shrink-0">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  উইথড্র করতে Active রেফার প্রয়োজন!
                </h3>
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                  প্রয়োজনীয় সংখ্যক সফল (Active) রেফার পূরণ হলেই উইথড্র চালু হবে
                </p>
              </div>
            </div>

            {(() => {
              const required = withdrawSettings.referral_requirement?.required_count || 1;
              const activeCurrent = referralStats.activeCount;
              const pendingCurrent = referralStats.pendingCount;
              const remaining = Math.max(0, required - activeCurrent);
              const pct = Math.min(100, Math.round((activeCurrent / required) * 100));

              return (
                <div className="space-y-4">
                  <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400 font-bold">
                        প্রয়োজনীয় সফল (Active) রেফার
                      </span>
                      <span className="text-cyan-700 dark:text-cyan-300 font-black">{required} টি</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400 font-bold">
                        আপনার সফল (Active) রেফার
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-black">{activeCurrent} টি</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400 font-bold">
                        অপেক্ষমান (Pending) রেফার
                      </span>
                      <span className="text-amber-600 dark:text-amber-400 font-black">{pendingCurrent} টি</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-500 to-indigo-500 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-xs font-bold text-amber-700 dark:text-amber-300 text-center">
                      উইথড্র দিতে আরও {remaining} টি সফল (Active) রেফার প্রয়োজন!
                    </p>
                  </div>

                  {pendingCurrent > 0 && (
                    <div className="bg-amber-500/10 border border-amber-400/40 dark:border-amber-500/25 rounded-xl p-3 text-xs font-bold text-amber-800 dark:text-amber-200 leading-relaxed">
                      আপনার <span className="text-amber-700 dark:text-amber-300 font-black">{pendingCurrent} টি</span> পেন্ডিং রেফার রয়েছে (পেন্ডিং রেফার Active হিসেবে গণনা হয় না)। তারা যেকোনো ১টি কাজ সম্পন্ন করলেই সফল (Active) রেফার হিসেবে গণনা হবে।
                    </div>
                  )}

                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowReferralModal(false)}
                      className="flex-1 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition"
                    >
                      বন্ধ করুন
                    </button>
                    <Link
                      to="/refer"
                      className="flex-1 py-3 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs flex items-center justify-center gap-1.5 transition shadow-lg shadow-cyan-600/20"
                    >
                      রেফার করুন <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
