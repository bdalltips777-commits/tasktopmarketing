import React, { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Gift,
  LayoutDashboard,
  LogIn,
  Megaphone,
  MessageCircle,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { motion } from 'motion/react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import ThemeToggleButton from '../components/ThemeToggleButton';
import SiteLegalFooter from '../components/SiteLegalFooter';

interface LandingSettings {
  min_withdraw: number;
  referral_bonus: number;
  telegram_support_link: string;
  telegram_channel_link: string;
}

const DEFAULT_SETTINGS: LandingSettings = {
  min_withdraw: 50,
  referral_bonus: 5,
  telegram_support_link: 'https://t.me/support',
  telegram_channel_link: 'https://t.me/channel',
};

export default function Landing() {
  const { user, isTelegramMiniApp } = useAuth();
  const [searchParams] = useSearchParams();
  const [settings, setSettings] = useState<LandingSettings>(DEFAULT_SETTINGS);

  const refParam = searchParams.get('ref')?.trim() || '';
  const signupPath = refParam ? `/signup?ref=${encodeURIComponent(refParam)}` : '/signup';

  useEffect(() => {
    if (refParam) {
      localStorage.setItem('referral_code', refParam);
      localStorage.setItem('referred_by_code', refParam);
    }

    let active = true;
    const loadSettings = async () => {
      try {
        const { data, error } = await supabase
          .from('system_settings')
          .select('min_withdraw, referral_bonus, telegram_support_link, telegram_channel_link')
          .eq('id', 1)
          .single();

        if (data && !error && active) {
          setSettings({
            min_withdraw: Number(data.min_withdraw) || DEFAULT_SETTINGS.min_withdraw,
            referral_bonus: Number(data.referral_bonus) || DEFAULT_SETTINGS.referral_bonus,
            telegram_support_link:
              data.telegram_support_link || DEFAULT_SETTINGS.telegram_support_link,
            telegram_channel_link:
              data.telegram_channel_link || DEFAULT_SETTINGS.telegram_channel_link,
          });
        }
      } catch (err) {
        console.warn('Landing settings fallback active:', err);
      }
    };

    loadSettings();
    return () => {
      active = false;
    };
  }, [refParam]);

  if (isTelegramMiniApp) {
    return <Navigate to="/" replace />;
  }

  const formatTaka = (value: number) => {
    const num = Number(value || 0);
    return `৳${num % 1 === 0 ? num.toFixed(0) : num.toFixed(2)}`;
  };

  const serviceCards = [
    {
      index: '01.',
      span: 'md:col-span-3',
      title: 'মাইক্রো জব ও ডেইলি জব (Micro & Daily Jobs)',
      subtitle: 'প্রতিদিনের সহজ অনলাইন কাজ',
      description:
        'ইউটিউব ভিডিও দেখা, পেজ ফলো, অ্যাপ ইনস্টল, ওয়েবসাইট ভিজিটসহ প্রতিদিন নতুন নতুন মাইক্রো জব ও ডেইলি টাস্ক সম্পন্ন করে স্ক্রিনশট প্রমাণ জমা দিলেই ব্যালেন্সে টাকা যুক্ত হবে।',
      meta: 'নির্দেশনা অনুযায়ী সহজ সাবমিশন · দ্রুত অ্যাডমিন রিভিউ',
      icon: Briefcase,
      lightCard:
        'bg-gradient-to-br from-indigo-100/95 via-sky-50/90 to-violet-100/90 border-2 border-indigo-300/90 hover:border-indigo-500',
      iconBox: 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-indigo-500/30',
      accentText: 'text-indigo-700 dark:text-indigo-400',
    },
    {
      index: '02.',
      span: 'md:col-span-3',
      title: 'অ্যাকাউন্ট মার্কেটিং ও ডিজিটাল প্রমোশন (Account Marketing)',
      subtitle: 'ডিজিটাল ক্যাম্পেইন ও ব্র্যান্ড সাপোর্ট',
      description:
        'বিভিন্ন অনলাইন মার্কেটিং ক্যাম্পেইন ও ডিজিটাল ব্র্যান্ডিংয়ের অংশ হিসেবে নির্ধারিত গাইডলাইন মেনে অ্যাকাউন্ট মার্কেটিং, প্রোফাইল সেটআপ ও প্রমোশনাল কাজ সম্পন্ন করুন। প্রতিটি যাচাইকৃত মার্কেটিং কাজের জন্য নির্দিষ্ট রিওয়ার্ড সরাসরি আপনার ওয়ালেটে যুক্ত হয়।',
      meta: 'সহজ বাংলা গাইডলাইন · যাচাইকৃত মার্কেটিং টাস্ক · নিশ্চিত রিওয়ার্ড',
      icon: Megaphone,
      lightCard:
        'bg-gradient-to-br from-rose-100/95 via-pink-50/90 to-orange-100/90 border-2 border-rose-300/90 hover:border-rose-500',
      iconBox: 'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-rose-500/30',
      accentText: 'text-rose-700 dark:text-rose-400',
    },
    {
      index: '03.',
      span: 'md:col-span-2',
      title: 'ডেইলি টার্গেট ও লাকি স্পিন',
      subtitle: 'বোনাস ও রিওয়ার্ড সিস্টেম',
      description:
        'প্রতিদিনের কাজের লক্ষ্য (Daily Target) পূরণ করে অতিরিক্ত ক্যাশ বোনাস আনলক করুন এবং লাকি স্পিন (Lucky Spin) ঘুরিয়ে জিতে নিন আকর্ষণীয় উপহার।',
      meta: 'প্রতিদিন নতুন টার্গেট ও স্পিন সুযোগ',
      icon: Target,
      lightCard:
        'bg-gradient-to-br from-emerald-100/95 via-teal-50/90 to-cyan-100/90 border-2 border-emerald-300/90 hover:border-emerald-500',
      iconBox: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-500/30',
      accentText: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      index: '04.',
      span: 'md:col-span-2',
      title: 'রেফার প্রোগ্রাম ও লিডারবোর্ড',
      subtitle: 'টিম তৈরি করে বাড়তি আয়',
      description:
        'আপনার ইউনিক রেফারেল লিংক বন্ধুদের সাথে শেয়ার করুন। প্রতি সফল রেফারে পাবেন নিশ্চিত রেফার বোনাস এবং শীর্ষ কর্মীদের তালিকায় জায়গা করে নিন।',
      meta: `প্রতি সফল রেফার বোনাস ${formatTaka(settings.referral_bonus)}`,
      icon: Users,
      lightCard:
        'bg-gradient-to-br from-amber-100/95 via-yellow-50/90 to-orange-100/90 border-2 border-amber-300/90 hover:border-amber-500',
      iconBox: 'bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-amber-500/30',
      accentText: 'text-amber-800 dark:text-amber-400',
    },
    {
      index: '05.',
      span: 'md:col-span-2',
      title: 'গিফট কোড, রেটিং ও ওয়ালেট',
      subtitle: 'স্বচ্ছ হিসাব ও নিরাপত্তা',
      description:
        'অফিশিয়াল টেলিগ্রাম চ্যানেল থেকে পাওয়া গিফট কোড রিডিম করুন, প্রোফাইল থেকে আপনার কাজের সাকসেস রেট দেখুন এবং হিস্টোরি পাতায় প্রতিটি লেনদেনের রেকর্ড রাখুন।',
      meta: 'রিয়েল-টাইম হিস্টোরি ও রেটিং মনিটরিং',
      icon: Gift,
      lightCard:
        'bg-gradient-to-br from-violet-100/95 via-fuchsia-50/90 to-pink-100/90 border-2 border-violet-300/90 hover:border-violet-500',
      iconBox: 'bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white shadow-violet-500/30',
      accentText: 'text-violet-700 dark:text-violet-400',
    },
  ];

  const workflowSteps = [
    {
      step: '01.',
      title: 'ফ্রি অ্যাকাউন্ট তৈরি করুন',
      detail:
        'Create Account বাটনে ক্লিক করে আপনার নাম, সঠিক ইমেইল ও পাসওয়ার্ড দিয়ে মাত্র ৩০ সেকেন্ডে আপনার ব্যক্তিগত অ্যাকাউন্ট খুলুন।',
      lightBg: 'bg-gradient-to-br from-sky-100/95 to-cyan-50/90 border-2 border-sky-300/90',
      stepColor: 'text-sky-700 dark:text-sky-400',
    },
    {
      step: '02.',
      title: 'পছন্দের কাজ নির্বাচন করুন',
      detail:
        'ড্যাশবোর্ড থেকে ডেইলি জব, মাইক্রো জব বা অ্যাকাউন্ট মার্কেটিং ক্যাটাগরি বেছে নিন এবং প্রতিটি কাজের নির্দেশনা ভালোভাবে পড়ুন।',
      lightBg: 'bg-gradient-to-br from-indigo-100/95 to-violet-50/90 border-2 border-indigo-300/90',
      stepColor: 'text-indigo-700 dark:text-indigo-400',
    },
    {
      step: '03.',
      title: 'সঠিক প্রমাণ সাবমিট করুন',
      detail:
        'কাজ সম্পন্ন করার পর প্রয়োজনীয় তথ্য ও স্ক্রিনশট জমা দিন। সঠিক কাজ সাবমিট করলে আপনার সাকসেস রেট ও রেটিং ভালো থাকবে।',
      lightBg: 'bg-gradient-to-br from-amber-100/95 to-orange-50/90 border-2 border-amber-300/90',
      stepColor: 'text-amber-700 dark:text-amber-400',
    },
    {
      step: '04.',
      title: 'বিকাশ বা নগদে টাকা তুলুন',
      detail: `আপনার ওয়ালেটে ন্যূনতম ${formatTaka(settings.min_withdraw)} জমা হলেই উইথড্র রিকোয়েস্ট দিন এবং দ্রুত সময়ের মধ্যে বিকাশ বা নগদে পেমেন্ট বুঝে নিন।`,
      lightBg: 'bg-gradient-to-br from-emerald-100/95 to-teal-50/90 border-2 border-emerald-300/90',
      stepColor: 'text-emerald-700 dark:text-emerald-400',
    },
  ];

  return (
    <div className="min-h-screen w-full overflow-x-clip text-slate-900 dark:text-slate-100 font-sans selection:bg-indigo-600 selection:text-white transition-colors duration-200">
      {/* Sticky Single-Row Top Header */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-white/70 dark:bg-slate-950/85 border-b border-indigo-200/80 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-2 sm:gap-3">
          {/* Brand with Circular Double-Ring Gradient Logo */}
          <Link to="/" className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="p-[2.5px] rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-indigo-600 shadow-md shadow-indigo-500/25 shrink-0">
              <div className="p-[1.5px] rounded-full bg-white dark:bg-slate-950">
                <img
                  src="/assets/aistudio/Screenshot_2026-11-14-07-47-39-96_40deb401b9ffe8e1df2f1cc5ba480b12_9ab8eee9.jpg"
                  alt="Task Top Marketing Logo"
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover block"
                />
              </div>
            </div>
            <span className="text-xs sm:text-base font-black tracking-tight text-slate-900 dark:text-white truncate">
              Task Top Marketing
            </span>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-7 text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300">
            <a
              href="#services"
              className="whitespace-nowrap shrink-0 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
            >
              সেবাসমূহ
            </a>
            <a
              href="#how-it-works"
              className="whitespace-nowrap shrink-0 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
            >
              কাজের ধাপ
            </a>
            <a
              href="#highlights"
              className="whitespace-nowrap shrink-0 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
            >
              সুবিধাসমূহ
            </a>
            <a
              href="#contact"
              className="whitespace-nowrap shrink-0 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
            >
              যোগাযোগ
            </a>
          </nav>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeToggleButton variant="header" />

            {user ? (
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] sm:text-sm font-black shadow-md shadow-indigo-600/20 transition whitespace-nowrap shrink-0"
              >
                <LayoutDashboard className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>ড্যাশবোর্ড</span>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-indigo-200 dark:border-slate-700 text-indigo-700 dark:text-slate-100 text-[11px] sm:text-sm font-black transition whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span className="sm:hidden">Login</span>
                  <span className="hidden sm:inline">User Login</span>
                </Link>
                <Link
                  to={signupPath}
                  className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-[11px] sm:text-sm font-black shadow-md shadow-indigo-600/20 transition whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span className="sm:hidden">Sign Up</span>
                  <span className="hidden sm:inline">Create Account</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 overflow-x-clip">
        {/* Clean Editorial Hero Section (No Banners) */}
        <section className="pt-10 pb-12 sm:pt-14 sm:pb-16 lg:pt-18 lg:pb-20">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="max-w-4xl min-w-0 space-y-6 text-left"
          >
            <p className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 break-words">
              Task Top Marketing · বাংলাদেশের নির্ভরযোগ্য মাইক্রো-টাস্ক ও অ্যাকাউন্ট মার্কেটিং প্ল্যাটফর্ম
            </p>

            <div className="space-y-4">
              <h1 className="text-3xl sm:text-5xl lg:text-[3.5rem] font-black tracking-tight leading-[1.12] text-slate-900 dark:text-white">
                ঘরে বসেই স্মার্টফোন বা পিসিতে{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 via-violet-600 to-rose-600 dark:from-indigo-400 dark:via-sky-300 dark:to-emerald-300">
                  নিরাপদ ও নিয়মিত
                </span>{' '}
                অনলাইন আয় করুন
              </h1>

              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-medium leading-relaxed max-w-3xl">
                টাস্ক টপ মার্কেটিং (Task Top Marketing) হলো একটি সম্পূর্ণ বাংলা-বান্ধব ডিজিটাল ওয়ার্ক
                প্ল্যাটফর্ম। এখানে শিক্ষার্থী, গৃহিণী এবং ফ্রিল্যান্সাররা প্রতিদিনের সহজ মাইক্রো জব,
                ডেইলি জব এবং অ্যাকাউন্ট মার্কেটিং কাজ সম্পন্ন করে সরাসরি বিকাশ এবং নগদের মাধ্যমে দ্রুত
                পেমেন্ট নিতে পারেন।
              </p>
            </div>

            {/* Primary & Secondary Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1">
              {user ? (
                <Link
                  to="/"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-sm font-black shadow-lg shadow-indigo-600/25 transition active:scale-[0.98]"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>ড্যাশবোর্ডে প্রবেশ করুন</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <>
                  <Link
                    to={signupPath}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:from-indigo-700 hover:via-violet-700 hover:to-fuchsia-700 text-white text-sm font-black shadow-lg shadow-indigo-600/25 transition active:scale-[0.98]"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Create Account (নতুন অ্যাকাউন্ট)</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-white hover:bg-indigo-50 dark:bg-slate-900 dark:hover:bg-slate-800 border-2 border-indigo-200 dark:border-slate-700 text-indigo-700 dark:text-slate-100 text-sm font-black shadow-sm transition active:scale-[0.98]"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>User Login (ইউজার লগইন)</span>
                  </Link>
                </>
              )}
            </div>

            {/* Clean Key Platform Numbers Strip */}
            <div className="pt-6 border-t border-indigo-100 dark:border-slate-800/80 grid grid-cols-3 gap-2 sm:gap-4 max-w-2xl">
              <div className="min-w-0">
                <p className="text-lg sm:text-2xl font-black text-indigo-600 dark:text-indigo-400 tabular-nums leading-tight">
                  {formatTaka(settings.min_withdraw)}
                </p>
                <p className="text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-400 mt-0.5 break-words">
                  মিনিমাম উইথড্র
                </p>
              </div>
              <div className="border-x border-indigo-100 dark:border-slate-800 px-2 sm:px-3 min-w-0">
                <p className="text-base sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums leading-tight">
                  ১২–২৪ ঘণ্টা
                </p>
                <p className="text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-400 mt-0.5 break-words">
                  বিকাশ ও নগদ পেমেন্ট
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-lg sm:text-2xl font-black text-rose-600 dark:text-rose-400 tabular-nums leading-tight">
                  {formatTaka(settings.referral_bonus)}
                </p>
                <p className="text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-400 mt-0.5 break-words">
                  প্রতি রেফার বোনাস
                </p>
              </div>
            </div>

            {/* Unboxed Metadata Trust Row */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                ১০০% ফ্রি রেজিস্ট্রেশন
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span>স্বচ্ছ সাকসেস রেট সিস্টেম</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span>২৪/৭ টেলিগ্রাম সাপোর্ট</span>
            </div>
          </motion.div>
        </section>

        {/* Detailed Platform Overview & Asymmetric Services Bento Grid */}
        <section
          id="services"
          className="py-12 sm:py-16 border-t border-indigo-100 dark:border-slate-800/80"
        >
          <div className="max-w-3xl space-y-3 mb-10">
            <p className="text-xs font-black uppercase tracking-widest text-rose-600 dark:text-rose-400">
              আমাদের কাজের ক্ষেত্রসমূহ
            </p>
            <h2 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
              একই প্ল্যাটফর্মে আয়ের একাধিক নির্ভরযোগ্য মাধ্যম
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
              কাজের কোনো পূর্ব অভিজ্ঞতা না থাকলেও সমস্যা নেই। প্রতিটি কাজের ভেতরে স্পষ্ট বাংলা নির্দেশনা
              দেওয়া থাকে যাতে আপনি প্রথম দিন থেকেই নির্ভুলভাবে কাজ জমা দিয়ে আয় শুরু করতে পারেন।
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-6 gap-5">
            {serviceCards.map((card, i) => {
              const Icon = card.icon;
              return (
                <motion.article
                  key={card.title}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ delay: i * 0.05 }}
                  className={`${card.span} ${card.lightCard} min-w-0 dark:bg-none dark:bg-slate-900/90 dark:border-slate-800 dark:hover:border-indigo-500/40 rounded-3xl border p-5 sm:p-7 shadow-sm hover:shadow-lg transition-all duration-300 flex flex-col justify-between gap-5`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="p-1 rounded-full bg-white/80 dark:bg-slate-800/80 shadow-sm shrink-0">
                        <div
                          className={`w-11 h-11 rounded-full ${card.iconBox} flex items-center justify-center shadow-lg shrink-0`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                      </div>
                      <span
                        className={`text-sm font-black tracking-tight tabular-nums ${card.accentText}`}
                      >
                        {card.index}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <p className={`text-xs font-extrabold ${card.accentText}`}>{card.subtitle}</p>
                      <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-snug">
                        {card.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-medium leading-relaxed">
                        {card.description}
                      </p>
                    </div>
                  </div>

                  <p className="pt-3 border-t border-slate-300/60 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-300 tabular-nums">
                    {card.meta}
                  </p>
                </motion.article>
              );
            })}
          </div>
        </section>

        {/* How It Works - 4 Step Flow */}
        <section
          id="how-it-works"
          className="py-12 sm:py-16 border-t border-indigo-200/70 dark:border-slate-800/80"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-xs font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
                কাজের প্রক্রিয়া
              </p>
              <h2 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
                মাত্র ৪টি সহজ ধাপে শুরু করুন আপনার আয়
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-400 font-semibold max-w-md">
              কোনো জটিলতা নেই — অ্যাকাউন্ট খোলা থেকে শুরু করে টাকা উত্তোলন পর্যন্ত প্রতিটি ধাপ সম্পূর্ণ
              স্বচ্ছ।
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {workflowSteps.map((item, idx) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: idx * 0.06 }}
                className={`${item.lightBg} min-w-0 dark:bg-none dark:bg-slate-900/90 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-3 shadow-sm`}
              >
                <span className={`text-2xl font-black tabular-nums ${item.stepColor}`}>
                  {item.step}
                </span>
                <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-medium leading-relaxed">
                  {item.detail}
                </p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Platform Highlights Section (No Banner Images) */}
        <section
          id="highlights"
          className="py-12 sm:py-16 border-t border-indigo-200/70 dark:border-slate-800/80"
        >
          <div className="max-w-3xl space-y-3 mb-8">
            <p className="text-xs font-black uppercase tracking-widest text-indigo-700 dark:text-indigo-400">
              কেন Task Top Marketing সবার সেরা?
            </p>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              নিরাপদ সিস্টেম, স্বচ্ছ রেটিং ও শতভাগ পেমেন্ট গ্যারান্টি
            </h2>
            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 font-medium leading-relaxed">
              আমরা শুধু কাজ দিই না — একজন প্রকৃত কর্মীর পরিশ্রমের সঠিক মূল্যায়ন নিশ্চিত করি। আমাদের
              সিস্টেমে প্রতিটি কাজের আলাদা রেকর্ড, সাকসেস রেট বিশ্লেষণ এবং সরাসরি অ্যাডমিন সাপোর্ট
              রয়েছে।
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="min-w-0 p-5 rounded-3xl bg-gradient-to-br from-emerald-100/95 to-teal-50/90 dark:bg-none dark:bg-slate-900/90 border-2 border-emerald-300/90 dark:border-slate-800 space-y-2 shadow-sm">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-400 font-black text-sm">
                <Wallet className="w-4 h-4 shrink-0" />
                <span>দ্রুত বিকাশ ও নগদ উইথড্র</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                মাত্র {formatTaka(settings.min_withdraw)} হলেই সরাসরি আপনার পার্সোনাল বিকাশ বা নগদ
                নম্বরে টাকা উত্তোলন করতে পারবেন।
              </p>
            </div>

            <div className="min-w-0 p-5 rounded-3xl bg-gradient-to-br from-indigo-100/95 to-violet-50/90 dark:bg-none dark:bg-slate-900/90 border-2 border-indigo-300/90 dark:border-slate-800 space-y-2 shadow-sm">
              <div className="flex items-center gap-2 text-indigo-800 dark:text-indigo-400 font-black text-sm">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>সাকসেস রেট ও মান নিয়ন্ত্রণ</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                সঠিক ও নির্ভুল কাজ জমা দিয়ে আপনার প্রোফাইলের সাকসেস রেট ১০০% রাখুন এবং নির্বিঘ্নে সব
                সুবিধা উপভোগ করুন।
              </p>
            </div>

            <div className="min-w-0 p-5 rounded-3xl bg-gradient-to-br from-amber-100/95 to-orange-50/90 dark:bg-none dark:bg-slate-900/90 border-2 border-amber-300/90 dark:border-slate-800 space-y-2 shadow-sm">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-400 font-black text-sm">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>বোনাস, গিফট কোড ও লিডারবোর্ড</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                নিয়মিত কাজের পাশাপাশি ডেইলি টার্গেট, লাকি স্পিন ও গিফট কোড ব্যবহার করে বাড়তি আয় করার
                সুযোগ।
              </p>
            </div>

            <div className="min-w-0 p-5 rounded-3xl bg-gradient-to-br from-sky-100/95 to-cyan-50/90 dark:bg-none dark:bg-slate-900/90 border-2 border-sky-300/90 dark:border-slate-800 space-y-2 shadow-sm">
              <div className="flex items-center gap-2 text-sky-800 dark:text-sky-400 font-black text-sm">
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>মোবাইল ও পিসি ফ্রেন্ডলি</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                যেকোনো অ্যান্ড্রয়েড ফোন, আইফোন বা কম্পিউটার থেকে লাইট ও ডার্ক দুই থিমেই আরামদায়কভাবে
                কাজ করতে পারবেন।
              </p>
            </div>
          </div>
        </section>

        {/* Clean Action & Support Footer Section (No Banner Card, No Inline Form) */}
        <section
          id="contact"
          className="py-10 sm:py-14 border-t border-indigo-100 dark:border-slate-800/80"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                আজই শুরু করুন আপনার অনলাইন কাজের যাত্রা
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                নতুন ইউজার হলে Create Account বাটনে ক্লিক করে অ্যাকাউন্ট তৈরি করুন, অথবা আগে থেকে
                অ্যাকাউন্ট থাকলে User Login বাটনে ক্লিক করে ড্যাশবোর্ডে প্রবেশ করুন।
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              {user ? (
                <Link
                  to="/"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-black shadow-md transition"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>ড্যাশবোর্ডে যান</span>
                </Link>
              ) : (
                <>
                  <Link
                    to={signupPath}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-sm font-black shadow-md shadow-indigo-600/20 transition"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Create Account</span>
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-white hover:bg-indigo-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-indigo-200 dark:border-slate-700 text-indigo-700 dark:text-slate-100 text-sm font-black transition"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>User Login</span>
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-4 text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300">
            <a
              href={settings.telegram_channel_link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 hover:underline underline-offset-4"
            >
              <MessageCircle className="w-4 h-4" />
              <span>অফিশিয়াল টেলিগ্রাম চ্যানেল</span>
            </a>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <a
              href={settings.telegram_support_link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sky-600 dark:text-sky-400 hover:underline underline-offset-4"
            >
              <Send className="w-4 h-4" />
              <span>টেলিগ্রাম লাইভ সাপোর্ট</span>
            </a>
          </div>
        </section>

        <SiteLegalFooter className="mt-2 pb-8" />
      </main>
    </div>
  );
}
