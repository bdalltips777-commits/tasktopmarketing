import React, { useEffect, useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Download, X, Share } from 'lucide-react';

const DISMISS_STORAGE_KEY = 'ttm_pwa_prompt_dismissed_at';
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days cooldown after user dismisses

export const PWAInstallPrompt: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [visible, setVisible] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (isInstalled) {
      setVisible(false);
      return;
    }

    if (!isInstallable && !isIOS) {
      return;
    }

    // Check cooldown so the popup only appears occasionally
    try {
      const lastDismissed = localStorage.getItem(DISMISS_STORAGE_KEY);
      if (lastDismissed) {
        const elapsed = Date.now() - Number(lastDismissed);
        if (!isNaN(elapsed) && elapsed < COOLDOWN_MS) {
          return;
        }
      }
    } catch {
      // ignore storage errors
    }

    // Gentle delay so it doesn't interrupt initial page paint
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, 4500);

    return () => window.clearTimeout(timer);
  }, [isInstallable, isInstalled, isIOS]);

  const handleDismiss = () => {
    setVisible(false);
    setShowIOSGuide(false);
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        setVisible(false);
      } else {
        handleDismiss();
      }
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  if (isInstalled || (!visible && !showIOSGuide)) {
    return null;
  }

  return (
    <>
      {visible && !showIOSGuide && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 z-50 flex justify-end pointer-events-none animate-in fade-in slide-in-from-bottom-4 duration-300">
          <div className="pointer-events-auto w-full sm:w-80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 shadow-2xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/assets/aistudio/Screenshot_2026-11-14-07-47-39-96_40deb401b9ffe8e1df2f1cc5ba480b12_9ab8eee9.jpg"
                alt="Task Top Marketing"
                className="w-10 h-10 rounded-xl object-cover shrink-0 border border-amber-400/30"
              />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">Task Top Marketing</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">অ্যাপ হিসেবে ইনস্টল করুন</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleInstallClick}
                className="bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold px-3 py-1.5 rounded-xl transition active:scale-95 flex items-center gap-1 shadow-md shadow-indigo-600/20"
              >
                <Download className="w-3.5 h-3.5" />
                Install
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Dismiss"
                className="p-1.5 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/assets/aistudio/Screenshot_2026-11-14-07-47-39-96_40deb401b9ffe8e1df2f1cc5ba480b12_9ab8eee9.jpg"
                  alt="Task Top"
                  className="w-8 h-8 rounded-lg object-cover border border-amber-400/30"
                />
                <h3 className="text-sm font-black text-slate-900 dark:text-white">Task Top Marketing</h3>
              </div>
              <button
                type="button"
                onClick={handleDismiss}
                className="p-1 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              iPhone / iPad-এ ইনস্টল করতে নিচের ধাপ অনুসরণ করুন:<br />
              ১. ব্রাউজারের <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-bold"><Share className="w-3 h-3" /> Share</span> বাটনে চাপুন।<br />
              ২. নিচে স্ক্রল করে <strong className="text-slate-900 dark:text-white">Add to Home Screen</strong> সিলেক্ট করুন।
            </p>
            <button
              type="button"
              onClick={handleDismiss}
              className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-200 text-xs font-bold transition"
            >
              বন্ধ করুন
            </button>
          </div>
        </div>
      )}
    </>
  );
};
