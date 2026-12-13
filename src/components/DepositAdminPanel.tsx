import React, { useState } from 'react';
import {
  DepositMethodName,
  DepositSettingsConfig,
} from '../lib/depositConfig';
import {
  Wallet,
  Save,
  Loader2,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Sliders,
  Phone,
  Hash,
} from 'lucide-react';

interface DepositAdminPanelProps {
  depositSettings: DepositSettingsConfig;
  onChangeSettings: (cfg: DepositSettingsConfig) => void;
  onSaveSettings: (cfg?: DepositSettingsConfig) => Promise<void>;
  savingSettings?: boolean;

  deposits: any[];
  onApproveDeposit: (dep: any) => Promise<void>;
  onRejectDeposit: (dep: any) => Promise<void>;
  actioningId?: string | null;
}

export default function DepositAdminPanel({
  depositSettings,
  onChangeSettings,
  onSaveSettings,
  savingSettings = false,
  deposits,
  onApproveDeposit,
  onRejectDeposit,
  actioningId = null,
}: DepositAdminPanelProps) {
  const [subTab, setSubTab] = useState<'Pending' | 'Approved' | 'Rejected'>('Pending');
  const [showNumberConfig, setShowNumberConfig] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (val: string, key: string) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const updateMethod = (
    method: DepositMethodName,
    patch: Partial<DepositSettingsConfig['bKash']>
  ) => {
    onChangeSettings({
      ...depositSettings,
      [method]: {
        ...depositSettings[method],
        ...patch,
      },
    });
  };

  const filteredDeposits = deposits.filter((d) => d.status === subTab);
  const pendingCount = deposits.filter((d) => d.status === 'Pending').length;

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Wallet className="w-6 h-6 text-cyan-600 dark:text-cyan-400" />
            ডিপোজিট ম্যানেজমেন্ট (Deposits Control &amp; Requests)
          </h2>
          <p className="text-xs text-cyan-700 dark:text-cyan-400 font-bold mt-1">
            বিকাশ ও নগদ নাম্বার সেট করুন এবং ইউজারদের ডিপোজিট রিকোয়েস্ট এপ্রুভ বা রিজেক্ট করুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowNumberConfig((p) => !p)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black border transition ${
              showNumberConfig
                ? 'bg-cyan-600 text-white border-cyan-500 shadow-lg shadow-cyan-600/20'
                : 'bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-cyan-700 dark:text-cyan-400 border-cyan-300 dark:border-cyan-500/30'
            }`}
          >
            <Sliders className="w-4 h-4" />
            {showNumberConfig ? 'নাম্বার সেটিংস হাইড' : 'বিকাশ / নগদ নাম্বার সেট'}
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

      {/* bKash & Nagad Number Configuration */}
      {showNumberConfig && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm dark:shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                ডিপোজিট পেমেন্ট নাম্বার ও ইনস্ট্রাকশন সেটিংস
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ইউজাররা ডিপোজিট পেজে এই নাম্বার ও নিয়মাবলি দেখতে পাবে।
              </p>
            </div>
            <button
              type="button"
              disabled={savingSettings}
              onClick={() => onSaveSettings(depositSettings)}
              className="bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs px-5 py-2.5 rounded-xl shadow-lg shadow-cyan-600/20 flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
            >
              {savingSettings ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {savingSettings ? 'Saving...' : 'Save Deposit Settings'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {(['bKash', 'Nagad'] as DepositMethodName[]).map((method) => {
              const cfg = depositSettings[method];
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
                        {method} ({isBkash ? 'বিকাশ' : 'নগদ'})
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
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 rounded-xl px-3 py-2 text-sm font-mono font-bold text-slate-900 dark:text-white outline-none"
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
                            account_type: e.target.value as 'Personal' | 'Agent' | 'Merchant',
                          })
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200 outline-none"
                      >
                        <option value="Personal">Personal (পার্সোনাল)</option>
                        <option value="Agent">Agent (এজেন্ট)</option>
                        <option value="Merchant">Merchant (মার্চেন্ট)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        সর্বনিম্ন ডিপোজিট (৳)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={cfg.min_amount}
                        onChange={(e) =>
                          updateMethod(method, {
                            min_amount: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs font-black text-emerald-600 dark:text-emerald-400 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        সর্বোচ্চ ডিপোজিট (৳)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={cfg.max_amount}
                        onChange={(e) =>
                          updateMethod(method, {
                            max_amount: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs font-black text-amber-600 dark:text-amber-400 outline-none"
                      />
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
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 outline-none resize-none"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-Tabs for Deposit Requests */}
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
            {tab} ({deposits.filter((d) => d.status === tab).length})
          </button>
        ))}
      </div>

      {/* Deposit Requests List */}
      {filteredDeposits.length === 0 ? (
        <div className="bg-white dark:bg-slate-900/50 border border-slate-300 dark:border-slate-800 border-dashed rounded-2xl p-12 text-center">
          <Wallet className="w-12 h-12 text-slate-400 dark:text-slate-700 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-600 dark:text-slate-400">
            কোনো {subTab} ডিপোজিট রিকোয়েস্ট নেই
          </h3>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredDeposits.map((dep) => {
            const isBkash = dep.payment_method === 'bKash';
            const isBusy = actioningId === dep.id;

            return (
              <div
                key={dep.id}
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
                      {dep.payment_method}
                    </span>
                    <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                      ৳{Number(dep.amount || 0).toFixed(2)}
                    </span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                      {dep.user_name || 'User'} ({dep.user_email || ''})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl">
                      <Phone className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                      <span className="text-slate-500 dark:text-slate-400 font-bold">Sender:</span>
                      <span className="font-mono font-black text-slate-900 dark:text-white">
                        {dep.sender_number}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(dep.sender_number, `num_${dep.id}`)}
                        className="ml-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
                        title="Copy Sender Number"
                      >
                        {copiedId === `num_${dep.id}` ? (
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
                        {dep.transaction_id}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(dep.transaction_id, `trx_${dep.id}`)}
                        className="ml-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
                        title="Copy TrxID"
                      >
                        {copiedId === `trx_${dep.id}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <span className="text-[11px] font-bold text-slate-500">
                      {dep.created_at
                        ? new Date(dep.created_at).toLocaleString('en-GB', {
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
                  {dep.status === 'Pending' ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onApproveDeposit(dep)}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 transition active:scale-95 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onRejectDeposit(dep)}
                        className="px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-600/20 hover:bg-rose-600 text-rose-700 dark:text-rose-300 hover:text-white border border-rose-200 dark:border-rose-500/30 font-black text-xs flex items-center gap-1.5 transition active:scale-95 disabled:opacity-50"
                      >
                        <XCircle className="w-4 h-4" />
                        Reject
                      </button>
                    </>
                  ) : (
                    <span
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-black border ${
                        dep.status === 'Approved'
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                          : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30'
                      }`}
                    >
                      {dep.status}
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
