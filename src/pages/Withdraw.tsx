import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, Loader2, CheckCircle2, AlertTriangle, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { sendTelegramMessage } from '../lib/telegram';
import {
  WithdrawSettingsConfig,
  WithdrawMethodName,
  DEFAULT_WITHDRAW_SETTINGS,
  DEFAULT_FEE_MAP,
  loadWithdrawSettings,
  isAmountAllowedForMethod,
  getAllowedAmountsForMethod,
  getFeeForAmount,
} from '../lib/withdrawConfig';

export function getWithdrawalFee(amount: number): number {
  return DEFAULT_FEE_MAP[amount] || 0;
}

export default function Withdraw() {
  const { user, profile, refreshProfile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const [withdrawSettings, setWithdrawSettings] = useState<WithdrawSettingsConfig>(DEFAULT_WITHDRAW_SETTINGS);
  const [paymentMethod, setPaymentMethod] = useState<WithdrawMethodName>('bKash');
  const [amount, setAmount] = useState('50');
  const [accountNumber, setAccountNumber] = useState('');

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

  useEffect(() => {
    const initSettings = async () => {
      setSettingsLoading(true);
      try {
        const cfg = await loadWithdrawSettings();
        setWithdrawSettings(cfg);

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
  }, []);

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
      // Re-fetch latest withdraw rules so live admin toggles take effect immediately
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

      if (profile.balance < withdrawAmount) {
        throw new Error('আপনার পর্যাপ্ত ব্যালেন্স নেই!');
      }

      // Try using the RPC first for safety, fallback to direct update if it fails
      const { data, error: rpcError } = await supabase.rpc('create_withdrawal', {
        target_user_id: profile.id,
        withdraw_amount: withdrawAmount,
        method: paymentMethod,
        account: accountNumber,
      });

      if (rpcError || data === false) {
        if (rpcError?.message && rpcError.message.includes('WITHDRAW_BLOCKED:')) {
          throw new Error(rpcError.message.replace('WITHDRAW_BLOCKED:', '').trim());
        }

        // Fallback to direct client-side update if RPC is missing/broken
        const { data: userProfile, error: profileError } = await supabase
          .from('profiles')
          .select('wallet_balance')
          .eq('id', profile.id)
          .single();

        if (profileError) throw new Error('Could not verify balance.');

        const currentBalance = Number(userProfile.wallet_balance || 0);
        if (currentBalance < withdrawAmount) {
          throw new Error('আপনার পর্যাপ্ত ব্যালেন্স নেই!');
        }

        // Deduct balance
        const newBalance = currentBalance - withdrawAmount;
        const { error: updateProfileError } = await supabase
          .from('profiles')
          .update({ wallet_balance: newBalance })
          .eq('id', profile.id);

        if (updateProfileError) throw new Error('Failed to deduct balance.');

        // Create withdrawal record
        const { error: insertError } = await supabase
          .from('withdrawals')
          .insert({
            user_id: profile.id,
            amount: withdrawAmount,
            payment_method: paymentMethod,
            account_number: accountNumber,
            status: 'Pending',
          });

        if (insertError) {
          throw new Error(insertError.message);
        }
      }

      const message = `💰 <b>New Withdrawal Request!</b>\n👤 <b>User:</b> ${user.email}\n💵 <b>Amount:</b> ${withdrawAmount} BDT\n🏦 <b>Method:</b> ${paymentMethod} (${accountNumber})`;
      sendTelegramMessage(message);

      setSuccess(true);
      await refreshProfile();
    } catch (e: any) {
      setError(e.message || 'Error processing withdrawal');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-white text-center">
        <div className="w-20 h-20 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full flex items-center justify-center mb-6 shadow-xl">
          <CheckCircle2 className="w-10 h-10" />
        </div>
        <h2 className="text-2xl font-black mb-2">উইথড্র রিকোয়েস্ট সফল হয়েছে!</h2>
        <p className="text-slate-400 text-sm max-w-sm mb-8">
          আপনার টাকা তোলার রিকোয়েস্টটি এডমিন প্যানেলে জমা দেওয়া হয়েছে। সাধারণত ১-২ ঘণ্টার মধ্যে রিভিউ সম্পন্ন করে পেমেন্ট পাঠিয়ে দেওয়া হবে।
        </p>
        <Link to="/" className="w-full max-w-xs flex justify-center py-4 rounded-2xl text-xs font-black text-white bg-indigo-600 hover:bg-indigo-700 transition shadow-lg">
          ড্যাশবোর্ডে ফিরে যান (Back to Dashboard)
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 font-sans text-slate-100 pb-20">
      <header className="sticky top-0 z-10 backdrop-blur-md bg-slate-950/70 border-b border-slate-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/" className="p-3 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-2xl shadow-sm transition"><ArrowLeft className="w-5 h-5 text-slate-300" /></Link>
            <h1 className="text-lg sm:text-xl font-black text-white">Withdraw Funds (টাকা তুলুন)</h1>
          </div>
          <Link to="/history?filter=withdraw" className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition bg-orange-500/10 text-orange-400 border-orange-500/20 hover:bg-slate-800">
            হিস্টরি (History)
          </Link>
        </div>
      </header>

      <div className="px-4 sm:px-6 lg:px-8 py-6 max-w-6xl mx-auto">
        {settingsLoading ? (
          <div className="max-w-lg mx-auto bg-slate-900/60 border border-slate-850 p-10 rounded-[2rem] shadow-xl flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
            <p className="text-xs font-bold text-slate-400">উইথড্র সেটিংস লোড হচ্ছে...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Info Column on Desktop */}
            <div className="lg:col-span-5 space-y-5">
              <div className="bg-gradient-to-br from-indigo-600 to-indigo-800 text-white rounded-3xl p-6 sm:p-7 shadow-xl relative overflow-hidden border border-indigo-500/20">
                <div className="absolute -right-4 -top-4 w-28 h-28 bg-white/10 rounded-full"></div>
                <p className="text-xs font-bold mb-1.5 opacity-80 uppercase tracking-wider">চলতি ব্যালেন্স (Available Balance)</p>
                <p className="text-3xl sm:text-4xl font-black flex items-center gap-1">
                  <span className="text-xl font-normal text-slate-200">৳</span> {profile?.balance?.toFixed(2) || '0.00'}
                </p>
              </div>

              {!anyMethodEnabled && (
                <div className="p-5 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-center space-y-1.5">
                  <p className="text-rose-400 font-black text-sm flex items-center justify-center gap-2">
                    <AlertTriangle className="w-4 h-4" /> উইথড্র সাময়িকভাবে বন্ধ রয়েছে
                  </p>
                  <p className="text-rose-300/80 text-xs font-bold leading-relaxed">
                    বর্তমানে বিকাশ এবং নগদ উভয় উইথড্র সার্ভিস সাময়িকভাবে বন্ধ আছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।
                  </p>
                </div>
              )}

              <div className="bg-amber-500/10 border border-amber-500/20 p-5 rounded-2xl text-center space-y-2">
                <p className="text-amber-400 font-black text-sm flex items-center justify-center gap-2">⚡ সুপার ফাস্ট পেমেন্ট</p>
                <p className="text-amber-300/80 text-xs font-bold leading-relaxed">⚠️ সঠিক নাম্বার দিন, ভুল নাম্বারে টাকা গেলে কর্তৃপক্ষ দায়ী নয়।</p>
              </div>

              <div className="bg-slate-900/60 border border-slate-850 p-5 rounded-2xl space-y-3">
                <p className="text-xs font-black uppercase tracking-wider text-slate-400">পেমেন্ট নিয়মাবলি ({paymentMethod})</p>
                <div className="flex items-center justify-between text-xs border-b border-slate-800 pb-2.5">
                  <span className="text-slate-400 font-bold">সর্বনিম্ন / সর্বোচ্চ লিমিট</span>
                  <span className="text-indigo-300 font-black">৳{activeConfig.min_amount} - ৳{activeConfig.max_amount}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-bold">মেথড স্ট্যাটাস</span>
                  <span className={`font-black ${activeConfig.enabled ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {activeConfig.enabled ? 'সক্রিয় (Active)' : 'বন্ধ (Disabled)'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Withdraw Form Column on Desktop */}
            <div className="lg:col-span-7">
              <form onSubmit={handleWithdraw} className="space-y-6 bg-slate-900/60 border border-slate-850 p-6 sm:p-8 rounded-[2rem] shadow-xl">
                {error && (
                  <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-bold rounded-2xl">
                    {error}
                  </div>
                )}

                {/* Payment Method Selection */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Payment Method (পেমেন্ট মেথড)</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={!withdrawSettings.bKash.enabled}
                      onClick={() => handleSelectMethod('bKash')}
                      className={`py-3.5 px-3 rounded-xl border font-black text-xs transition-all shadow-md flex flex-col items-center justify-center gap-1 ${
                        !withdrawSettings.bKash.enabled
                          ? 'bg-slate-950/60 border-rose-500/20 text-slate-500 cursor-not-allowed opacity-60'
                          : paymentMethod === 'bKash'
                          ? 'bg-pink-500/10 border-pink-500 text-pink-400'
                          : 'bg-slate-950 border-slate-850 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <span>bKash (বিকাশ)</span>
                      {!withdrawSettings.bKash.enabled && (
                        <span className="text-[10px] font-bold text-rose-400 flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> সাময়িক বন্ধ
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!withdrawSettings.Nagad.enabled}
                      onClick={() => handleSelectMethod('Nagad')}
                      className={`py-3.5 px-3 rounded-xl border font-black text-xs transition-all shadow-md flex flex-col items-center justify-center gap-1 ${
                        !withdrawSettings.Nagad.enabled
                          ? 'bg-slate-950/60 border-rose-500/20 text-slate-500 cursor-not-allowed opacity-60'
                          : paymentMethod === 'Nagad'
                          ? 'bg-orange-500/10 border-orange-500 text-orange-400'
                          : 'bg-slate-950 border-slate-850 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <span>Nagad (নগদ)</span>
                      {!withdrawSettings.Nagad.enabled && (
                        <span className="text-[10px] font-bold text-rose-400 flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> সাময়িক বন্ধ
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Show helpful notice if one of the methods is turned off */}
                  {anyMethodEnabled && (!withdrawSettings.bKash.enabled || !withdrawSettings.Nagad.enabled) && (
                    <div className="mt-2.5 p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-[11px] font-bold text-rose-300 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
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
                    <label className="block text-xs font-bold text-slate-300">
                      Select Amount (টাকার পরিমাণ নির্বাচন করুন)
                    </label>
                    <span className="text-[10px] font-black text-rose-400 bg-rose-500/10 px-2.5 py-1 rounded-full border border-rose-500/25">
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
                              ? 'bg-slate-950/40 border-slate-800/60 text-slate-600 cursor-not-allowed opacity-50'
                              : isSelected
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'bg-slate-950 border-slate-850 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          <span className={!isAllowed && isDisabledByMinus ? 'line-through' : ''}>
                            ৳ {amt}
                          </span>
                          {!isAllowed && isDisabledByMinus && (
                            <span className="text-[9px] font-extrabold text-rose-400 leading-none mt-0.5">
                              বন্ধ
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {activeConfig.enabled && allowedAmountsForMethod.length === 0 && (
                    <div className="mt-3 p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-center text-xs font-bold text-rose-300">
                      {paymentMethod}-এ এই মুহূর্তে কোনো উইথড্র পরিমাণ সক্রিয় নেই।
                    </div>
                  )}

                  <div className="mt-4 bg-indigo-500/10 border border-indigo-500/20 rounded-xl p-3 text-center">
                    <span className="text-sm font-black text-emerald-400">
                      ফি বাদে আপনি পাবেন: ৳{amount && Number(amount) > 0 ? receivableAmount : 0}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-2">Account Number ({paymentMethod})</label>
                  <input
                    type="text"
                    required
                    disabled={!anyMethodEnabled || !activeConfig.enabled}
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="যেমন: 017XXXXXXXX"
                    className="w-full bg-slate-950 border border-slate-850 rounded-2xl px-5 py-4 text-sm text-slate-100 focus:border-indigo-500 outline-none shadow-inner disabled:opacity-50"
                  />
                </div>

                <button
                  type="submit"
                  disabled={
                    loading ||
                    !accountNumber ||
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
    </div>
  );
}

