import React, { useState } from 'react';
import {
  VerificationFeeConfig,
  VerificationMethodName,
} from '../lib/verificationFeeConfig';
import {
  ShieldCheck,
  Save,
  Loader2,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Sliders,
  Phone,
  Hash,
  Coins,
} from 'lucide-react';

interface VerificationFeeAdminPanelProps {
  config: VerificationFeeConfig;
  onChangeConfig: (cfg: VerificationFeeConfig) => void;
  onSaveConfig: (cfg?: VerificationFeeConfig) => Promise<void>;
  savingConfig?: boolean;

  requests: any[];
  onApproveRequest: (req: any) => Promise<void>;
  onRejectRequest: (req: any) => Promise<void>;
  actioningId?: string | null;
}

export default function VerificationFeeAdminPanel({
  config,
  onChangeConfig,
  onSaveConfig,
  savingConfig = false,
  requests,
  onApproveRequest,
  onRejectRequest,
  actioningId = null,
}: VerificationFeeAdminPanelProps) {
  const [subTab, setSubTab] = useState<'Pending' | 'Approved' | 'Rejected'>('Pending');
  const [showSettings, setShowSettings] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (val: string, key: string) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const updateMethod = (
    method: VerificationMethodName,
    patch: Partial<VerificationFeeConfig['bKash']>
  ) => {
    onChangeConfig({
      ...config,
      [method]: {
        ...config[method],
        ...patch,
      },
    });
  };

  const filteredRequests = requests.filter((r) => r.status === subTab);
  const pendingCount = requests.filter((r) => r.status === 'Pending').length;

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-violet-600 dark:text-violet-400" />
            এড ফি / ভেরিফিকেশন ফি কন্ট্রোল (Verification Add Fee)
          </h2>
          <p className="text-xs text-violet-700 dark:text-violet-300 font-bold mt-1">
            এখান থেকে এড ফি চালু বা বন্ধ করুন, এমাউন্ট ও বিকাশ/নগদ নাম্বার সেট করুন এবং রিকোয়েস্ট অ্যাপ্রুভ করুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowSettings((p) => !p)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black border transition ${
              showSettings
                ? 'bg-violet-600 text-white border-violet-500 shadow-lg shadow-violet-600/20'
                : 'bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-violet-700 dark:text-violet-300 border-violet-300 dark:border-violet-500/30'
            }`}
          >
            <Sliders className="w-4 h-4" />
            {showSettings ? 'সেটিংস হাইড' : 'এড ফি সেটিংস'}
          </button>

          <div className="bg-amber-50 dark:bg-amber-400/10 border border-amber-200 dark:border-amber-400/20 rounded-xl px-4 py-2">
            <p className="text-xs font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
              পেন্ডিং:{' '}
              <span className="text-sm font-black text-white bg-amber-500 px-2.5 py-0.5 rounded-lg">
                {pendingCount}টি
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Configuration Card */}
      {showSettings && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm dark:shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div
                className={`px-3 py-1.5 rounded-xl text-xs font-black border ${
                  config.enabled && config.amount > 0
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                }`}
              >
                {config.enabled && config.amount > 0
                  ? `চালু আছে (৳${config.amount})`
                  : 'বন্ধ আছে (স্বাভাবিক উইথড্র)'}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                একবার ভেরিফাই হলে ওই একাউন্টে আর কখনো ফি চাইবে না।
              </p>
            </div>

            <button
              type="button"
              disabled={savingConfig}
              onClick={() => onSaveConfig(config)}
              className="bg-violet-600 hover:bg-violet-500 text-white font-black text-xs px-5 py-2.5 rounded-xl shadow-lg shadow-violet-600/20 flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
            >
              {savingConfig ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {savingConfig ? 'Saving...' : 'Save Add Fee Settings'}
            </button>
          </div>

          {/* Master Toggle + Fixed Verification Amount */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-black text-slate-900 dark:text-white">
                  এড ফি সিস্টেম (Verification Fee Required)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  বন্ধ করলে ইউজাররা কোনো ফি ছাড়াই আগের মতো উইথড্র করতে পারবে।
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={config.enabled}
                  onChange={(e) =>
                    onChangeConfig({ ...config, enabled: e.target.checked })
                  }
                />
                <div className="w-12 h-6 bg-slate-300 dark:bg-slate-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500" />
              </label>
            </div>

            <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                ভেরিফিকেশন ফি এমাউন্ট (৳)
              </label>
              <input
                type="number"
                min={0}
                step="1"
                value={config.amount || ''}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    amount: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                placeholder="যেমন: 50 বা 100"
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-violet-500 rounded-xl px-3.5 py-2.5 text-sm font-black text-amber-600 dark:text-amber-400 outline-none"
              />
            </div>
          </div>

          {/* bKash & Nagad Send Money Portal Settings */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {(['bKash', 'Nagad'] as VerificationMethodName[]).map((method) => {
              const cfg = config[method];
              const isBkash = method === 'bKash';

              return (
                <div
                  key={method}
                  className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
                    cfg.enabled
                      ? 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800'
                      : 'bg-rose-50 dark:bg-rose-950/15 border-rose-200 dark:border-rose-500/30 opacity-85'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-sm font-black ${
                          isBkash ? 'text-pink-600 dark:text-pink-400' : 'text-orange-600 dark:text-orange-400'
                        }`}
                      >
                        {method} ({isBkash ? 'বিকাশ' : 'নগদ'}) সেন্ড মানি
                      </span>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                          cfg.enabled
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                            : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30'
                        }`}
                      >
                        {cfg.enabled ? 'চালু (ON)' : 'বন্ধ (OFF)'}
                      </span>
                    </div>

                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        className="sr-only peer"
                        checked={cfg.enabled}
                        onChange={(e) =>
                          updateMethod(method, { enabled: e.target.checked })
                        }
                      />
                      <div className="w-11 h-6 bg-rose-500/30 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500" />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        {isBkash ? 'বিকাশ নাম্বার' : 'নগদ নাম্বার'}
                      </label>
                      <input
                        type="text"
                        value={cfg.number}
                        onChange={(e) =>
                          updateMethod(method, { number: e.target.value })
                        }
                        placeholder="01XXXXXXXXX"
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-violet-500 rounded-xl px-3 py-2 text-sm font-mono font-bold text-slate-900 dark:text-white outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        অ্যাকাউন্ট টাইপ
                      </label>
                      <select
                        value={cfg.account_type}
                        onChange={(e) =>
                          updateMethod(method, {
                            account_type: e.target.value as
                              | 'Personal'
                              | 'Agent'
                              | 'Merchant',
                          })
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-violet-500 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200 outline-none"
                      >
                        <option value="Personal">Personal (পার্সোনাল)</option>
                        <option value="Agent">Agent (এজেন্ট)</option>
                        <option value="Merchant">Merchant (মার্চেন্ট)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      ইউজারদের জন্য ইনস্ট্রাকশন
                    </label>
                    <textarea
                      rows={2}
                      value={cfg.instruction}
                      onChange={(e) =>
                        updateMethod(method, { instruction: e.target.value })
                      }
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-violet-500 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 outline-none resize-none"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-Tabs for Requests */}
      <div className="flex gap-2">
        {(['Pending', 'Approved', 'Rejected'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setSubTab(tab)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              subTab === tab
                ? tab === 'Pending'
                  ? 'bg-indigo-500 text-white'
                  : tab === 'Approved'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-rose-500 text-white'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-transparent hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            {tab} ({requests.filter((r) => r.status === tab).length})
          </button>
        ))}
      </div>

      {/* Verification Requests List */}
      {filteredRequests.length === 0 ? (
        <div className="bg-white dark:bg-slate-900/50 border border-slate-300 dark:border-slate-800 border-dashed rounded-2xl p-12 text-center">
          <ShieldCheck className="w-12 h-12 text-slate-400 dark:text-slate-700 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-600 dark:text-slate-400">
            কোনো {subTab} ভেরিফিকেশন ফি রিকোয়েস্ট নেই
          </h3>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredRequests.map((req) => {
            const isBkash = req.payment_method === 'bKash';
            const isBusy = actioningId === req.id;

            return (
              <div
                key={req.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm dark:shadow-lg"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black border ${
                        isBkash
                          ? 'bg-pink-50 dark:bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-200 dark:border-pink-500/30'
                          : 'bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30'
                      }`}
                    >
                      {req.payment_method}
                    </span>
                    <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                      ৳{Number(req.amount || 0).toFixed(2)}
                    </span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                      {req.user_name || 'User'} ({req.user_email || ''})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl">
                      <Phone className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                      <span className="text-slate-500 dark:text-slate-400 font-bold">Sender:</span>
                      <span className="font-mono font-black text-slate-900 dark:text-white">
                        {req.sender_number}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(req.sender_number, `vnum_${req.id}`)}
                        className="ml-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
                        title="Copy Sender Number"
                      >
                        {copiedId === `vnum_${req.id}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl">
                      <Hash className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span className="text-slate-500 dark:text-slate-400 font-bold">TrxID:</span>
                      <span className="font-mono font-black text-amber-700 dark:text-amber-300">
                        {req.transaction_id}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(req.transaction_id, `vtrx_${req.id}`)}
                        className="ml-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
                        title="Copy TrxID"
                      >
                        {copiedId === `vtrx_${req.id}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <span className="text-[11px] font-bold text-slate-500">
                      {req.created_at
                        ? new Date(req.created_at).toLocaleString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {req.status === 'Pending' ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onApproveRequest(req)}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 transition active:scale-95 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        Approve &amp; Verify
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onRejectRequest(req)}
                        className="px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-600/20 hover:bg-rose-600 text-rose-700 dark:text-rose-300 hover:text-white border border-rose-200 dark:border-rose-500/30 font-black text-xs flex items-center gap-1.5 transition active:scale-95 disabled:opacity-50"
                      >
                        <XCircle className="w-4 h-4" />
                        Reject
                      </button>
                    </>
                  ) : (
                    <span
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-black border ${
                        req.status === 'Approved'
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                          : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30'
                      }`}
                    >
                      {req.status === 'Approved' ? 'Verified ✓' : 'Rejected'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
