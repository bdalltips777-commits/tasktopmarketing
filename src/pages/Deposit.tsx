import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Wallet,
  Copy,
  Check,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Lock,
  History,
  Send,
  Phone,
  Hash,
  Coins,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { sendTelegramMessage, escapeTelegramHtml, formatBdTime } from '../lib/telegram';
import {
  DepositMethodName,
  DepositSettingsConfig,
  DEFAULT_DEPOSIT_SETTINGS,
  loadDepositSettings,
} from '../lib/depositConfig';

export default function Deposit() {
  const { user, profile } = useAuth();
  const [settings, setSettings] = useState<DepositSettingsConfig>(DEFAULT_DEPOSIT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<DepositMethodName>('bKash');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [amount, setAmount] = useState('');

  const [copiedNumber, setCopiedNumber] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [history, setHistory] = useState<any[]>([]);

  const loadData = async (showLoader = true) => {
    if (showLoader) setLoading(true);
    try {
      const cfg = await loadDepositSettings();
      setSettings(cfg);

      if (!cfg.bKash.enabled && cfg.Nagad.enabled) {
        setPaymentMethod('Nagad');
      }

      const activeUserId = profile?.id || user?.id;
      if (activeUserId) {
        const { data: rows, error: histErr } = await supabase
          .from('deposits')
          .select('*')
          .eq('user_id', activeUserId)
          .order('created_at', { ascending: false })
          .limit(20);

        if (!histErr && rows) {
          setHistory(rows);
        }
      }
    } catch (e) {
      console.error('Error loading deposit data:', e);
    } finally {
      if (showLoader) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true);
  }, [profile?.id, user?.id]);

  const activeCfg = settings[paymentMethod];
  const anyEnabled = settings.bKash.enabled || settings.Nagad.enabled;

  const handleCopyNumber = () => {
    if (!activeCfg.number) return;
    navigator.clipboard.writeText(activeCfg.number);
    setCopiedNumber(true);
    setTimeout(() => setCopiedNumber(false), 1800);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeUserId = profile?.id || user?.id;
    if (!activeUserId || submitting) return;
    setError('');
    setSuccessMsg('');

    if (!activeCfg.enabled) {
      setError(`${paymentMethod} ডিপোজিট বর্তমানে বন্ধ রয়েছে।`);
      return;
    }

    if (!activeCfg.number) {
      setError(`অ্যাডমিন এখনও ${paymentMethod} নাম্বার সেট করেননি।`);
      return;
    }

    const cleanSender = senderNumber.trim();
    const cleanTrx = transactionId.trim().toUpperCase();
    const numAmount = Number(amount);

    if (cleanSender.length < 10) {
      setError('সঠিক সেন্টার নাম্বার লিখুন।');
      return;
    }
    if (cleanTrx.length < 5) {
      setError('সঠিক ট্রানজ্যাকশন আইডি (TrxID) লিখুন।');
      return;
    }
    if (!numAmount || isNaN(numAmount) || numAmount < activeCfg.min_amount || numAmount > activeCfg.max_amount) {
      setError(
        `অ্যামাউন্ট অবশ্যই ৳${activeCfg.min_amount} থেকে ৳${activeCfg.max_amount} এর মধ্যে হতে হবে।`
      );
      return;
    }

    setSubmitting(true);
    try {
      const { error: insertErr } = await supabase.from('deposits').insert({
        user_id: activeUserId,
        payment_method: paymentMethod,
        amount: numAmount,
        sender_number: cleanSender,
        transaction_id: cleanTrx,
        status: 'Pending',
      });

      if (insertErr) {
        if (
          insertErr.message?.includes('relation "public.deposits" does not exist') ||
          insertErr.code === '42P01'
        ) {
          throw new Error('এই মুহূর্তে ডিপোজিট সার্ভিসটি সাময়িকভাবে অনুপলব্ধ।');
        }
        throw new Error(insertErr.message);
      }

      const userName = profile?.fullName || user.email?.split('@')[0] || 'User';
      const userEmail = profile?.email || user.email || '';

      void sendTelegramMessage(
        `💳 <b>New Deposit Request</b>\n\n` +
          `👤 <b>User:</b> ${escapeTelegramHtml(userName)}\n` +
          `📧 <b>Email:</b> ${escapeTelegramHtml(userEmail)}\n` +
          `📱 <b>Method:</b> ${escapeTelegramHtml(paymentMethod)}\n` +
          `💰 <b>Amount:</b> ৳${numAmount.toFixed(2)}\n` +
          `📞 <b>Sender:</b> <code>${escapeTelegramHtml(cleanSender)}</code>\n` +
          `🧾 <b>TrxID:</b> <code>${escapeTelegramHtml(cleanTrx)}</code>\n` +
          `🕒 <b>Time:</b> ${escapeTelegramHtml(formatBdTime())}`,
        'deposit_request'
      );

      setSenderNumber('');
      setTransactionId('');
      setAmount('');
      setSuccessMsg(
        'আপনার ডিপোজিট রিকোয়েস্ট সফলভাবে জমা হয়েছে! অ্যাডমিন অ্যাপ্রুভ করলেই টাকা আপনার অ্যাকাউন্টে যোগ হয়ে যাবে।'
      );
      await loadData(false);
    } catch (err: any) {
      setError(err?.message || 'ডিপোজিট সাবমিট করতে সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-transparent dark:bg-slate-950 font-sans pb-24 relative text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <div className="absolute top-0 left-0 w-full h-72 bg-gradient-to-b from-cyan-100/70 via-slate-50 to-transparent dark:from-cyan-950/35 dark:via-slate-950 dark:to-transparent -z-10" />

      <header className="sticky top-0 z-10 backdrop-blur-md bg-white/85 dark:bg-slate-950/85 border-b border-slate-200 dark:border-slate-900">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Link
              to="/"
              className="p-3 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm transition"
            >
              <ArrowLeft className="w-5 h-5 text-slate-700 dark:text-slate-300" />
            </Link>
            <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Wallet className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
              Deposit (ডিপোজিট)
            </h1>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3.5 py-2 rounded-2xl text-right shadow-sm">
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase">ব্যালেন্স</p>
            <p className="text-sm font-black text-emerald-600 dark:text-emerald-400">
              ৳{Number(profile?.balance || 0).toFixed(2)}
            </p>
          </div>
        </div>
      </header>

      <main className="px-4 sm:px-6 py-6 max-w-5xl mx-auto">
        {loading ? (
          <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 flex flex-col items-center justify-center gap-3 shadow-sm">
            <Loader2 className="w-8 h-8 animate-spin text-cyan-600 dark:text-cyan-400" />
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">লোড হচ্ছে...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Method Selector, Number, Instructions & Form */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="lg:col-span-7 bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 space-y-5 shadow-lg dark:shadow-2xl"
            >
              {/* Method Switcher */}
              <div className="grid grid-cols-2 gap-3">
                {(['bKash', 'Nagad'] as DepositMethodName[]).map((method) => {
                  const cfg = settings[method];
                  const isBkash = method === 'bKash';
                  const isSelected = paymentMethod === method;

                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(method);
                        setError('');
                        setSuccessMsg('');
                      }}
                      className={`p-3.5 rounded-2xl border text-left transition ${
                        isSelected
                          ? isBkash
                            ? 'bg-pink-500/15 border-pink-500/60 shadow-lg shadow-pink-500/10'
                            : 'bg-orange-500/15 border-orange-500/60 shadow-lg shadow-orange-500/10'
                          : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-sm font-black ${
                            isBkash ? 'text-pink-600 dark:text-pink-400' : 'text-orange-600 dark:text-orange-400'
                          }`}
                        >
                          {method} ({isBkash ? 'বিকাশ' : 'নগদ'})
                        </span>
                        {!cfg.enabled && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-600 dark:text-rose-400">
                            বন্ধ
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-1">
                        লিমিট: ৳{cfg.min_amount} - ৳{cfg.max_amount}
                      </p>
                    </button>
                  );
                })}
              </div>

              {!anyEnabled || !activeCfg.enabled ? (
                <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>{paymentMethod} ডিপোজিট বর্তমানে বন্ধ রয়েছে।</span>
                </div>
              ) : (
                <>
                  {/* Payment Number & Instruction Card */}
                  <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                        টাকা পাঠানোর {paymentMethod === 'bKash' ? 'বিকাশ' : 'নগদ'} নাম্বার
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-400/40 dark:border-cyan-500/30 text-[10px] font-black text-cyan-700 dark:text-cyan-300">
                        {activeCfg.account_type}
                      </span>
                    </div>

                    {activeCfg.number ? (
                      <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
                        <span className="text-base sm:text-lg font-mono font-black text-slate-900 dark:text-white tracking-wider">
                          {activeCfg.number}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyNumber}
                          className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-black flex items-center gap-1.5 transition shrink-0"
                        >
                          {copiedNumber ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> কপি হয়েছে
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" /> কপি করুন
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/40 dark:border-amber-500/30 text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>এখনও {paymentMethod} নাম্বার সেট করা হয়নি।</span>
                      </div>
                    )}

                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl p-3">
                      {activeCfg.instruction}
                    </p>
                  </div>

                  {/* Deposit Form */}
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                        সেন্টার নাম্বার (যে নাম্বার থেকে টাকা পাঠিয়েছেন)
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={senderNumber}
                          onChange={(e) => setSenderNumber(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 rounded-2xl pl-10 pr-4 py-3 text-sm font-mono font-bold text-slate-900 dark:text-white outline-none transition"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                        ট্রানজ্যাকশন আইডি (Transaction ID / TrxID)
                      </label>
                      <div className="relative">
                        <Hash className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={transactionId}
                          onChange={(e) => setTransactionId(e.target.value)}
                          placeholder="যেমন: 8N7A6B5C4D"
                          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 rounded-2xl pl-10 pr-4 py-3 text-sm font-mono font-bold text-amber-700 dark:text-amber-300 uppercase outline-none transition"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                        অ্যামাউন্ট (৳{activeCfg.min_amount} - ৳{activeCfg.max_amount})
                      </label>
                      <div className="relative">
                        <Coins className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="number"
                          inputMode="decimal"
                          required
                          min={activeCfg.min_amount}
                          max={activeCfg.max_amount}
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          placeholder="কত টাকা পাঠিয়েছেন লিখুন"
                          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 rounded-2xl pl-10 pr-4 py-3 text-sm font-black text-emerald-600 dark:text-emerald-400 outline-none transition"
                        />
                      </div>
                    </div>

                    {error && (
                      <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-bold text-rose-700 dark:text-rose-300">
                        {error}
                      </div>
                    )}

                    {successMsg && (
                      <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{successMsg}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || !activeCfg.number}
                      className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-black text-sm shadow-xl shadow-cyan-600/20 flex items-center justify-center gap-2 transition active:scale-[0.98]"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          সাবমিট হচ্ছে...
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          ডিপোজিট সাবমিট করুন
                        </>
                      )}
                    </button>
                  </form>
                </>
              )}
            </motion.div>

            {/* Right Column: Deposit History */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-lg dark:shadow-xl">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <History className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                আপনার ডিপোজিট হিস্টরি
              </h3>

              {history.length === 0 ? (
                <p className="text-xs text-slate-500 font-bold text-center py-10">
                  এখনও কোনো ডিপোজিট রিকোয়েস্ট নেই।
                </p>
              ) : (
                <div className="space-y-3 max-h-[30rem] overflow-y-auto pr-1">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-slate-900 dark:text-white">
                            ৳{Number(item.amount || 0).toFixed(2)}
                          </span>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                            {item.payment_method}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          TrxID: {item.transaction_id}
                        </p>
                        <p className="text-[10px] font-bold text-slate-500">
                          {item.sender_number}
                        </p>
                      </div>

                      <span
                        className={`text-[11px] font-black px-2.5 py-1 rounded-xl border shrink-0 ${
                          item.status === 'Approved'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                            : item.status === 'Rejected'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
