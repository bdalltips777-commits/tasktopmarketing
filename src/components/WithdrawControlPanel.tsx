import React, { useState } from 'react';
import {
  WithdrawSettingsConfig,
  WithdrawMethodName,
  MethodWithdrawConfig,
  DEFAULT_AMOUNTS,
  DEFAULT_FEE_MAP,
  getFeeForAmount,
  isAmountAllowedForMethod,
} from '../lib/withdrawConfig';
import {
  Plus,
  Minus,
  Loader2,
  Save,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RotateCcw,
  Sliders,
  Trash2,
} from 'lucide-react';

interface WithdrawControlPanelProps {
  config: WithdrawSettingsConfig;
  onChange: (updated: WithdrawSettingsConfig) => void;
  onSave: (configToSave?: WithdrawSettingsConfig) => Promise<void>;
  saving?: boolean;
}

export default function WithdrawControlPanel({
  config,
  onChange,
  onSave,
  saving = false,
}: WithdrawControlPanelProps) {
  const [newAmounts, setNewAmounts] = useState<Record<WithdrawMethodName, { amount: string; fee: string }>>({
    bKash: { amount: '', fee: '' },
    Nagad: { amount: '', fee: '' },
  });

  const updateMethod = (method: WithdrawMethodName, updater: (prev: MethodWithdrawConfig) => MethodWithdrawConfig) => {
    onChange({
      ...config,
      [method]: updater(config[method]),
    });
  };

  const handleToggleMethod = (method: WithdrawMethodName) => {
    updateMethod(method, (prev) => ({
      ...prev,
      enabled: !prev.enabled,
    }));
  };

  const handleStepLimit = (
    method: WithdrawMethodName,
    field: 'min_amount' | 'max_amount',
    delta: number
  ) => {
    updateMethod(method, (prev) => {
      const currentVal = Number(prev[field] || 0);
      const nextVal = Math.max(10, currentVal + delta);

      if (field === 'min_amount') {
        return {
          ...prev,
          min_amount: nextVal,
          max_amount: Math.max(nextVal, prev.max_amount),
        };
      } else {
        return {
          ...prev,
          max_amount: Math.max(prev.min_amount, nextVal),
        };
      }
    });
  };

  const handleDirectLimitChange = (
    method: WithdrawMethodName,
    field: 'min_amount' | 'max_amount',
    rawValue: string
  ) => {
    const val = Number(rawValue);
    if (isNaN(val)) return;
    updateMethod(method, (prev) => {
      if (field === 'min_amount') {
        const safeMin = Math.max(1, val);
        return {
          ...prev,
          min_amount: safeMin,
          max_amount: Math.max(safeMin, prev.max_amount),
        };
      } else {
        return {
          ...prev,
          max_amount: Math.max(prev.min_amount, val),
        };
      }
    });
  };

  const handleToggleAmount = (method: WithdrawMethodName, amt: number) => {
    updateMethod(method, (prev) => {
      const isDisabled = prev.disabled_amounts.includes(amt);
      const nextDisabled = isDisabled
        ? prev.disabled_amounts.filter((x) => x !== amt)
        : [...prev.disabled_amounts, amt];
      return {
        ...prev,
        disabled_amounts: nextDisabled,
      };
    });
  };

  const handleAddCustomAmount = (method: WithdrawMethodName) => {
    const rawAmt = Number(newAmounts[method].amount);
    const rawFee = Number(newAmounts[method].fee || 0);
    if (isNaN(rawAmt) || rawAmt <= 0) return;

    updateMethod(method, (prev) => {
      const wasEmpty = prev.available_amounts.length === 0;
      const nextAvailable = Array.from(new Set([...prev.available_amounts, rawAmt])).sort((a, b) => a - b);
      const nextDisabled = prev.disabled_amounts.filter((x) => x !== rawAmt);
      return {
        ...prev,
        available_amounts: nextAvailable,
        disabled_amounts: nextDisabled,
        min_amount: wasEmpty ? rawAmt : Math.min(prev.min_amount, rawAmt),
        max_amount: wasEmpty ? rawAmt : Math.max(prev.max_amount, rawAmt),
        custom_fees: {
          ...prev.custom_fees,
          [String(rawAmt)]: Math.max(0, isNaN(rawFee) ? 0 : rawFee),
        },
      };
    });

    setNewAmounts((prev) => ({
      ...prev,
      [method]: { amount: '', fee: '' },
    }));
  };

  const handleDeleteAmount = (method: WithdrawMethodName, amt: number) => {
    updateMethod(method, (prev) => {
      const nextAvailable = prev.available_amounts.filter((x) => x !== amt);
      const nextDisabled = prev.disabled_amounts.filter((x) => x !== amt);
      const nextFees = { ...prev.custom_fees };
      delete nextFees[String(amt)];

      let nextMin = prev.min_amount;
      let nextMax = prev.max_amount;
      if (nextAvailable.length > 0) {
        const smallest = nextAvailable[0];
        const largest = nextAvailable[nextAvailable.length - 1];
        if (amt <= prev.min_amount || prev.min_amount < smallest) {
          nextMin = Math.max(prev.min_amount, smallest);
        }
        if (amt >= prev.max_amount || prev.max_amount > largest) {
          nextMax = Math.max(nextMin, Math.min(prev.max_amount, largest));
        }
      }

      return {
        ...prev,
        available_amounts: nextAvailable,
        disabled_amounts: nextDisabled,
        min_amount: nextMin,
        max_amount: nextMax,
        custom_fees: nextFees,
      };
    });
  };

  const handleResetMethod = (method: WithdrawMethodName) => {
    updateMethod(method, () => ({
      enabled: true,
      min_amount: 50,
      max_amount: 2000,
      disabled_amounts: [],
      available_amounts: [...DEFAULT_AMOUNTS],
      custom_fees: Object.fromEntries(
        Object.entries(DEFAULT_FEE_MAP).map(([k, v]) => [String(k), v])
      ),
      closed_notice: '',
    }));
  };

  const methodsMeta: {
    key: WithdrawMethodName;
    title: string;
    subtitle: string;
    accentBorder: string;
    accentText: string;
    accentBg: string;
  }[] = [
    {
      key: 'bKash',
      title: 'bKash (বিকাশ) উইথড্র কন্ট্রোল',
      subtitle: 'বিকাশ চালু/বন্ধ, মিনিমাম-ম্যাক্সিমাম লিমিট এবং এমাউন্ট (+/-) নিয়ন্ত্রণ করুন',
      accentBorder: 'border-pink-500/30',
      accentText: 'text-pink-400',
      accentBg: 'bg-pink-500/10',
    },
    {
      key: 'Nagad',
      title: 'Nagad (নগদ) উইথড্র কন্ট্রোল',
      subtitle: 'নগদ চালু/বন্ধ, মিনিমাম-ম্যাক্সিমাম লিমিট এবং এমাউন্ট (+/-) নিয়ন্ত্রণ করুন',
      accentBorder: 'border-orange-500/30',
      accentText: 'text-orange-400',
      accentBg: 'bg-orange-500/10',
    },
  ];

  return (
    <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
            <Sliders className="w-5 h-5 text-indigo-400" />
            Withdraw Methods & Limit Controls (বিকাশ / নগদ নিয়ন্ত্রণ)
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            যে মেথডে ব্যালেন্স নেই সেটি বন্ধ রাখুন, লিমিট কম-বেশি করুন এবং নির্দিষ্ট টাকার অপশন মাইনাস (-) বা প্লাস (+) করুন।
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSave(config)}
          disabled={saving}
          className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2.5 px-5 rounded-xl shadow-lg shadow-indigo-600/20 transition flex items-center justify-center gap-2 text-xs sm:text-sm active:scale-95 disabled:opacity-50 shrink-0"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? 'Saving...' : 'Save Withdraw Settings'}
        </button>
      </div>

      {/* Method Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {methodsMeta.map((meta) => {
          const m = config[meta.key];
          const activeCount = m.available_amounts.filter((amt) => isAmountAllowedForMethod(amt, m)).length;

          return (
            <div
              key={meta.key}
              className={`bg-slate-900 border rounded-2xl p-5 space-y-5 transition ${
                m.enabled ? meta.accentBorder : 'border-rose-500/40 bg-rose-950/10'
              }`}
            >
              {/* Top Row: Title & ON/OFF Switch */}
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className={`text-base font-black ${meta.accentText}`}>{meta.title}</h4>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                        m.enabled
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                      }`}
                    >
                      {m.enabled ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" /> চালু (ON)
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3 h-3" /> বন্ধ (OFF)
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">{meta.subtitle}</p>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={m.enabled}
                    onChange={() => handleToggleMethod(meta.key)}
                  />
                  <div className="w-12 h-6 bg-rose-500/30 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-6 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                </label>
              </div>

              {!m.enabled && (
                <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-3 space-y-2">
                  <p className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {meta.key} বর্তমানে বন্ধ আছে। ইউজাররা {meta.key}-এ উইথড্র রিকোয়েস্ট দিতে পারবে না।
                  </p>
                  <input
                    type="text"
                    placeholder={`কাস্টম নোটিশ (ঐচ্ছিক): যেমন ${meta.key}-এ ব্যালেন্স না থাকায় সাময়িক বন্ধ`}
                    value={m.closed_notice || ''}
                    onChange={(e) =>
                      updateMethod(meta.key, (prev) => ({ ...prev, closed_notice: e.target.value }))
                    }
                    className="w-full bg-slate-950 border border-rose-500/20 focus:border-rose-400 rounded-lg px-3 py-2 text-xs text-slate-200 outline-none"
                  />
                </div>
              )}

              {/* Min & Max Limits with - / + Steppers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Min Limit */}
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  <label className="block text-[11px] font-bold text-slate-400 mb-2">
                    সর্বনিম্ন লিমিট (Min Limit ৳)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleStepLimit(meta.key, 'min_amount', -50)}
                      title="লিমিট ৫০ কমান"
                      className="p-2 rounded-lg bg-slate-900 hover:bg-rose-500/20 border border-slate-800 hover:border-rose-500/40 text-slate-300 hover:text-rose-300 transition active:scale-95"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      value={m.min_amount}
                      onChange={(e) => handleDirectLimitChange(meta.key, 'min_amount', e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 focus:border-indigo-500 rounded-lg px-2 py-1.5 text-center text-sm font-black text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleStepLimit(meta.key, 'min_amount', 50)}
                      title="লিমিট ৫০ বাড়ান"
                      className="p-2 rounded-lg bg-slate-900 hover:bg-emerald-500/20 border border-slate-800 hover:border-emerald-500/40 text-slate-300 hover:text-emerald-300 transition active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Max Limit */}
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  <label className="block text-[11px] font-bold text-slate-400 mb-2">
                    সর্বোচ্চ লিমিট (Max Limit ৳)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleStepLimit(meta.key, 'max_amount', -100)}
                      title="সর্বোচ্চ লিমিট ১০০ কমান"
                      className="p-2 rounded-lg bg-slate-900 hover:bg-rose-500/20 border border-slate-800 hover:border-rose-500/40 text-slate-300 hover:text-rose-300 transition active:scale-95"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={m.min_amount}
                      value={m.max_amount}
                      onChange={(e) => handleDirectLimitChange(meta.key, 'max_amount', e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 focus:border-indigo-500 rounded-lg px-2 py-1.5 text-center text-sm font-black text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleStepLimit(meta.key, 'max_amount', 100)}
                      title="সর্বোচ্চ লিমিট ১০০ বাড়ান"
                      className="p-2 rounded-lg bg-slate-900 hover:bg-emerald-500/20 border border-slate-800 hover:border-emerald-500/40 text-slate-300 hover:text-emerald-300 transition active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Amount Tiers Toggle (- / +) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-300">
                    উইথড্র এমাউন্ট অপশন (- মাইনাস / + প্লাস করুন)
                  </label>
                  <span className="text-[11px] font-bold text-indigo-400">
                    {activeCount}/{m.available_amounts.length} টি চালু
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  যেকোনো টাকার <span className="text-rose-400 font-bold">(-)</span> চাপলে অপশনটি সাময়িক বন্ধ থাকবে, <span className="text-emerald-400 font-bold">(+)</span> চাপলে চালু হবে এবং <span className="text-rose-400 font-bold">ডিলিট</span> চাপলে পুরোপুরি মুছে যাবে। পরিবর্তন শেষে Save চাপুন।
                </p>

                {m.available_amounts.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-slate-800 bg-slate-950/40 text-center text-xs text-slate-400">
                    সবগুলো উইথড্র এমাউন্ট ডিলিট করা হয়েছে। নিচ থেকে নতুন এমাউন্ট যোগ করুন অথবা Reset Default চাপুন।
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {m.available_amounts.map((amt) => {
                      const isExplicitlyDisabled = m.disabled_amounts.includes(amt);
                      const isOutOfRange = amt < m.min_amount || amt > m.max_amount;
                      const fee = getFeeForAmount(amt, m);

                      return (
                        <div
                          key={amt}
                          className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border transition ${
                            isExplicitlyDisabled
                              ? 'bg-rose-950/20 border-rose-500/30 opacity-75'
                              : isOutOfRange
                              ? 'bg-amber-950/20 border-amber-500/30 opacity-75'
                              : 'bg-slate-950 border-slate-800'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span
                                className={`text-xs font-black ${
                                  isExplicitlyDisabled
                                    ? 'text-rose-400 line-through'
                                    : isOutOfRange
                                    ? 'text-amber-300'
                                    : 'text-white'
                                }`}
                              >
                                ৳{amt}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-500 truncate">
                              {isExplicitlyDisabled
                                ? 'মাইনাস (বন্ধ)'
                                : isOutOfRange
                                ? 'লিমিটের বাইরে'
                                : `ফি: ৳${fee}`}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleAmount(meta.key, amt)}
                              title={
                                isExplicitlyDisabled
                                  ? `৳${amt} চালু (+) করুন`
                                  : `৳${amt} বন্ধ (-) করুন`
                              }
                              className={`p-1.5 rounded-lg border transition active:scale-95 ${
                                isExplicitlyDisabled
                                  ? 'bg-emerald-500/20 hover:bg-emerald-500 text-emerald-400 hover:text-white border-emerald-500/30'
                                  : 'bg-amber-500/15 hover:bg-amber-500 text-amber-400 hover:text-white border-amber-500/30'
                              }`}
                            >
                              {isExplicitlyDisabled ? (
                                <Plus className="w-3.5 h-3.5" />
                              ) : (
                                <Minus className="w-3.5 h-3.5" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteAmount(meta.key, amt)}
                              title={`৳${amt} ডিলিট করুন`}
                              className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-500/25 transition active:scale-95"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Add Custom Amount + Reset */}
              <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
                <div className="flex items-center gap-1.5 flex-1">
                  <input
                    type="number"
                    placeholder="নতুন টাকা (যেমন 150)"
                    value={newAmounts[meta.key].amount}
                    onChange={(e) =>
                      setNewAmounts((prev) => ({
                        ...prev,
                        [meta.key]: { ...prev[meta.key], amount: e.target.value },
                      }))
                    }
                    className="w-full sm:w-32 bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                  />
                  <input
                    type="number"
                    placeholder="ফি (৳)"
                    value={newAmounts[meta.key].fee}
                    onChange={(e) =>
                      setNewAmounts((prev) => ({
                        ...prev,
                        [meta.key]: { ...prev[meta.key], fee: e.target.value },
                      }))
                    }
                    className="w-20 bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddCustomAmount(meta.key)}
                    className="bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/30 px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> যোগ
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleResetMethod(meta.key)}
                  title="ডিফল্ট সেটিংসে রিসেট করুন"
                  className="text-[11px] font-bold text-slate-400 hover:text-slate-200 flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-slate-800 transition self-end sm:self-auto"
                >
                  <RotateCcw className="w-3 h-3" /> Reset Default
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
