import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Megaphone,
  Users,
  Plus,
  Trash2,
  Loader2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  ExternalLink,
  AlertTriangle,
  Radio,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { MandatoryChannel } from './MandatoryJoinModal';

type BannerFeedback = {
  type: 'success' | 'error';
  message: string;
};

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export default function MandatoryChannelsAdminPanel() {
  const [channels, setChannels] = useState<MandatoryChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actioningId, setActioningId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<BannerFeedback | null>(null);

  const [title, setTitle] = useState('');
  const [channelUsername, setChannelUsername] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [iconType, setIconType] = useState<'channel' | 'group'>('channel');

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  };

  const fetchChannels = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('mandatory_channels')
        .select('id, title, channel_username, invite_link, icon_type, is_active')
        .order('id', { ascending: true });

      if (error) {
        showFeedback('error', `চ্যানেল লোড করতে সমস্যা হয়েছে: ${error.message}`);
        return;
      }

      setChannels((data || []) as MandatoryChannel[]);
    } catch (err: any) {
      showFeedback('error', err?.message || 'চ্যানেল লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchChannels();
  }, [fetchChannels]);

  const stats = useMemo(() => {
    const active = channels.filter((c) => Boolean(c.is_active)).length;
    return {
      total: channels.length,
      active,
      inactive: channels.length - active,
    };
  }, [channels]);

  const handleAddChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanUsername = channelUsername.trim();
    const cleanInviteLink = inviteLink.trim();

    if (!cleanTitle || !cleanUsername || !cleanInviteLink) {
      showFeedback('error', 'সবগুলো তথ্য (Title, Channel Username, Invite Link) পূরণ করুন।');
      return;
    }

    if (!isValidHttpUrl(cleanInviteLink)) {
      showFeedback('error', 'সঠিক Invite Link দিন (যেমন: https://t.me/yourchannel)।');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase
        .from('mandatory_channels')
        .insert({
          title: cleanTitle,
          channel_username: cleanUsername,
          invite_link: cleanInviteLink,
          icon_type: iconType,
          is_active: true,
        })
        .select('id, title, channel_username, invite_link, icon_type, is_active')
        .single();

      if (error) {
        showFeedback('error', `চ্যানেল যোগ করা যায়নি: ${error.message}`);
        return;
      }

      if (data) {
        setChannels((prev) => [...prev, data as MandatoryChannel]);
      } else {
        await fetchChannels();
      }

      setTitle('');
      setChannelUsername('');
      setInviteLink('');
      setIconType('channel');
      showFeedback('success', 'নতুন বাধ্যতামূলক চ্যানেল সফলভাবে যোগ হয়েছে!');
    } catch (err: any) {
      showFeedback('error', err?.message || 'অপ্রত্যাশিত ত্রুটি ঘটেছে।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (channel: MandatoryChannel) => {
    const nextValue = !channel.is_active;
    setActioningId(channel.id);
    try {
      const { error } = await supabase
        .from('mandatory_channels')
        .update({ is_active: nextValue })
        .eq('id', channel.id);

      if (error) {
        showFeedback('error', `স্ট্যাটাস পরিবর্তন করা যায়নি: ${error.message}`);
        return;
      }

      setChannels((prev) =>
        prev.map((c) => (c.id === channel.id ? { ...c, is_active: nextValue } : c))
      );
      showFeedback(
        'success',
        nextValue
          ? `"${channel.title}" চালু (Active) করা হয়েছে।`
          : `"${channel.title}" বন্ধ (Inactive) করা হয়েছে।`
      );
    } catch (err: any) {
      showFeedback('error', err?.message || 'স্ট্যাটাস আপডেট করা যায়নি।');
    } finally {
      setActioningId(null);
    }
  };

  const handleDeleteChannel = async (channel: MandatoryChannel) => {
    setActioningId(channel.id);
    try {
      const { error } = await supabase
        .from('mandatory_channels')
        .delete()
        .eq('id', channel.id);

      if (error) {
        showFeedback('error', `চ্যানেল ডিলিট করা যায়নি: ${error.message}`);
        return;
      }

      setChannels((prev) => prev.filter((c) => c.id !== channel.id));
      setConfirmDeleteId(null);
      showFeedback('success', `"${channel.title}" সফলভাবে মুছে ফেলা হয়েছে।`);
    } catch (err: any) {
      showFeedback('error', err?.message || 'ডিলিট করতে সমস্যা হয়েছে।');
    } finally {
      setActioningId(null);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header & Summary */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
                <Radio className="w-4 h-4" />
              </div>
              Mandatory Channels (Force Subscribe)
            </h2>
            <p className="text-sm text-slate-400">
              টেলিগ্রাম মিনি অ্যাপ ব্যবহারকারীদের জন্য বাধ্যতামূলক চ্যানেল ও গ্রুপ যোগ, চালু/বন্ধ বা ডিলিট করুন।
            </p>
          </div>

          <button
            type="button"
            onClick={() => void fetchChannels()}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition border border-slate-700 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            রিফ্রেশ
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5">
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5">
            <p className="text-[11px] font-semibold text-slate-400">মোট চ্যানেল</p>
            <p className="text-lg font-black text-white mt-0.5">{stats.total}</p>
          </div>
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5">
            <p className="text-[11px] font-semibold text-slate-400">চালু (Active)</p>
            <p className="text-lg font-black text-emerald-400 mt-0.5">{stats.active}</p>
          </div>
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5">
            <p className="text-[11px] font-semibold text-slate-400">বন্ধ (Inactive)</p>
            <p className="text-lg font-black text-slate-400 mt-0.5">{stats.inactive}</p>
          </div>
        </div>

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

      {/* Add New Channel Form */}
      <form
        onSubmit={handleAddChannel}
        className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4"
      >
        <h3 className="text-base font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
          <Plus className="w-4 h-4 text-sky-400" />
          নতুন চ্যানেল বা গ্রুপ যোগ করুন
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1.5">
              চ্যানেল / গ্রুপের নাম (Title)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="যেমন: Task Top Official Channel"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1.5">
              Username বা Channel ID
            </label>
            <input
              type="text"
              value={channelUsername}
              onChange={(e) => setChannelUsername(e.target.value)}
              placeholder="@tasktopmarketing অথবা -1001234567890"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 font-mono focus:outline-none focus:border-sky-500"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1.5">
              Invite Link
            </label>
            <input
              type="url"
              value={inviteLink}
              onChange={(e) => setInviteLink(e.target.value)}
              placeholder="https://t.me/tasktopmarketing"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 font-mono focus:outline-none focus:border-sky-500"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1.5">
              ধরন (Icon Type)
            </label>
            <select
              value={iconType}
              onChange={(e) => setIconType(e.target.value === 'group' ? 'group' : 'channel')}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-sky-500"
            >
              <option value="channel">Channel (চ্যানেল)</option>
              <option value="group">Group (গ্রুপ)</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs flex items-center gap-2 transition shadow-lg shadow-sky-500/20 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {submitting ? 'যোগ হচ্ছে...' : 'চ্যানেল যোগ করুন'}
          </button>
        </div>
      </form>

      {/* Channel List */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <h3 className="text-base font-bold text-white border-b border-slate-800 pb-3">
          বর্তমান চ্যানেল তালিকা ({channels.length})
        </h3>

        {loading ? (
          <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
            <p className="text-xs font-medium">চ্যানেল তালিকা লোড হচ্ছে...</p>
          </div>
        ) : channels.length === 0 ? (
          <div className="py-10 text-center bg-slate-950/40 border border-slate-800/70 rounded-xl space-y-1.5">
            <AlertTriangle className="w-6 h-6 text-slate-500 mx-auto" />
            <p className="text-sm font-bold text-slate-400">এখনো কোনো বাধ্যতামূলক চ্যানেল যোগ করা হয়নি।</p>
            <p className="text-xs text-slate-500">উপরের ফর্ম ব্যবহার করে আপনার চ্যানেল বা গ্রুপ যুক্ত করুন।</p>
          </div>
        ) : (
          <div className="space-y-3">
            {channels.map((channel) => {
              const isGroup = String(channel.icon_type || '').toLowerCase() === 'group';
              const isBusy = actioningId === channel.id;
              const isConfirmingDelete = confirmDeleteId === channel.id;
              const safeHref = isValidHttpUrl(channel.invite_link) ? channel.invite_link : '#';

              return (
                <div
                  key={channel.id}
                  className={`rounded-xl border p-4 transition flex flex-col md:flex-row md:items-center md:justify-between gap-4 ${
                    channel.is_active
                      ? 'bg-slate-950/60 border-slate-800'
                      : 'bg-slate-950/25 border-slate-800/50 opacity-70'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isGroup
                          ? 'bg-indigo-500/15 text-indigo-400 border border-indigo-500/25'
                          : 'bg-sky-500/15 text-sky-400 border border-sky-500/25'
                      }`}
                    >
                      {isGroup ? <Users className="w-5 h-5" /> : <Megaphone className="w-5 h-5" />}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white truncate">
                          {channel.title}
                        </span>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                          {isGroup ? 'Group' : 'Channel'}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-slate-400 truncate">
                        {channel.channel_username}
                      </p>
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:text-sky-300 break-all"
                      >
                        {channel.invite_link}
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 md:justify-end shrink-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-bold ${
                          channel.is_active ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        {channel.is_active ? 'Active' : 'Inactive'}
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleActive(channel)}
                        aria-label={`${channel.title} active toggle`}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-50 ${
                          channel.is_active ? 'bg-emerald-500' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                            channel.is_active ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteChannel(channel)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : 'নিশ্চিত মুছুন'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold cursor-pointer"
                        >
                          বাতিল
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(channel.id)}
                        className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-400 transition cursor-pointer disabled:opacity-50"
                        title="চ্যানেল ডিলিট করুন"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
