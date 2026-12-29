import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  X,
  Copy,
  Check,
  Phone,
  Hash,
  Send,
  Loader2,
  CheckCircle2,
  Clock,
  RefreshCw,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { sendTelegramMessage, escapeTelegramHtml, formatBdTime } from '../lib/telegram';
import {
  VerificationFeeConfig,
  VerificationMethodName,
} from '../lib/verificationFeeConfig';

interface VerificationFeeModalProps {
  open: boolean;
  onClose: () => void;
  config: VerificationFeeConfig;
  user: any;
  profile: any;
  latestRequest: any | null;
  onSubmitted: () => Promise<void>;
  onRefreshStatus: () => Promise<void>;
}

export default function VerificationFeeModal({
  open,
  onClose,
  config,
  user,
  profile,
  latestRequest,
  onSubmitted,
  onRefreshStatus,
}: VerificationFeeModalProps) {
  const [method, setMethod] = useState<VerificationMethodName>('bKash');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!config.bKash.enabled && config.Nagad.enabled) {
      setMethod('Nagad');
    } else if (config.bKash.enabled) {
      setMethod('bKash');
    }
  }, [config.bKash.enabled, config.Nagad.enabled, open]);

  if (!open) return null;

  const activeCfg = config[method];
  const anyMethodEnabled = config.bKash.enabled || config.Nagad.enabled;
  const isPending = latestRequest?.status === 'Pending';
  const isRejected = latestRequest?.status === 'Rejected';

  const handleCopyNumber = () => {
    if (!activeCfg.number) return;
    navigator.clipboard.writeText(activeCfg.number);
    setCopiedNumber(true);
    setTimeout(() => setCopiedNumber(false), 1800);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshStatus();
    } finally {
      setRefreshing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeUserId = profile?.id || user?.id;
    if (!activeUserId || submitting) return;
    setError('');
    setSuccessMsg('');

    if (!activeCfg.enabled) {
      setError(`${method} পেমেন্ট বর্তমানে বন্ধ রয়েছে।`);
      return;
    }

    if (!activeCfg.number) {
      setError(`অ্যাডমিন এখনও ${method} নাম্বার সেট করেননি।`);
      return;
    }

    const cleanSender = senderNumber.trim();
    const cleanTrx = transactionId.trim().toUpperCase();
    const feeAmount = Number(config.amount || 0);

    if (cleanSender.length < 10) {
      setError('সঠিক সেন্টার নাম্বার লিখুন।');
      return;
    }
    if (cleanTrx.length < 5) {
      setError('সঠিক ট্রানজ্যাকশন আইডি (TrxID) লিখুন।');
      return;
    }
    if (feeAmount <= 0) {
      setError('ভেরিফিকেশন ফি এমাউন্ট সঠিক নয়।');
      return;
    }

    setSubmitting(true);
    try {
      const { error: insertErr } = await supabase.from('verification_fees').insert({
        user_id: activeUserId,
        payment_method: method,
        amount: feeAmount,
        sender_number: cleanSender,
        transaction_id: cleanTrx,
        status: 'Pending',
      });

      if (insertErr) {
        if (
          insertErr.message?.includes('relation "public.verification_fees" does not exist') ||
          insertErr.code === '42P01'
        ) {
          throw new Error('এই মুহূর্তে ভেরিফিকেশন সার্ভিসটি সাময়িকভাবে অনুপলব্ধ।');
        }
        throw new Error(insertErr.message);
      }

      const userName = profile?.fullName || user.email?.split('@')[0] || 'User';
      const userEmail = profile?.email || user.email || '';

      void sendTelegramMessage(
        `🛡️ <b>New Verification Fee Submitted</b>\n\n` +
          `👤 <b>User:</b> ${escapeTelegramHtml(userName)}\n` +
          `📧 <b>Email:</b> ${escapeTelegramHtml(userEmail)}\n` +
          `📱 <b>Method:</b> ${escapeTelegramHtml(method)}\n` +
          `💰 <b>Verification Fee:</b> ৳${feeAmount.toFixed(2)}\n` +
          `📞 <b>Sender:</b> <code>${escapeTelegramHtml(cleanSender)}</code>\n` +
          `🧾 <b>TrxID:</b> <code>${escapeTelegramHtml(cleanTrx)}</code>\n` +
          `🕒 <b>Time:</b> ${escapeTelegramHtml(formatBdTime())}`,
        'verification_fee_submit'
      );

      setSenderNumber('');
      setTransactionId('');
      setSuccessMsg(
        'আপনার ভেরিফিকেশন ফি সফলভাবে জমা হয়েছে! অ্যাডমিন অ্যাপ্রুভ করলেই আপনার একাউন্ট স্থায়ীভাবে ভেরিফাই হয়ে যাবে।'
      );
      await onSubmitted();
    } catch (err: any) {
      setError(err?.message || 'ভেরিফিকেশন ফি সাবমিট করতে সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 dark:bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-500/30 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Top Warning Header */}
        <div className="bg-gradient-to-r from-amber-500/15 via-rose-500/10 to-violet-500/15 px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 dark:bg-amber-500/20 border border-amber-400/50 dark:border-amber-500/35 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldAlert className="w-6 h-6 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug">
                আপনার একাউন্ট ভেরিফাই করা হয়নি
              </h2>
              <p className="text-xs font-bold text-amber-700 dark:text-amber-300 mt-0.5 leading-relaxed">
                আপনার একাউন্ট ভেরিফাই করতে ভেরিফিকেশন ফি প্রদান করুন
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Verification Fee Amount Banner */}
          <div className="bg-slate-50 dark:bg-slate-950 border border-violet-300 dark:border-violet-500/30 rounded-2xl p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                ভেরিফিকেশন ফি এমাউন্ট
              </p>
              <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                একবার ভেরিফাই করলে আর কখনো ফি লাগবে না
              </p>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-400/40 dark:border-amber-500/25 px-4 py-1.5 rounded-xl shrink-0">
              ৳{Number(config.amount || 0).toFixed(0)}
            </div>
          </div>

          {isPending ? (
            <div className="bg-amber-500/10 border border-amber-400/40 dark:border-amber-500/30 rounded-2xl p-5 space-y-4 text-center">
              <Clock className="w-10 h-10 text-amber-600 dark:text-amber-400 mx-auto" />
              <div className="space-y-1">
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  ভেরিফিকেশন রিকোয়েস্ট পেন্ডিং রয়েছে
                </h3>
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300 leading-relaxed">
                  অ্যাডমিন আপনার পেমেন্ট যাচাই করে অ্যাপ্রুভ করলেই একাউন্ট ভেরিফাই হয়ে যাবে এবং আপনি উইথড্র করতে পারবেন।
                </p>
              </div>

              <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 text-left text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400 font-bold">মেথড:</span>
                  <span className="text-slate-900 dark:text-white font-black">{latestRequest.payment_method}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400 font-bold">এমাউন্ট:</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-black">৳{Number(latestRequest.amount || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400 font-bold">সেন্টার নাম্বার:</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{latestRequest.sender_number}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400 font-bold">TrxID:</span>
                  <span className="font-mono text-amber-600 dark:text-amber-300 font-bold">{latestRequest.transaction_id}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="w-full py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-black text-xs flex items-center justify-center gap-2 transition"
              >
                <RefreshCw className={`w-4 h-4 text-cyan-600 dark:text-cyan-400 ${refreshing ? 'animate-spin' : ''}`} />
                স্ট্যাটাস রিফ্রেশ করুন
              </button>
            </div>
          ) : (
            <>
              {isRejected && (
                <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  <span>
                    আপনার আগের ভেরিফিকেশন রিকোয়েস্টটি রিজেক্ট করা হয়েছে। সঠিক তথ্য দিয়ে পুনরায় সাবমিট করুন।
                  </span>
                </div>
              )}

              {/* bKash / Nagad Send Money Portal */}
              <div className="space-y-3">
                <p className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  বিকাশ / নগদ সেন্ড মানি পোর্টাল
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  {(['bKash', 'Nagad'] as VerificationMethodName[]).map((m) => {
                    const cfg = config[m];
                    const isBkash = m === 'bKash';
                    const isSelected = method === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setMethod(m);
                          setError('');
                        }}
                        className={`p-3 rounded-2xl border text-left transition ${
                          isSelected
                            ? isBkash
                              ? 'bg-pink-500/15 border-pink-500/60'
                              : 'bg-orange-500/15 border-orange-500/60'
                            : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`text-xs sm:text-sm font-black ${
                              isBkash ? 'text-pink-600 dark:text-pink-400' : 'text-orange-600 dark:text-orange-400'
                            }`}
                          >
                            {m} ({isBkash ? 'বিকাশ' : 'নগদ'})
                          </span>
                          {!cfg.enabled && (
                            <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400">
                              বন্ধ
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {!anyMethodEnabled || !activeCfg.enabled ? (
                  <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>{method} পেমেন্ট বর্তমানে বন্ধ রয়েছে। অন্য মেথড নির্বাচন করুন।</span>
                  </div>
                ) : (
                  <>
                    {/* Admin Number & Instructions */}
                    <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                          টাকা পাঠানোর {method === 'bKash' ? 'বিকাশ' : 'নগদ'} নাম্বার
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-violet-500/15 border border-violet-400/40 dark:border-violet-500/30 text-[10px] font-black text-violet-700 dark:text-violet-300">
                          {activeCfg.account_type} (Send Money)
                        </span>
                      </div>

                      {activeCfg.number ? (
                        <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5">
                          <span className="text-base font-mono font-black text-slate-900 dark:text-white tracking-wider">
                            {activeCfg.number}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyNumber}
                            className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-black flex items-center gap-1.5 transition shrink-0"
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
                          <span>অ্যাডমিন এখনও {method} নাম্বার সেট করেননি।</span>
                        </div>
                      )}

                      <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl p-2.5">
                        {activeCfg.instruction}
                      </p>
                    </div>

                    {/* Verification Fee Form */}
                    <form onSubmit={handleSubmit} className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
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
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-violet-500 rounded-xl pl-10 pr-4 py-2.5 text-sm font-mono font-bold text-slate-900 dark:text-white outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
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
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-violet-500 rounded-xl pl-10 pr-4 py-2.5 text-sm font-mono font-bold text-amber-700 dark:text-amber-300 uppercase outline-none"
                          />
                        </div>
                      </div>

                      {error && (
                        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-bold text-rose-700 dark:text-rose-300">
                          {error}
                        </div>
                      )}

                      {successMsg && (
                        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{successMsg}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={submitting || !activeCfg.number}
                        className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-black text-xs sm:text-sm shadow-xl shadow-violet-600/20 flex items-center justify-center gap-2 transition active:scale-[0.98]"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            সাবমিট হচ্ছে...
                          </>
                        ) : (
                          <>
                            <Send className="w-4 h-4" />
                            ৳{Number(config.amount || 0).toFixed(0)} ভেরিফিকেশন ফি সাবমিট করুন
                          </>
                        )}
                      </button>
                    </form>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
