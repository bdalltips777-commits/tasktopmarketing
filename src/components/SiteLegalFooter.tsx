import React, { useEffect, useState } from 'react';
import { ShieldCheck, FileText, AlertTriangle, X } from 'lucide-react';
import { AutoBanConfig, DEFAULT_AUTO_BAN_CONFIG, loadAutoBanConfig } from '../lib/autoBanConfig';

interface SiteLegalFooterProps {
  showCopyright?: boolean;
  className?: string;
}

export default function SiteLegalFooter({
  showCopyright = true,
  className = '',
}: SiteLegalFooterProps) {
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [autoBanConfig, setAutoBanConfig] = useState<AutoBanConfig>(DEFAULT_AUTO_BAN_CONFIG);

  useEffect(() => {
    if (!showTermsModal) return;
    loadAutoBanConfig()
      .then((cfg) => setAutoBanConfig(cfg))
      .catch(() => {});
  }, [showTermsModal]);

  return (
    <>
      <footer
        className={`w-full pt-5 pb-4 border-t border-slate-200 dark:border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-bold text-slate-500 dark:text-slate-400 ${className}`}
      >
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setShowTermsModal(true)}
            className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition underline-offset-4 hover:underline"
          >
            <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            Terms &amp; Conditions (শর্তাবলী)
          </button>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <button
            type="button"
            onClick={() => setShowPrivacyModal(true)}
            className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition underline-offset-4 hover:underline"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Privacy Policy (গোপনীয়তা নীতি)
          </button>
        </div>

        {showCopyright && (
          <p className="text-[11px] font-bold text-slate-500 text-center sm:text-right">
            © 2026 Task Top Marketing. All Rights Reserved.
          </p>
        )}
      </footer>

      {/* Terms & Conditions Modal */}
      {showTermsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2rem] p-6 sm:p-8 max-w-xl w-full shadow-2xl space-y-5 relative overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <h3 className="text-lg sm:text-2xl font-black text-indigo-600 dark:text-indigo-400 flex items-center gap-2">
                <FileText className="w-5 h-5 shrink-0" />
                Terms &amp; Conditions (শর্তাবলী)
              </h3>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-bold leading-relaxed max-h-[62vh] overflow-y-auto pr-2">
              <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-2xl p-4 space-y-1.5">
                <p className="text-rose-600 dark:text-rose-400 font-black flex items-center gap-1.5 text-xs sm:text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  গুরুত্বপূর্ণ সতর্কতা (একাউন্ট রেটিং ও অটো-সাসপেন্ড):
                </p>
                <p className="text-rose-800 dark:text-rose-200/90 text-xs leading-relaxed">
                  কাজের মান ও অনুমোদনের ওপর ভিত্তি করে আপনার একাউন্টের <span className="text-slate-950 dark:text-white font-black">রেটিং ও সাকসেস রেট</span> নির্ধারিত হয়। ভুল কাজ, ভুয়া স্ক্রিনশট বা অসম্পূর্ণ তথ্য সাবমিট করলে কাজ রিজেক্ট হবে এবং একাউন্টের রেটিং কমে যাবে।{' '}
                  <span className="text-rose-700 dark:text-rose-300 font-black">
                    একাউন্টের রেটিং বা সাকসেস রেট কমে গেলে
                    {autoBanConfig.enabled
                      ? ` (যেমন: ${autoBanConfig.min_success_rate}%-এর নিচে নামলে)`
                      : ''}{' '}
                    কোনো পূর্ব ওয়ার্নিং ছাড়াই আপনার একাউন্ট সাসপেন্ড হয়ে যেতে পারে।
                  </span>{' '}
                  তাই ভুল কাজ না করে সর্বদা নির্দেশনা অনুযায়ী সঠিক কাজ সাবমিট করুন। আপনার প্রোফাইল (Profile) থেকে নিয়মিত একাউন্টের রেটিং ও সাকসেস রেট চেক করতে পারবেন।
                </p>
              </div>

              <p>১. একটি কাজ বা মাইক্রো জব শুধুমাত্র একবারই সাবমিট করা যাবে। একই কাজ বা একই স্ক্রিনশট একাধিকবার সাবমিট করা সম্পূর্ণ নিষিদ্ধ।</p>
              <p>২. কোনো ইউজার যদি নিয়ম অমান্য করে একই কাজ বা ভুয়া তথ্য একাধিকবার সাবমিট করেন, তবে কোনো নোটিশ ছাড়াই তার অ্যাকাউন্টটি স্থায়ীভাবে সাসপেন্ড বা ব্লক (Block) করা হবে এবং ওয়ালেটের ব্যালেন্স বাতিল করা হতে পারে।</p>
              <p>৩. জিমেইল, ফেসবুক বা ইনস্টাগ্রাম অ্যাকাউন্ট বিক্রির সময় অবশ্যই সঠিক ইউজারনেম, পাসওয়ার্ড ও নির্দেশিত তথ্য দিতে হবে। ভুল বা ভুয়া তথ্য দিলে সাবমিশন সরাসরি রিজেক্ট করা হবে এবং আপনার সাকসেস রেট কমে যাবে।</p>
              <p>৪. প্রতিটি কাজ সাবমিট করার আগে কাজের নিয়মাবলি (Rules) ভালোভাবে পড়ে সঠিক প্রমাণ ও নির্ভুল তথ্য জমা দিন।</p>
              <p>৫. উইথড্র পেমেন্ট সাধারণত ১ থেকে ২ ঘণ্টার মধ্যে নিশ্চিত করা হয়, তবে টেকনিক্যাল সমস্যার কারণে সর্বোচ্চ ২৪ ঘণ্টা পর্যন্ত সময় লাগতে পারে।</p>
            </div>

            <button
              type="button"
              onClick={() => setShowTermsModal(false)}
              className="w-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700/50 text-slate-800 dark:text-slate-200 py-3 rounded-xl text-sm font-bold transition active:scale-[0.98]"
            >
              বুঝতে পেরেছি / বন্ধ করুন (Close)
            </button>
          </div>
        </div>
      )}

      {/* Privacy Policy Modal */}
      {showPrivacyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2rem] p-6 sm:p-8 max-w-xl w-full shadow-2xl space-y-5 relative overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <h3 className="text-lg sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 shrink-0" />
                Privacy Policy (গোপনীয়তা নীতি)
              </h3>
              <button
                type="button"
                onClick={() => setShowPrivacyModal(false)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-bold leading-relaxed max-h-[62vh] overflow-y-auto pr-2">
              <p>১. আমাদের প্ল্যাটফর্মে আপনার অ্যাকাউন্ট খোলার জন্য প্রদানকৃত ইমেইল, পাসওয়ার্ড এবং সাবমিট করা অ্যাকাউন্টসমূহের ক্রেডেনশিয়াল সম্পূর্ণ গোপন ও সুরক্ষিত রাখা হয়।</p>
              <p>২. আপনার কোনো ব্যক্তিগত তথ্য বা পাসওয়ার্ড কোনো তৃতীয় পক্ষের কাছে শেয়ার বা বিক্রি করা হয় না।</p>
              <p>৩. ডাটাবেজে সংরক্ষিত আপনার সমস্ত তথ্য শুধুমাত্র অ্যাডমিন কর্তৃক কাজ ভেরিফিকেশন, একাউন্টের নিরাপত্তা এবং সফলভাবে পেমেন্ট সম্পন্ন করার কাজে ব্যবহৃত হয়।</p>
              <p>৪. ভুয়া অ্যাকাউন্ট ও স্প্যামিং প্রতিরোধে আপনার লগইন আইপি ও কাজের সাকসেস রেট সিস্টেমে সুরক্ষিতভাবে পর্যবেক্ষণ করা হয়।</p>
              <p>৫. আপনার অ্যাকাউন্টের নিরাপত্তা বজায় রাখতে আপনার পাসওয়ার্ডটি অত্যন্ত সুরক্ষিতভাবে এনক্রিপ্ট করে সংরক্ষণ করা হয়।</p>
            </div>

            <button
              type="button"
              onClick={() => setShowPrivacyModal(false)}
              className="w-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700/50 text-slate-800 dark:text-slate-200 py-3 rounded-xl text-sm font-bold transition active:scale-[0.98]"
            >
              বন্ধ করুন (Close)
            </button>
          </div>
        </div>
      )}
    </>
  );
}
