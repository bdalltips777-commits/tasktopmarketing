import React, { useState } from 'react';
import {
  DailyTargetRule,
  DailyTargetTaskType,
  LuckySpinConfig,
  LuckySpinSegment,
  LuckySpinTierConfig,
  SpinTierKey,
  SPIN_TIER_ORDER,
  TASK_TYPE_META,
  DEFAULT_DAILY_TARGETS,
  DEFAULT_LUCKY_SPIN_CONFIG,
} from '../lib/targetsAndSpinConfig';
import {
  Target,
  Disc,
  Plus,
  Trash2,
  Save,
  Loader2,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Gift,
  CreditCard,
} from 'lucide-react';

interface TargetsAndSpinAdminProps {
  dailyTargets: DailyTargetRule[];
  onChangeTargets: (targets: DailyTargetRule[]) => void;
  onSaveTargets: (targetsToSave?: DailyTargetRule[]) => Promise<void>;
  savingTargets?: boolean;

  spinConfig: LuckySpinConfig;
  onChangeSpinConfig: (cfg: LuckySpinConfig) => void;
  onSaveSpinConfig: (cfgToSave?: LuckySpinConfig) => Promise<void>;
  savingSpin?: boolean;
}

export default function TargetsAndSpinAdmin({
  dailyTargets,
  onChangeTargets,
  onSaveTargets,
  savingTargets = false,
  spinConfig,
  onChangeSpinConfig,
  onSaveSpinConfig,
  savingSpin = false,
}: TargetsAndSpinAdminProps) {
  const [activeSpinTier, setActiveSpinTier] = useState<SpinTierKey>('medium');
  const [newTarget, setNewTarget] = useState<{
    title: string;
    task_type: DailyTargetTaskType;
    required_count: string;
    bonus_amount: string;
  }>({
    title: '',
    task_type: 'gmail',
    required_count: '3',
    bonus_amount: '15',
  });

  const [newSeg, setNewSeg] = useState<{
    label: string;
    reward: string;
    weight: string;
    color: string;
  }>({
    label: '',
    reward: '20',
    weight: '10',
    color: '#10b981',
  });

  const currentTierCfg = spinConfig.tiers[activeSpinTier] || spinConfig.tiers.medium;

  const handleUpdateTier = (tierKey: SpinTierKey, patch: Partial<LuckySpinTierConfig>) => {
    const nextTiers = {
      ...spinConfig.tiers,
      [tierKey]: {
        ...spinConfig.tiers[tierKey],
        ...patch,
      },
    };
    onChangeSpinConfig({
      ...spinConfig,
      spin_price: nextTiers.medium.spin_price,
      segments: nextTiers.medium.segments,
      tiers: nextTiers,
    });
  };

  const handleAddTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const reqCount = Math.max(1, Math.floor(Number(newTarget.required_count) || 1));
    const bonusAmt = Math.max(0.5, Number(newTarget.bonus_amount) || 5);
    const autoTitle =
      newTarget.task_type === 'referral'
        ? `আজকে ${reqCount}টি অ্যাক্টিভ রেফার সম্পন্ন`
        : `আজকে ${reqCount}টি ${TASK_TYPE_META[newTarget.task_type].shortLabel} সম্পন্ন`;
    const created: DailyTargetRule = {
      id: `target_${Date.now()}`,
      title: newTarget.title.trim() || autoTitle,
      task_type: newTarget.task_type,
      required_count: reqCount,
      bonus_amount: bonusAmt,
      active: true,
    };

    const updated = [...dailyTargets, created];
    onChangeTargets(updated);
    setNewTarget({
      title: '',
      task_type: newTarget.task_type,
      required_count: '1',
      bonus_amount: '5',
    });
  };

  const handleUpdateTarget = (id: string, patch: Partial<DailyTargetRule>) => {
    onChangeTargets(
      dailyTargets.map((t) => (t.id === id ? { ...t, ...patch } : t))
    );
  };

  const handleDeleteTarget = (id: string) => {
    onChangeTargets(dailyTargets.filter((t) => t.id !== id));
  };

  const handleUpdateSegment = (id: string, patch: Partial<LuckySpinSegment>) => {
    handleUpdateTier(activeSpinTier, {
      segments: currentTierCfg.segments.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const handleDeleteSegment = (id: string) => {
    if (currentTierCfg.segments.length <= 2) return;
    handleUpdateTier(activeSpinTier, {
      segments: currentTierCfg.segments.filter((s) => s.id !== id),
    });
  };

  const handleAddSegment = () => {
    const rewardNum = Math.max(0, Number(newSeg.reward) || 0);
    const weightNum = Math.max(1, Number(newSeg.weight) || 10);
    const created: LuckySpinSegment = {
      id: `${activeSpinTier}_seg_${Date.now()}`,
      label: newSeg.label.trim() || `৳${rewardNum}`,
      reward: rewardNum,
      weight: weightNum,
      color: newSeg.color || '#4f46e5',
    };
    handleUpdateTier(activeSpinTier, {
      segments: [...currentTierCfg.segments, created],
    });
    setNewSeg({ label: '', reward: '0', weight: '10', color: '#e11d48' });
  };

  const freeSegments = Array.isArray(spinConfig.free_segments) ? spinConfig.free_segments : [];

  const handleUpdateFreeSegment = (id: string, patch: Partial<LuckySpinSegment>) => {
    onChangeSpinConfig({
      ...spinConfig,
      free_segments: freeSegments.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const handleDeleteFreeSegment = (id: string) => {
    if (freeSegments.length <= 2) return;
    onChangeSpinConfig({
      ...spinConfig,
      free_segments: freeSegments.filter((s) => s.id !== id),
    });
  };

  const handleAddFreeSegment = () => {
    const rewardNum = Math.max(0, Number(newSeg.reward) || 0);
    const weightNum = Math.max(1, Number(newSeg.weight) || 10);
    const created: LuckySpinSegment = {
      id: `free_seg_${Date.now()}`,
      label: newSeg.label.trim() || `৳${rewardNum}`,
      reward: rewardNum,
      weight: weightNum,
      color: newSeg.color || '#059669',
    };
    onChangeSpinConfig({
      ...spinConfig,
      free_segments: [...freeSegments, created],
    });
    setNewSeg({ label: '', reward: '0', weight: '10', color: '#059669' });
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* SECTION 1: DAILY TARGET MANAGEMENT */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm dark:shadow-xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Target className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              Daily Target Controls (ডেইলি টার্গেট সেটিংস)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              একদিনে নির্দিষ্ট সংখ্যক জব, জিমেইল কাজ বা অ্যাক্টিভ রেফার সম্পন্ন হলে ইউজার বোনাস ক্লেইম করতে পারবে।
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeTargets(DEFAULT_DAILY_TARGETS)}
              className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Default
            </button>
            <button
              type="button"
              onClick={() => onSaveTargets(dailyTargets)}
              disabled={savingTargets}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-5 rounded-xl shadow-lg shadow-emerald-600/20 transition flex items-center gap-2 text-xs sm:text-sm active:scale-95 disabled:opacity-50"
            >
              {savingTargets ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {savingTargets ? 'Saving...' : 'Save Daily Targets'}
            </button>
          </div>
        </div>

        {/* Add New Target Form */}
        <form
          onSubmit={handleAddTarget}
          className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <p className="text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            + নতুন ডেইলি টার্গেট যোগ করুন
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">কাজের ধরন (Task Type)</label>
              <select
                value={newTarget.task_type}
                onChange={(e) =>
                  setNewTarget((prev) => ({
                    ...prev,
                    task_type: e.target.value as DailyTargetTaskType,
                  }))
                }
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2.5 text-xs text-slate-800 dark:text-slate-200 outline-none"
              >
                {(Object.keys(TASK_TYPE_META) as DailyTargetTaskType[]).map((key) => (
                  <option key={key} value={key}>
                    {TASK_TYPE_META[key].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                {newTarget.task_type === 'referral'
                  ? 'কয়টি অ্যাক্টিভ রেফার হতে হবে?'
                  : 'কয়টি কাজ অ্যাপ্রুভ হতে হবে?'}
              </label>
              <input
                type="number"
                min={1}
                required
                value={newTarget.required_count}
                onChange={(e) => setNewTarget((prev) => ({ ...prev, required_count: e.target.value }))}
                placeholder="যেমন: 1 বা 3"
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">বোনাস পরিমাণ (৳)</label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                required
                value={newTarget.bonus_amount}
                onChange={(e) => setNewTarget((prev) => ({ ...prev, bonus_amount: e.target.value }))}
                placeholder="যেমন: 10"
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">টার্গেট শিরোনাম (ঐচ্ছিক)</label>
              <input
                type="text"
                value={newTarget.title}
                onChange={(e) => setNewTarget((prev) => ({ ...prev, title: e.target.value }))}
                placeholder={
                  newTarget.task_type === 'referral'
                    ? 'যেমন: আজকে ৩টি রেফার সম্পন্ন'
                    : 'যেমন: আজকে ৩টি জিমেইল কাজ'
                }
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-300 hover:text-white border border-emerald-200 dark:border-emerald-500/30 px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition"
            >
              <Plus className="w-4 h-4" /> টার্গেট লিস্টে যোগ করুন
            </button>
          </div>
        </form>

        {/* Configured Daily Targets List */}
        {dailyTargets.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-slate-300 dark:border-slate-800 rounded-2xl text-xs text-slate-500 font-bold">
            কোনো ডেইলি টার্গেট নেই। উপর থেকে নতুন টার্গেট যোগ করে Save করুন।
          </div>
        ) : (
          <div className="space-y-3">
            {dailyTargets.map((t) => {
              const meta = TASK_TYPE_META[t.task_type];
              return (
                <div
                  key={t.id}
                  className={`p-4 rounded-2xl border transition flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    t.active ? 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800' : 'bg-rose-50 dark:bg-rose-950/15 border-rose-200 dark:border-rose-500/30 opacity-75'
                  }`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">শিরোনাম</label>
                      <input
                        type="text"
                        value={t.title}
                        onChange={(e) => handleUpdateTarget(t.id, { title: e.target.value })}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white font-bold outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">কাজের ধরন</label>
                      <select
                        value={t.task_type}
                        onChange={(e) =>
                          handleUpdateTarget(t.id, {
                            task_type: e.target.value as DailyTargetTaskType,
                          })
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-emerald-500"
                      >
                        {(Object.keys(TASK_TYPE_META) as DailyTargetTaskType[]).map((key) => (
                          <option key={key} value={key}>
                            {TASK_TYPE_META[key].shortLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">প্রয়োজনীয় সংখ্যা</label>
                      <input
                        type="number"
                        min={1}
                        value={t.required_count}
                        onChange={(e) =>
                          handleUpdateTarget(t.id, {
                            required_count: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                          })
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white font-bold outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">বোনাস (৳)</label>
                      <input
                        type="number"
                        step="0.5"
                        min={0.5}
                        value={t.bonus_amount}
                        onChange={(e) =>
                          handleUpdateTarget(t.id, {
                            bonus_amount: Math.max(0.5, Number(e.target.value) || 0.5),
                          })
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400 font-black outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2.5 shrink-0">
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black border ${meta.badgeClass}`}>
                      {meta.shortLabel}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleUpdateTarget(t.id, { active: !t.active })}
                      className={`px-3 py-2 rounded-xl text-xs font-black border flex items-center gap-1 transition ${
                        t.active
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/25'
                          : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/25'
                      }`}
                    >
                      {t.active ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" /> ON
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3.5 h-3.5" /> OFF
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteTarget(t.id)}
                      title="টার্গেট ডিলিট করুন"
                      className="p-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white border border-rose-200 dark:border-rose-500/25 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 2: LUCKY SPIN CONTROLS */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm dark:shadow-xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Disc className="w-5 h-5 text-amber-500 dark:text-amber-400" />
              Lucky Spin Controls (লাকি স্পিন কন্ট্রোল)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Starter (স্টার্টার), Classic (ক্লাসিক), এবং Premium (প্রিমিয়াম) — প্রতিটি স্পিন কার্ডের দাম ও পুরস্কার আলাদাভাবে কন্ট্রোল করুন।
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeSpinConfig(DEFAULT_LUCKY_SPIN_CONFIG)}
              className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Default
            </button>
            <button
              type="button"
              onClick={() => onSaveSpinConfig(spinConfig)}
              disabled={savingSpin}
              className="bg-amber-600 hover:bg-amber-500 text-white font-bold py-2.5 px-5 rounded-xl shadow-lg shadow-amber-600/20 transition flex items-center gap-2 text-xs sm:text-sm active:scale-95 disabled:opacity-50"
            >
              {savingSpin ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {savingSpin ? 'Saving...' : 'Save Lucky Spin'}
            </button>
          </div>
        </div>

        {/* Global Enable & Notice */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-black text-slate-900 dark:text-white">সম্পূর্ণ Lucky Spin স্ট্যাটাস</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {spinConfig.enabled ? 'চালু আছে (ON)' : 'বন্ধ আছে (OFF)'}
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={spinConfig.enabled}
                onChange={(e) =>
                  onChangeSpinConfig({ ...spinConfig, enabled: e.target.checked })
                }
              />
              <div className="w-11 h-6 bg-rose-500/30 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500" />
            </label>
          </div>

          <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              নোটিশ (ঐচ্ছিক)
            </label>
            <input
              type="text"
              value={spinConfig.notice || ''}
              onChange={(e) =>
                onChangeSpinConfig({ ...spinConfig, notice: e.target.value })
              }
              placeholder="স্পিনের বার্তা (ঐচ্ছিক)..."
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 outline-none"
            />
          </div>
        </div>

        {/* Spin Mode Switcher: Manual Paid Card vs Free Daily Spin */}
        <div className="bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
              স্পিন মোড নির্বাচন করুন (Spin Mode Switch)
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              যে কোনো সময় ম্যানুয়াল (পেইড কার্ড) স্পিন অথবা ফ্রি ডেইলি স্পিন মোডে সুইচ করে Save Lucky Spin বাটনে ক্লিক করুন।
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onChangeSpinConfig({ ...spinConfig, mode: 'paid' })}
              className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
                spinConfig.mode !== 'free'
                  ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-500 text-slate-900 dark:text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 text-sm font-black text-slate-900 dark:text-white">
                  <CreditCard className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  ম্যানুয়াল স্পিন (Paid Card)
                </span>
                {spinConfig.mode !== 'free' && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500 text-white">
                    চালু
                  </span>
                )}
              </div>
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                ইউজাররা Starter / Classic / Premium স্পিন কার্ড কিনে স্পিন করবে।
              </p>
            </button>

            <button
              type="button"
              onClick={() => onChangeSpinConfig({ ...spinConfig, mode: 'free' })}
              className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
                spinConfig.mode === 'free'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 text-slate-900 dark:text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 text-sm font-black text-slate-900 dark:text-white">
                  <Gift className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ফ্রি স্পিন (Daily Free)
                </span>
                {spinConfig.mode === 'free' && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500 text-white">
                    চালু
                  </span>
                )}
              </div>
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                ইউজাররা কোনো টাকা ছাড়াই প্রতিদিন নির্দিষ্ট সংখ্যক ফ্রি স্পিন করতে পারবে।
              </p>
            </button>
          </div>
        </div>

        {spinConfig.mode === 'free' ? (
          <div className="space-y-5">
            {/* Free Daily Limit Control */}
            <div className="bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-black text-emerald-900 dark:text-emerald-300">
                  ডেইলি ফ্রি স্পিনের সংখ্যা (Daily Free Limit)
                </p>
                <p className="text-xs font-bold text-emerald-700/80 dark:text-emerald-400/80 mt-0.5">
                  প্রতিদিন রাত ১২টায় (BD Time) প্রতি ইউজারের ফ্রি স্পিন রিসেট হবে।
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {[1, 2, 3, 5].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      onChangeSpinConfig({ ...spinConfig, free_daily_limit: preset })
                    }
                    className={`px-3 py-2 rounded-xl text-xs font-black border transition cursor-pointer ${
                      spinConfig.free_daily_limit === preset
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {preset}টি
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={spinConfig.free_daily_limit}
                  onChange={(e) =>
                    onChangeSpinConfig({
                      ...spinConfig,
                      free_daily_limit: Math.max(1, Math.min(100, Math.floor(Number(e.target.value) || 1))),
                    })
                  }
                  className="w-20 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-500/40 focus:border-emerald-500 rounded-xl px-3 py-2 text-sm font-black text-emerald-700 dark:text-emerald-300 outline-none text-center"
                />
              </div>
            </div>

            {/* Free Spin Wheel Segments */}
            <div className="space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                ফ্রি স্পিন হুইল স্লটসমূহ ({freeSegments.length}টি)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {freeSegments.map((seg) => (
                  <div
                    key={seg.id}
                    className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center gap-2.5"
                  >
                    <input
                      type="color"
                      value={seg.color}
                      onChange={(e) => handleUpdateFreeSegment(seg.id, { color: e.target.value })}
                      className="w-8 h-8 rounded-lg bg-transparent border border-slate-300 dark:border-slate-700 cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      value={seg.label}
                      onChange={(e) => handleUpdateFreeSegment(seg.id, { label: e.target.value })}
                      placeholder="Label"
                      className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-bold outline-none"
                    />
                    <div className="w-20">
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={seg.reward}
                        onChange={(e) =>
                          handleUpdateFreeSegment(seg.id, { reward: Math.max(0, Number(e.target.value) || 0) })
                        }
                        title="পুরস্কার (৳)"
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-black outline-none"
                      />
                    </div>
                    <div className="w-16">
                      <input
                        type="number"
                        min={1}
                        value={seg.weight}
                        onChange={(e) =>
                          handleUpdateFreeSegment(seg.id, { weight: Math.max(1, Number(e.target.value) || 1) })
                        }
                        title="Chance Weight"
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1.5 text-xs text-amber-600 dark:text-amber-300 font-bold outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={freeSegments.length <= 2}
                      onClick={() => handleDeleteFreeSegment(seg.id)}
                      className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white disabled:opacity-30 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="bg-slate-50 dark:bg-slate-950/40 border border-dashed border-slate-300 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-2">
                <input
                  type="color"
                  value={newSeg.color}
                  onChange={(e) => setNewSeg((p) => ({ ...p, color: e.target.value }))}
                  className="w-8 h-8 rounded-lg bg-transparent border border-slate-300 dark:border-slate-700 cursor-pointer"
                />
                <input
                  type="text"
                  placeholder="নতুন স্লট (যেমন ৳2)"
                  value={newSeg.label}
                  onChange={(e) => setNewSeg((p) => ({ ...p, label: e.target.value }))}
                  className="flex-1 min-w-[140px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white outline-none"
                />
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  placeholder="টাকা (৳)"
                  value={newSeg.reward}
                  onChange={(e) => setNewSeg((p) => ({ ...p, reward: e.target.value }))}
                  className="w-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-bold outline-none"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Weight"
                  value={newSeg.weight}
                  onChange={(e) => setNewSeg((p) => ({ ...p, weight: e.target.value }))}
                  className="w-20 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-amber-600 dark:text-amber-300 font-bold outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddFreeSegment}
                  className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-300 hover:text-white border border-emerald-200 dark:border-emerald-500/30 text-xs font-bold flex items-center gap-1 transition"
                >
                  <Plus className="w-3.5 h-3.5" /> স্লট যোগ
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>

        {/* 3-Tier Switcher */}
        <div className="grid grid-cols-3 gap-3">
          {SPIN_TIER_ORDER.map((tKey) => {
            const tierItem = spinConfig.tiers[tKey];
            const isSelected = activeSpinTier === tKey;
            return (
              <button
                key={tKey}
                type="button"
                onClick={() => setActiveSpinTier(tKey)}
                className={`p-3.5 rounded-2xl border text-left transition ${
                  isSelected
                    ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-400 dark:border-amber-500/60 text-slate-900 dark:text-white'
                    : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-900 dark:text-white">
                    {tierItem.name} ({tierItem.subtitle})
                  </span>
                  <span
                    className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                      tierItem.enabled
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                        : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {tierItem.enabled ? 'ON' : 'OFF'}
                  </span>
                </div>
                <p className="text-xs font-bold text-amber-600 dark:text-amber-400 mt-1">
                  স্পিন মূল্য: ৳{tierItem.spin_price}
                </p>
              </button>
            );
          })}
        </div>

        {/* Selected Tier Settings */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
            <div>
              <p className="text-xs font-black text-slate-900 dark:text-white">
                {currentTierCfg.name} ({currentTierCfg.subtitle}) চালু
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                {currentTierCfg.enabled ? 'ইউজার পেজে দেখাবে' : 'ইউজার পেজ থেকে লুকানো থাকবে'}
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={currentTierCfg.enabled}
                onChange={(e) =>
                  handleUpdateTier(activeSpinTier, { enabled: e.target.checked })
                }
              />
              <div className="w-11 h-6 bg-rose-500/30 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500" />
            </label>
          </div>

          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              ক্যাটাগরির নাম
            </label>
            <input
              type="text"
              value={currentTierCfg.name}
              onChange={(e) =>
                handleUpdateTier(activeSpinTier, { name: e.target.value })
              }
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-amber-500 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-900 dark:text-white outline-none"
            />
          </div>

          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              প্রতি স্পিন মূল্য (৳) — ফ্রি নয়
            </label>
            <input
              type="number"
              min={1}
              value={currentTierCfg.spin_price}
              onChange={(e) =>
                handleUpdateTier(activeSpinTier, {
                  spin_price: Math.max(1, Number(e.target.value) || 1),
                })
              }
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-amber-500 rounded-lg px-3 py-1.5 text-sm font-black text-amber-600 dark:text-amber-400 outline-none"
            />
          </div>
        </div>

        {/* Wheel Segments for Selected Tier */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {currentTierCfg.name} ({currentTierCfg.subtitle}) হুইল স্লটসমূহ ({currentTierCfg.segments.length}টি)
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {currentTierCfg.segments.map((seg) => (
              <div
                key={seg.id}
                className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center gap-2.5"
              >
                <input
                  type="color"
                  value={seg.color}
                  onChange={(e) => handleUpdateSegment(seg.id, { color: e.target.value })}
                  className="w-8 h-8 rounded-lg bg-transparent border border-slate-300 dark:border-slate-700 cursor-pointer shrink-0"
                />
                <input
                  type="text"
                  value={seg.label}
                  onChange={(e) => handleUpdateSegment(seg.id, { label: e.target.value })}
                  placeholder="Label"
                  className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-bold outline-none"
                />
                <div className="w-20">
                  <input
                    type="number"
                    min={0}
                    value={seg.reward}
                    onChange={(e) =>
                      handleUpdateSegment(seg.id, { reward: Math.max(0, Number(e.target.value) || 0) })
                    }
                    title="পুরস্কার (৳)"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-black outline-none"
                  />
                </div>
                <div className="w-16">
                  <input
                    type="number"
                    min={1}
                    value={seg.weight}
                    onChange={(e) =>
                      handleUpdateSegment(seg.id, { weight: Math.max(1, Number(e.target.value) || 1) })
                    }
                    title="Chance Weight"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1.5 text-xs text-amber-600 dark:text-amber-300 font-bold outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={currentTierCfg.segments.length <= 2}
                  onClick={() => handleDeleteSegment(seg.id)}
                  className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white disabled:opacity-30 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Add new segment */}
          <div className="bg-slate-50 dark:bg-slate-950/40 border border-dashed border-slate-300 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-2">
            <input
              type="color"
              value={newSeg.color}
              onChange={(e) => setNewSeg((p) => ({ ...p, color: e.target.value }))}
              className="w-8 h-8 rounded-lg bg-transparent border border-slate-300 dark:border-slate-700 cursor-pointer"
            />
            <input
              type="text"
              placeholder="নতুন স্লট (যেমন ৳30)"
              value={newSeg.label}
              onChange={(e) => setNewSeg((p) => ({ ...p, label: e.target.value }))}
              className="flex-1 min-w-[140px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white outline-none"
            />
            <input
              type="number"
              min={0}
              placeholder="টাকা (৳)"
              value={newSeg.reward}
              onChange={(e) => setNewSeg((p) => ({ ...p, reward: e.target.value }))}
              className="w-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-bold outline-none"
            />
            <input
              type="number"
              min={1}
              placeholder="Weight"
              value={newSeg.weight}
              onChange={(e) => setNewSeg((p) => ({ ...p, weight: e.target.value }))}
              className="w-20 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-amber-600 dark:text-amber-300 font-bold outline-none"
            />
            <button
              type="button"
              onClick={handleAddSegment}
              className="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-600/20 hover:bg-amber-600 text-amber-700 dark:text-amber-300 hover:text-white border border-amber-200 dark:border-amber-500/30 text-xs font-bold flex items-center gap-1 transition"
            >
              <Plus className="w-3.5 h-3.5" /> স্লট যোগ
            </button>
          </div>
        </div>
          </>
        )}
      </div>
    </div>
  );
}
