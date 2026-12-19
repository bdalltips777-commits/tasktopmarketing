import React, { useEffect, useMemo, useState } from 'react';
import {
  Send,
  Save,
  Loader2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Bell,
  Users,
  Shield,
  Search,
  Power,
} from 'lucide-react';
import {
  TelegramEventAudience,
  TelegramSettingsConfig,
  TELEGRAM_EVENT_CATALOG,
  DEFAULT_TELEGRAM_CONFIG,
  loadTelegramConfig,
  saveTelegramConfig,
} from '../lib/telegramConfig';

type FeedbackBanner = {
  type: 'success' | 'error';
  message: string;
};

export default function TelegramAdminPanel() {
  const [config, setConfig] = useState<TelegramSettingsConfig>(DEFAULT_TELEGRAM_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [audienceTab, setAudienceTab] = useState<TelegramEventAudience>('admin');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchSettings = async () => {
    setLoading(true);
    setFeedback(null);
    const res = await loadTelegramConfig();
    setConfig(res.config);
    setTableMissing(res.tableMissing);
    setHasUnsavedChanges(false);
    if (res.error && !res.tableMissing) {
      setFeedback({ type: 'error', message: `সেটিংস লোড করতে সমস্যা হয়েছে: ${res.error}` });
    }
    setLoading(false);
  };

  useEffect(() => {
    void fetchSettings();
  }, []);

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 5500);
  };

  const updateConfig = (updater: (prev: TelegramSettingsConfig) => TelegramSettingsConfig) => {
    setConfig((prev) => updater(prev));
    setHasUnsavedChanges(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    const res = await saveTelegramConfig(config);
    setSaving(false);

    if (res.success) {
      setTableMissing(false);
      setHasUnsavedChanges(false);
      showFeedback('success', 'টেলিগ্রাম মেসেজ সেটিংস সফলভাবে সেভ হয়েছে!');
    } else {
      if (res.tableMissing) setTableMissing(true);
      showFeedback(
        'error',
        res.tableMissing
          ? 'Supabase-এ telegram_settings টেবিল পাওয়া যায়নি। আগে SUPABASE_TELEGRAM_SETTINGS.sql রান করুন।'
          : `সেভ করতে সমস্যা হয়েছে: ${res.error || 'Unknown error'}`
      );
    }
  };

  const handleToggleEvent = (eventKey: string) => {
    updateConfig((prev) => ({
      ...prev,
      events: {
        ...prev.events,
        [eventKey]: !(prev.events[eventKey] !== false),
      },
    }));
  };

  const handleBulkToggleAudience = (enabled: boolean) => {
    updateConfig((prev) => {
      const nextEvents = { ...prev.events };
      for (const meta of TELEGRAM_EVENT_CATALOG) {
        if (meta.audience === audienceTab) {
          nextEvents[meta.key] = enabled;
        }
      }
      return { ...prev, events: nextEvents };
    });
  };

  const stats = useMemo(() => {
    const adminMeta = TELEGRAM_EVENT_CATALOG.filter((e) => e.audience === 'admin');
    const userMeta = TELEGRAM_EVENT_CATALOG.filter((e) => e.audience === 'user');
    const adminEnabled = adminMeta.filter((e) => config.events[e.key] !== false).length;
    const userEnabled = userMeta.filter((e) => config.events[e.key] !== false).length;
    return {
      adminEnabled,
      adminTotal: adminMeta.length,
      userEnabled,
      userTotal: userMeta.length,
    };
  }, [config]);

  const groupedEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const items = TELEGRAM_EVENT_CATALOG.filter((meta) => {
      if (meta.audience !== audienceTab) return false;
      if (!q) return true;
      return (
        meta.label.toLowerCase().includes(q) ||
        meta.description.toLowerCase().includes(q) ||
        meta.key.toLowerCase().includes(q) ||
        meta.group.toLowerCase().includes(q)
      );
    });

    const groups: Record<string, typeof items> = {};
    for (const item of items) {
      if (!groups[item.group]) groups[item.group] = [];
      groups[item.group].push(item);
    }
    return Object.entries(groups);
  }, [audienceTab, searchQuery]);

  if (loading) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-slate-400">
        <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
        <p className="text-sm font-medium">টেলিগ্রাম সেটিংস লোড হচ্ছে...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header & Master Control */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
                <Send className="w-4 h-4" />
              </div>
              Telegram Notification Control
            </h2>
            <p className="text-sm text-slate-400">
              প্রয়োজনীয় টেলিগ্রাম মেসেজ চালু রাখুন এবং অপ্রয়োজনীয় মেসেজ এখান থেকে বন্ধ করুন।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void fetchSettings()}
              disabled={loading || saving}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition border border-slate-700 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              রিফ্রেশ
            </button>

            <button
              type="button"
              onClick={() => updateConfig((prev) => ({ ...prev, enabled: !prev.enabled }))}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition border cursor-pointer ${
                config.enabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/20'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-300 hover:bg-rose-500/20'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {config.enabled ? 'সিস্টেম চালু (ON)' : 'সিস্টেম বন্ধ (OFF)'}
            </button>

            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition shadow-lg cursor-pointer ${
                hasUnsavedChanges
                  ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 shadow-sky-500/20'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-500/20'
              } disabled:opacity-60`}
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              {saving ? 'সেভ হচ্ছে...' : hasUnsavedChanges ? 'পরিবর্তন সেভ করুন*' : 'সেটিংস সেভ করুন'}
            </button>
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] text-slate-400 font-semibold">এডমিন অ্যালার্ট চালু</p>
              <p className="text-base font-black text-white">
                {stats.adminEnabled} <span className="text-slate-500 text-xs font-semibold">/ {stats.adminTotal}</span>
              </p>
            </div>
          </div>

          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] text-slate-400 font-semibold">ইউজার বট অ্যালার্ট চালু</p>
              <p className="text-base font-black text-white">
                {stats.userEnabled} <span className="text-slate-500 text-xs font-semibold">/ {stats.userTotal}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Missing Table Warning */}
        {tableMissing && (
          <div className="mt-4 bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-200 space-y-1">
              <p className="font-bold">
                Supabase-এ <code className="bg-amber-500/20 px-1.5 py-0.5 rounded">telegram_settings</code> টেবিল তৈরি করা হয়নি।
              </p>
              <p className="text-amber-200/80">
                অনুগ্রহ করে Supabase SQL Editor-এ <code className="bg-amber-500/20 px-1.5 py-0.5 rounded">SUPABASE_TELEGRAM_SETTINGS.sql</code> রান করুন।
              </p>
            </div>
          </div>
        )}

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`mt-4 rounded-xl p-3.5 flex items-center gap-2.5 text-xs font-bold border ${
              feedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}
      </div>

      {/* Event ON/OFF Control */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Bell className="w-5 h-5 text-emerald-400" />
              মেসেজ চালু / বন্ধ করুন
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              যেসব মেসেজ প্রয়োজন সেগুলো চালু রাখুন এবং অপ্রয়োজনীয় মেসেজ বন্ধ করে দিন।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleBulkToggleAudience(true)}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-bold cursor-pointer"
            >
              সব চালু করুন
            </button>
            <button
              type="button"
              onClick={() => handleBulkToggleAudience(false)}
              className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-bold cursor-pointer"
            >
              সব বন্ধ করুন
            </button>
          </div>
        </div>

        {/* Audience Switcher + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex bg-slate-950 p-1 rounded-xl border border-slate-800 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setAudienceTab('admin')}
              className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                audienceTab === 'admin'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              এডমিন অ্যালার্ট ({stats.adminEnabled}/{stats.adminTotal})
            </button>
            <button
              type="button"
              onClick={() => setAudienceTab('user')}
              className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                audienceTab === 'user'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              ইউজার বট অ্যালার্ট ({stats.userEnabled}/{stats.userTotal})
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="মেসেজ খুঁজুন (যেমন: spin, withdraw)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        {/* Grouped Event Rows */}
        <div className="space-y-5">
          {groupedEvents.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 bg-slate-950/40 rounded-xl border border-slate-800/70">
              কোনো মেসেজ ইভেন্ট পাওয়া যায়নি।
            </div>
          ) : (
            groupedEvents.map(([groupName, items]) => (
              <div key={groupName} className="space-y-2.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 px-1">
                  {groupName}
                </h4>

                <div className="grid grid-cols-1 gap-2.5">
                  {items.map((meta) => {
                    const isEnabled = config.events[meta.key] !== false;

                    return (
                      <div
                        key={meta.key}
                        className={`rounded-xl border p-4 transition flex items-center justify-between gap-4 ${
                          isEnabled
                            ? 'bg-slate-950/60 border-slate-800'
                            : 'bg-slate-950/25 border-slate-800/50 opacity-65'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-white">{meta.label}</span>
                            <code className="text-[10px] font-mono text-slate-500 bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded">
                              {meta.key}
                            </code>
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5">{meta.description}</p>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span
                            className={`text-[11px] font-bold ${
                              isEnabled ? 'text-emerald-400' : 'text-slate-500'
                            }`}
                          >
                            {isEnabled ? 'চালু' : 'বন্ধ'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleEvent(meta.key)}
                            aria-label={`${meta.label} toggle`}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                              isEnabled ? 'bg-emerald-500' : 'bg-slate-700'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                                isEnabled ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
