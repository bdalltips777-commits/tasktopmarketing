import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Users,
  Megaphone,
  ExternalLink,
  CheckCircle2,
  Loader2,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export interface MandatoryChannel {
  id: string;
  title: string;
  channel_username: string;
  invite_link: string;
  icon_type: 'channel' | 'group' | string;
  is_active: boolean;
}

interface VerifyMembershipResponse {
  ok?: boolean;
  joined_all?: boolean;
  unjoined?: MandatoryChannel[];
  channels?: MandatoryChannel[];
  error?: string;
}

function getSafeExternalUrl(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function openChannelLink(rawUrl: string) {
  const safeUrl = getSafeExternalUrl(rawUrl);
  if (!safeUrl) return;

  const isTelegramUrl = /^https?:\/\/(t\.me|telegram\.me)\//i.test(safeUrl);
  const webApp = window.Telegram?.WebApp;

  try {
    if (isTelegramUrl && typeof webApp?.openTelegramLink === 'function') {
      webApp.openTelegramLink(safeUrl);
      return;
    }
    if (typeof webApp?.openLink === 'function') {
      webApp.openLink(safeUrl);
      return;
    }
  } catch {
    // Fallback below
  }

  const linkEl = document.createElement('a');
  linkEl.href = safeUrl;
  linkEl.target = '_blank';
  linkEl.rel = 'noopener noreferrer';
  document.body.appendChild(linkEl);
  linkEl.click();
  document.body.removeChild(linkEl);
}

export default function MandatoryJoinModal() {
  const { profile, isAdmin, loading: authLoading } = useAuth();
  const [channels, setChannels] = useState<MandatoryChannel[]>([]);
  const [unjoinedIds, setUnjoinedIds] = useState<Set<string>>(new Set());
  const [isLocked, setIsLocked] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [unlockedToast, setUnlockedToast] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const checkingRef = useRef(false);

  const shouldEnforce = useMemo(() => {
    if (authLoading || !profile || isAdmin) return false;
    const isTelegramProvider = String(profile.authProvider || '').trim().toLowerCase() === 'telegram';
    const hasTelegramId = String(profile.telegramId || '').trim().length > 0;
    return isTelegramProvider && hasTelegramId;
  }, [authLoading, profile, isAdmin]);

  const telegramId = String(profile?.telegramId || '').trim();

  const checkMembership = useCallback(
    async (isManualClick = false) => {
      if (!shouldEnforce || !telegramId || checkingRef.current) return;
      checkingRef.current = true;
      if (isManualClick) {
        setVerifying(true);
        setErrorMsg(null);
      }

      try {
        const { data, error } = await supabase.functions.invoke<VerifyMembershipResponse>(
          'verify-membership',
          {
            body: { telegram_id: telegramId },
          }
        );

        if (error) {
          console.warn('verify-membership error:', error.message);
          if (isManualClick) {
            setErrorMsg('ভেরিফাই করতে সমস্যা হয়েছে। ইন্টারনেট চেক করে আবার চেষ্টা করুন।');
          }
          return;
        }

        if (!data || data.ok === false) {
          if (isManualClick) {
            setErrorMsg(
              data?.error || 'মেম্বারশিপ যাচাই করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
            );
          }
          return;
        }

        const unjoinedList = Array.isArray(data.unjoined) ? data.unjoined : [];
        const allChannelsList =
          Array.isArray(data.channels) && data.channels.length > 0
            ? data.channels
            : unjoinedList;

        setChannels(allChannelsList);
        setUnjoinedIds(new Set(unjoinedList.map((c) => String(c.id))));

        if (data.joined_all === false) {
          setIsLocked(true);
          if (isManualClick) {
            const missingNames = unjoinedList.map((c) => c.title).filter(Boolean).join(', ');
            setErrorMsg(
              missingNames
                ? `আপনি এখনো এই চ্যানেলগুলোতে জয়েন করেননি: ${missingNames}`
                : 'আপনি এখনো সবগুলো বাধ্যতামূলক চ্যানেলে জয়েন করেননি!'
            );
          }
        } else {
          const wasLocked = isLocked;
          setErrorMsg(null);
          if (wasLocked && isManualClick) {
            setUnlockedToast(true);
            setTimeout(() => {
              setIsLocked(false);
              setUnlockedToast(false);
            }, 650);
          } else {
            setIsLocked(false);
          }
        }
      } catch (err: any) {
        console.warn('verify-membership exception:', err?.message || err);
        if (isManualClick) {
          setErrorMsg('সার্ভারের সাথে সংযোগ করা যায়নি। আবার চেষ্টা করুন।');
        }
      } finally {
        checkingRef.current = false;
        if (isManualClick) {
          setVerifying(false);
        }
      }
    },
    [shouldEnforce, telegramId, isLocked]
  );

  // Automatic check on app load
  useEffect(() => {
    if (!shouldEnforce) {
      setIsLocked(false);
      setChannels([]);
      setUnjoinedIds(new Set());
      setErrorMsg(null);
      return;
    }

    void checkMembership(false);

    // Re-check when returning to the Telegram Mini App (handles leave/rejoin immediately)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkMembership(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [shouldEnforce, telegramId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lock background page scroll while gate modal is active
  useEffect(() => {
    if (!isLocked) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isLocked]);

  if (!shouldEnforce || !isLocked) {
    return null;
  }

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md transition-opacity duration-300 ${
        unlockedToast ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="mandatory-join-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 fade-in duration-300">
        {/* Top Accent Strip */}
        <div className="h-1.5 w-full bg-gradient-to-r from-sky-500 via-blue-500 to-emerald-500" />

        <div className="p-6 space-y-5 max-h-[88vh] overflow-y-auto">
          {/* Header Badge & Title */}
          <div className="text-center space-y-3">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-sky-500/15 dark:bg-sky-500/20 border border-sky-500/30 flex items-center justify-center shadow-lg shadow-sky-500/10">
              {unlockedToast ? (
                <ShieldCheck className="w-8 h-8 text-emerald-500" />
              ) : (
                <Send className="w-7 h-7 text-sky-500 dark:text-sky-400 -ml-0.5 mt-0.5" />
              )}
            </div>

            <div className="space-y-1.5">
              <h2
                id="mandatory-join-title"
                className="text-xl font-black text-slate-900 dark:text-white tracking-tight"
              >
                বাধ্যতামূলক চ্যানেল জয়েন
              </h2>
              <p className="text-xs sm:text-[13px] font-medium text-slate-600 dark:text-slate-400 leading-relaxed">
                বট ব্যবহার ও ইনকাম করতে নিচের চ্যানেলগুলোতে সবসময় জয়েন থাকতে হবে। লিভ নিলে বা জয়েন না থাকলে পুরো বট লক থাকবে।
              </p>
            </div>
          </div>

          {/* Channel List */}
          <div className="space-y-2.5">
            {channels.map((channel) => {
              const isGroup = String(channel.icon_type || '').toLowerCase() === 'group';
              const isUnjoined = unjoinedIds.has(String(channel.id));

              return (
                <div
                  key={channel.id}
                  className={`flex items-center gap-3 p-3.5 rounded-2xl border transition ${
                    isUnjoined
                      ? 'bg-slate-50 dark:bg-slate-950/70 border-sky-200 dark:border-sky-500/30'
                      : 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isUnjoined
                        ? isGroup
                          ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                          : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                        : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {!isUnjoined ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : isGroup ? (
                      <Users className="w-5 h-5" />
                    ) : (
                      <Megaphone className="w-5 h-5" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {channel.title}
                    </p>
                    <p
                      className={`text-[11px] font-semibold ${
                        isUnjoined
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {isUnjoined ? 'এখনো জয়েন করেননি' : 'জয়েন করা হয়েছে'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openChannelLink(channel.invite_link)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1 shrink-0 transition cursor-pointer ${
                      isUnjoined
                        ? 'bg-sky-500 hover:bg-sky-600 text-white shadow-sm shadow-sky-500/25'
                        : 'bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    জয়েন করুন
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Error Toast / Feedback Banner */}
          {errorMsg && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 p-3.5 flex items-start gap-2.5 text-rose-700 dark:text-rose-300 animate-in fade-in slide-in-from-top-1 duration-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="text-xs font-bold leading-relaxed">{errorMsg}</p>
            </div>
          )}

          {/* Success Unlock Feedback */}
          {unlockedToast && (
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 p-3.5 flex items-center justify-center gap-2 text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <p className="text-xs font-black">ভেরিফিকেশন সফল! অ্যাপ আনলক হচ্ছে...</p>
            </div>
          )}

          {/* Verify Button */}
          <button
            type="button"
            onClick={() => void checkMembership(true)}
            disabled={verifying || unlockedToast}
            className="w-full py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition disabled:opacity-65 cursor-pointer"
          >
            {verifying ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                যাচাই করা হচ্ছে...
              </>
            ) : (
              <>✔ সব জয়েন করেছি, ভেরিফাই করুন</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
