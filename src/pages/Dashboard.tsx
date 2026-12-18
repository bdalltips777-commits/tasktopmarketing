import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Facebook, Instagram, Gift, Users, UserCircle, Copy, Check, Loader2, ArrowUpRight, History as HistoryIcon, Briefcase, Send, MessageCircle, Calendar, Trophy, AlertTriangle, X, Disc, Target } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { motion } from 'motion/react';
import SiteMenu from '../components/SiteMenu';
import SiteLegalFooter from '../components/SiteLegalFooter';
import ThemeToggleButton from '../components/ThemeToggleButton';
import PanelModeSwitch from '../components/PanelModeSwitch';
import { getUserReferralLink } from '../lib/telegramMiniApp';

export default function Dashboard() {
  const { user, profile, isTelegramMiniApp, loading: authLoading, authError, refreshProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const [settings, setSettings] = useState<any>({
    gmail_price: 10.00,
    fb_price: 15.00,
    ig_price: 12.00,
    activation_fee: 0.00,
    referral_bonus: 5.00,
    banner_url: '',
    fb_status: true,
    ig_status: true,
    referral_domain: 'tasktopmarketing.onrender.com'
  });
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);

  const currentUser = user;

  useEffect(() => {
    if (profile?.show_recovery_modal) {
      setShowRecoveryModal(true);
    }
  }, [profile?.show_recovery_modal]);

  const handleCloseRecoveryModal = async () => {
    setShowRecoveryModal(false);
    if (currentUser?.id) {
      try {
        await supabase.from('profiles').update({ show_recovery_modal: false }).eq('id', currentUser.id);
      } catch (e) {
        console.error('Failed to dismiss recovery modal', e);
      }
    }
  };

  useEffect(() => {
    const handleReferral = async () => {
      const refCode = localStorage.getItem('referral_code');
      if (refCode && currentUser?.id) {
        try {
          await supabase.rpc('add_referral', {
            p_referrer_id: refCode,
            p_new_user_id: currentUser.id
          });
        } catch (err) {
          console.error('Error adding referral:', err);
        } finally {
          localStorage.removeItem('referral_code'); // Clear it immediately so it only runs once
        }
      }
    };
    if (currentUser?.id && !isTelegramMiniApp && profile?.authProvider !== 'telegram') {
      handleReferral();
    }
  }, [currentUser?.id, isTelegramMiniApp, profile?.authProvider]);

  useEffect(() => {
    let mounted = true;
    const fallbackTimer = setTimeout(() => {
      if (mounted) setSettingsLoading(false);
    }, 5000);

    const fetchSettings = async () => {
      try {
        const { data, error } = await supabase
          .from('system_settings')
          .select('*')
          .eq('id', 1)
          .single();

        if (data && !error && mounted) {
          setSettings(data);
        }
      } catch (e) {
        console.error('Error fetching global settings from Supabase:', e);
      } finally {
        clearTimeout(fallbackTimer);
        if (mounted) {
          setSettingsLoading(false);
        }
      }
    };
    fetchSettings();
    return () => {
      mounted = false;
      clearTimeout(fallbackTimer);
    };
  }, []);

  const referralLink = getUserReferralLink(profile, settings?.referral_domain);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralLink);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = referralLink;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isInitialLoading = authLoading || settingsLoading || (user && !profile && !authError);

  if (isInitialLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-900 dark:text-white font-sans transition-colors">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 animate-spin text-indigo-600 dark:text-indigo-500" />
          <p className="text-slate-600 dark:text-slate-400 font-bold text-xs tracking-wide animate-pulse">
            ডাটা লোড হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...
          </p>
        </div>
      </div>
    );
  }

  if (user && !profile) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-900 dark:text-white font-sans text-center transition-colors">
        <div className="max-w-sm w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-xl">
          <AlertTriangle className="w-10 h-10 text-amber-500 dark:text-amber-400 mx-auto" />
          <h2 className="text-lg font-black text-slate-900 dark:text-white">তথ্য লোড করতে সমস্যা হয়েছে</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 font-bold leading-relaxed">
            {authError || 'সার্ভার থেকে প্রোফাইল তথ্য পাওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'}
          </p>
          <div className="flex gap-3 pt-2">
            <button
              onClick={() => refreshProfile()}
              className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs py-3 rounded-xl transition"
            >
              আবার চেষ্টা করুন
            </button>
            <button
              onClick={() => logout()}
              className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-rose-600 dark:text-rose-400 font-black text-xs px-4 py-3 rounded-xl transition"
            >
              লগআউট
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Cards layout with vibrant gradient borders, richly tinted light-mode surfaces & circular icon medallions
  const cards = [
    {
      title: 'Daily Job',
      subtitle: 'ডেইলি জব',
      path: '/daily-jobs',
      icon: Calendar,
      ringClass:
        'bg-gradient-to-br from-fuchsia-400 via-purple-400 to-pink-400 dark:from-fuchsia-500/45 dark:via-slate-700/80 dark:to-purple-500/45 shadow-fuchsia-500/20',
      innerClass:
        'bg-gradient-to-br from-fuchsia-100 via-purple-50 to-pink-100/95 dark:bg-none dark:bg-slate-900/95',
      iconClass:
        'bg-gradient-to-br from-fuchsia-500 to-purple-600 text-white shadow-fuchsia-500/35',
      titleClass: 'text-fuchsia-950 dark:text-white',
      subClass: 'text-fuchsia-700/85 dark:text-fuchsia-300/80',
    },
    {
      title: 'Micro Job',
      subtitle: 'মাইক্রো জব',
      path: '/micro-jobs',
      icon: Briefcase,
      ringClass:
        'bg-gradient-to-br from-indigo-400 via-blue-400 to-sky-400 dark:from-indigo-500/45 dark:via-slate-700/80 dark:to-sky-500/45 shadow-indigo-500/20',
      innerClass:
        'bg-gradient-to-br from-indigo-100 via-blue-50 to-sky-100/95 dark:bg-none dark:bg-slate-900/95',
      iconClass:
        'bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-indigo-500/35',
      titleClass: 'text-indigo-950 dark:text-white',
      subClass: 'text-indigo-700/85 dark:text-indigo-300/80',
    },
    {
      title: 'Daily Target',
      subtitle: 'ডেইলি টার্গেট',
      path: '/daily-target',
      icon: Target,
      ringClass:
        'bg-gradient-to-br from-emerald-400 via-teal-400 to-green-400 dark:from-emerald-500/45 dark:via-slate-700/80 dark:to-teal-500/45 shadow-emerald-500/20',
      innerClass:
        'bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100/95 dark:bg-none dark:bg-slate-900/95',
      iconClass:
        'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-500/35',
      titleClass: 'text-emerald-950 dark:text-white',
      subClass: 'text-emerald-700/85 dark:text-emerald-300/80',
    },
    {
      title: 'Lucky Spin',
      subtitle: 'লাকি স্পিন',
      path: '/lucky-spin',
      icon: Disc,
      ringClass:
        'bg-gradient-to-br from-amber-400 via-orange-400 to-yellow-400 dark:from-amber-500/45 dark:via-slate-700/80 dark:to-orange-500/45 shadow-amber-500/20',
      innerClass:
        'bg-gradient-to-br from-amber-100 via-yellow-50 to-orange-100/95 dark:bg-none dark:bg-slate-900/95',
      iconClass:
        'bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-amber-500/35',
      titleClass: 'text-amber-950 dark:text-white',
      subClass: 'text-amber-700/85 dark:text-amber-300/80',
    },
    {
      title: 'Gmail Work',
      subtitle: 'জিমেইল কাজ',
      path: '/sell/gmail',
      icon: Mail,
      ringClass:
        'bg-gradient-to-br from-rose-400 via-red-400 to-pink-400 dark:from-rose-500/45 dark:via-slate-700/80 dark:to-red-500/45 shadow-rose-500/20',
      innerClass:
        'bg-gradient-to-br from-rose-100 via-red-50 to-pink-100/95 dark:bg-none dark:bg-slate-900/95',
      iconClass:
        'bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-rose-500/35',
      titleClass: 'text-rose-950 dark:text-white',
      subClass: 'text-rose-700/85 dark:text-rose-300/80',
    },
    {
      title: 'Facebook',
      subtitle: 'ফেসবুক কাজ',
      path: '/sell/fb',
      icon: Facebook,
      ringClass:
        'bg-gradient-to-br from-blue-500 via-indigo-400 to-cyan-400 dark:from-blue-500/45 dark:via-slate-700/80 dark:to-indigo-500/45 shadow-blue-500/20',
      innerClass:
        'bg-gradient-to-br from-blue-100 via-sky-50 to-indigo-100/95 dark:bg-none dark:bg-slate-900/95',
      iconClass:
        'bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-blue-500/35',
      titleClass: 'text-blue-950 dark:text-white',
      subClass: 'text-blue-700/85 dark:text-blue-300/80',
    },
    {
      title: 'Instagram',
      subtitle: 'ইন্সটাগ্রাম কাজ',
      path: '/sell/ig',
      icon: Instagram,
      ringClass:
        'bg-gradient-to-br from-pink-400 via-fuchsia-400 to-rose-400 dark:from-pink-500/45 dark:via-slate-700/80 dark:to-purple-500/45 shadow-pink-500/20',
      innerClass:
        'bg-gradient-to-br from-pink-100 via-fuchsia-50 to-rose-100/95 dark:bg-none dark:bg-slate-900/95',
      iconClass:
        'bg-gradient-to-br from-pink-500 via-fuchsia-500 to-purple-600 text-white shadow-pink-500/35',
      titleClass: 'text-pink-950 dark:text-white',
      subClass: 'text-pink-700/85 dark:text-pink-300/80',
    },
    {
      title: 'Gift Code',
      subtitle: 'গিফট কোড',
      path: '/gift-code',
      icon: Gift,
      ringClass:
        'bg-gradient-to-br from-purple-400 via-violet-400 to-indigo-400 dark:from-purple-500/45 dark:via-slate-700/80 dark:to-violet-500/45 shadow-purple-500/20',
      innerClass:
        'bg-gradient-to-br from-purple-100 via-violet-50 to-indigo-100/95 dark:bg-none dark:bg-slate-900/95',
      iconClass:
        'bg-gradient-to-br from-purple-500 to-violet-600 text-white shadow-purple-500/35',
      titleClass: 'text-purple-950 dark:text-white',
      subClass: 'text-purple-700/85 dark:text-purple-300/80',
    },
    {
      title: 'Refer',
      subtitle: 'রেফার বোনাস',
      path: '/refer',
      icon: Users,
      ringClass:
        'bg-gradient-to-br from-orange-400 via-amber-400 to-rose-400 dark:from-orange-500/45 dark:via-slate-700/80 dark:to-amber-500/45 shadow-orange-500/20',
      innerClass:
        'bg-gradient-to-br from-orange-100 via-amber-50 to-rose-100/95 dark:bg-none dark:bg-slate-900/95',
      iconClass:
        'bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-orange-500/35',
      titleClass: 'text-orange-950 dark:text-white',
      subClass: 'text-orange-700/85 dark:text-orange-300/80',
    },
    {
      title: 'Leaderboard',
      subtitle: 'লিডারবোর্ড',
      path: '/leaderboard',
      icon: Trophy,
      ringClass:
        'bg-gradient-to-br from-yellow-400 via-amber-400 to-lime-400 dark:from-yellow-500/45 dark:via-slate-700/80 dark:to-amber-500/45 shadow-yellow-500/20',
      innerClass:
        'bg-gradient-to-br from-yellow-100 via-amber-50 to-lime-100/95 dark:bg-none dark:bg-slate-900/95',
      iconClass:
        'bg-gradient-to-br from-yellow-500 to-amber-500 text-white shadow-yellow-500/35',
      titleClass: 'text-yellow-950 dark:text-white',
      subClass: 'text-amber-700/85 dark:text-yellow-300/80',
    },
    {
      title: 'Profile',
      subtitle: 'প্রোফাইল',
      path: '/profile',
      icon: UserCircle,
      ringClass:
        'bg-gradient-to-br from-teal-400 via-emerald-400 to-cyan-400 dark:from-teal-500/45 dark:via-slate-700/80 dark:to-cyan-500/45 shadow-teal-500/20',
      innerClass:
        'bg-gradient-to-br from-teal-100 via-emerald-50 to-cyan-100/95 dark:bg-none dark:bg-slate-900/95',
      iconClass:
        'bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-teal-500/35',
      titleClass: 'text-teal-950 dark:text-white',
      subClass: 'text-teal-700/85 dark:text-teal-300/80',
    },
    {
      title: 'All History',
      subtitle: 'অল হিস্টরি',
      path: '/history',
      icon: HistoryIcon,
      ringClass:
        'bg-gradient-to-br from-cyan-400 via-sky-400 to-blue-400 dark:from-cyan-500/45 dark:via-slate-700/80 dark:to-sky-500/45 shadow-cyan-500/20',
      innerClass:
        'bg-gradient-to-br from-cyan-100 via-sky-50 to-blue-100/95 dark:bg-none dark:bg-slate-900/95',
      iconClass:
        'bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-cyan-500/35',
      titleClass: 'text-cyan-950 dark:text-white',
      subClass: 'text-cyan-700/85 dark:text-cyan-300/80',
    },
  ];

  return (
    <div className="min-h-screen bg-transparent dark:bg-slate-950 font-sans pb-24 relative overflow-x-hidden text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Subtle dark-mode top ambient glow */}
      <div className="hidden dark:block absolute top-0 left-0 w-full h-[32rem] bg-gradient-to-b from-indigo-950 via-slate-950 to-transparent -z-10"></div>
      
      <header className="px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-4 max-w-7xl mx-auto flex justify-between items-center gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Circular Double-Ring Gradient Logo */}
          <div className="p-[3px] rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-indigo-600 shadow-lg shadow-indigo-500/30 shrink-0">
            <div className="p-[2px] rounded-full bg-white dark:bg-slate-950">
              <img
                src="/assets/aistudio/Screenshot_2026-11-14-07-47-39-96_40deb401b9ffe8e1df2f1cc5ba480b12_9ab8eee9.jpg"
                alt="Task Top Marketing Logo"
                className="w-11 h-11 sm:w-13 sm:h-13 rounded-full object-cover block"
              />
            </div>
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-indigo-700 via-fuchsia-600 to-rose-600 dark:from-white dark:to-indigo-200 tracking-tight truncate">
              টাস্ক টপ মার্কেটিং
            </h1>
            <p className="text-indigo-900/75 dark:text-slate-400 font-bold text-xs sm:text-sm mt-0.5 truncate">
              স্বাগতম, {profile?.fullName || 'ইউজার'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PanelModeSwitch variant="user-header" />
          <ThemeToggleButton variant="header" />
          <SiteMenu
            userName={profile?.fullName || 'ইউজার'}
            userEmail={
              profile?.authProvider === 'telegram'
                ? profile.telegramUsername
                  ? `@${profile.telegramUsername}`
                  : 'Telegram User'
                : profile?.email || user?.email || ''
            }
            balance={profile?.balance || 0}
            hideLogout={isTelegramMiniApp}
            onLogout={logout}
          />
        </div>
      </header>

      <main className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-6">
        {/* Top Row: Vibrant Fintech Balance Wallet Card + Optional Banner */}
        <div className={`grid grid-cols-1 ${settings?.banner_url ? 'lg:grid-cols-12' : ''} gap-6 items-start`}>
          {/* Jewel-Gradient Total Balance Card */}
          <motion.div 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className={`${settings?.banner_url ? 'lg:col-span-5' : ''} relative overflow-hidden bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 dark:from-slate-900 dark:via-indigo-950/95 dark:to-slate-900 p-6 sm:p-7 rounded-[2rem] shadow-xl shadow-indigo-600/25 dark:shadow-black/40 border border-white/30 dark:border-indigo-500/30 flex flex-col justify-between text-white`}
          >
            {/* Soft decorative radial sheen */}
            <div className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full bg-amber-300/25 dark:bg-indigo-500/15 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-10 -left-10 w-32 h-32 rounded-full bg-sky-300/25 dark:bg-fuchsia-500/10 blur-2xl" />

            <div className="flex justify-between items-center gap-4 h-full relative z-10">
               <div>
                  <p className="text-[10px] sm:text-xs text-indigo-100 dark:text-slate-400 font-black uppercase tracking-wider mb-1.5">মোট ব্যালেন্স (Available Balance)</p>
                  <h2 className="text-3xl sm:text-4xl font-black text-white dark:text-indigo-300 flex items-baseline gap-1 tabular-nums drop-shadow-sm">
                    <span className="text-lg sm:text-xl font-bold text-amber-200 dark:text-indigo-400">৳</span> {profile?.balance !== undefined ? profile.balance.toFixed(2) : '0.00'}
                  </h2>
               </div>
               <Link 
                 to="/withdraw" 
                 className="bg-white hover:bg-amber-50 dark:bg-gradient-to-r dark:from-indigo-600 dark:to-violet-600 dark:hover:from-indigo-500 dark:hover:to-violet-500 text-indigo-700 dark:text-white font-black text-xs sm:text-sm py-3 px-5 sm:px-6 rounded-full shadow-lg shadow-indigo-950/20 transition-all active:scale-95 flex items-center gap-1.5 shrink-0"
               >
                 Withdraw
                 <ArrowUpRight className="w-4 h-4" />
               </Link>
            </div>
          </motion.div>

          {/* Locked Notice Banner - never crops or distorts on zoom */}
          {settings?.banner_url && (
            <motion.div 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="lg:col-span-7 w-full rounded-[2rem] overflow-hidden shadow-lg border-2 border-indigo-200/90 dark:border-slate-800 bg-white/85 dark:bg-slate-900/80 relative touch-pan-x touch-pan-y select-none"
            >
               <img 
                 src={settings.banner_url} 
                 alt="Notice Banner" 
                 className="w-full h-auto block object-contain select-none pointer-events-none" 
                 draggable={false}
                 referrerPolicy="no-referrer"
               />
            </motion.div>
          )}
        </div>

        {/* Scrolling Notice */}
        {settings?.scrolling_notice && (
          <motion.div 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="w-full bg-gradient-to-r from-amber-100/95 via-rose-50/90 to-sky-100/95 dark:bg-none dark:bg-slate-900/85 border-2 border-amber-300/90 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm dark:shadow-md flex items-center"
          >
            <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 dark:from-indigo-600 dark:to-violet-600 text-white px-4 py-2.5 z-10 font-black text-xs whitespace-nowrap shadow-md">
              নোটিশ
            </div>
            <div className="overflow-hidden whitespace-nowrap flex-1 py-2.5">
              <div className="inline-block animate-[marquee_15s_linear_infinite] pl-full text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                {settings.scrolling_notice}
              </div>
            </div>
          </motion.div>
        )}

        {/* Dynamic Grid of options: Double-bordered glossy rounded-square tiles with circular icon medallions, 3 per row */}
        <motion.div 
           initial={{ opacity: 0, y: 15 }}
           animate={{ opacity: 1, y: 0 }}
           transition={{ delay: 0.2 }}
           className="grid grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5 px-1 sm:px-0 max-w-4xl mx-auto"
        >
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <Link 
                key={card.title} 
                to={card.path} 
                className={`${card.ringClass} p-[2px] rounded-[1.85rem] sm:rounded-[2rem] w-full max-w-[104px] sm:max-w-[138px] mx-auto shadow-md hover:shadow-xl transition-all duration-300 hover:-translate-y-1 active:scale-95 block group`}
              >
                <div className={`${card.innerClass} aspect-square w-full rounded-[calc(1.85rem-2px)] sm:rounded-[calc(2rem-2px)] p-2 sm:p-3 flex flex-col items-center justify-center text-center gap-1.5 sm:gap-2`}>
                  {/* Circular Medallion Icon with Soft Halo Ring */}
                  <div className="p-1 rounded-full bg-white/85 dark:bg-slate-800/80 shadow-sm group-hover:scale-105 transition-transform duration-300">
                    <div className={`w-9 h-9 sm:w-11 sm:h-11 ${card.iconClass} rounded-full flex items-center justify-center shadow-md shrink-0`}>
                      <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                  </div>
                  <div className="space-y-0.5 min-w-0 w-full px-0.5">
                    <span className={`block font-black ${card.titleClass} text-[10.5px] sm:text-xs leading-tight tracking-tight truncate`}>
                      {card.title}
                    </span>
                    <span className={`block font-bold ${card.subClass} text-[9px] sm:text-[10.5px] leading-tight truncate`}>
                      {card.subtitle}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </motion.div>

        {/* Bottom Row: Referral + Admin/Support Side-by-Side on Desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Referral Section */}
          <motion.div 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="lg:col-span-7 bg-gradient-to-br from-emerald-100/95 via-teal-50/90 to-cyan-100/90 dark:bg-none dark:bg-slate-900/75 border-2 border-emerald-300/90 dark:border-slate-800 p-6 sm:p-7 rounded-[2rem] shadow-md shadow-emerald-900/5 dark:shadow-md relative overflow-hidden flex flex-col justify-between"
          >
            <div className="absolute top-0 right-0 -mr-10 -mt-10 w-36 h-36 bg-emerald-400/25 dark:bg-emerald-500/10 rounded-full blur-2xl"></div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-emerald-950 dark:text-white mb-1.5 relative z-10">রেফার করে ইনকাম করুন (Share &amp; Earn)</h3>
              <p className="text-xs sm:text-sm text-emerald-900/80 dark:text-slate-400 font-bold mb-4 relative z-10 tabular-nums">
                আপনার বন্ধুদের টাস্ক টপ মার্কেটিং-এ রেফার করুন এবং প্রতি সফল রেফারেন্সে বোনাস পান ৳{settings?.referral_bonus || '0.00'}!
              </p>
            </div>
            
            <div className="flex gap-2 relative z-10">
              <input 
                type="text" 
                readOnly 
                value={referralLink} 
                className="flex-1 bg-white/90 dark:bg-slate-950 border border-emerald-300 dark:border-slate-800 rounded-xl px-4 py-3 text-xs font-mono text-emerald-900 dark:text-indigo-300 outline-none shadow-inner"
              />
              <button 
                onClick={handleCopy}
                className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white px-4 py-3 rounded-xl font-bold shadow-md transition flex items-center justify-center shrink-0 cursor-pointer"
                title="লিংক কপি করুন"
              >
                {copied ? <Check className="w-5 h-5 text-amber-200 dark:text-emerald-400" /> : <Copy className="w-5 h-5" />}
              </button>
            </div>
          </motion.div>

          {/* Community & Support Card */}
          <div className="lg:col-span-5 bg-gradient-to-br from-sky-100/95 via-indigo-50/90 to-violet-100/90 dark:bg-none dark:bg-slate-900/75 border-2 border-sky-300/90 dark:border-slate-800 p-6 sm:p-7 rounded-[2rem] shadow-md shadow-sky-900/5 dark:shadow-md flex flex-col justify-center gap-4">
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <a href={settings?.telegram_support_link || '#'} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 dark:bg-none dark:bg-blue-500/15 dark:hover:bg-blue-500/25 dark:border dark:border-blue-500/25 text-white dark:text-blue-400 px-4 py-3 rounded-xl shadow-md shadow-sky-500/20 dark:shadow-none transition text-xs sm:text-sm font-bold justify-center">
                  <Send className="w-4 h-4" /> Telegram Support
                </a>
                <a href={settings?.telegram_channel_link || '#'} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 dark:bg-none dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 dark:border dark:border-indigo-500/25 text-white dark:text-indigo-400 px-4 py-3 rounded-xl shadow-md shadow-indigo-500/20 dark:shadow-none transition text-xs sm:text-sm font-bold justify-center">
                  <MessageCircle className="w-4 h-4" /> Telegram Channel
                </a>
              </div>
            </div>
          </div>
        </div>

        <SiteLegalFooter className="mt-6" />
      </main>

      {/* Recovery Modal */}
      {showRecoveryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 dark:bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-500/30 rounded-3xl max-w-md w-full shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
            <div className="bg-rose-500/10 p-6 flex flex-col items-center justify-center text-center border-b border-rose-500/20">
              <div className="w-16 h-16 bg-rose-500/15 dark:bg-rose-500/20 rounded-full flex items-center justify-center mb-4 border border-rose-500/30 shadow-inner">
                <AlertTriangle className="w-8 h-8 text-rose-600 dark:text-rose-400" />
              </div>
              <h2 className="text-xl font-black text-rose-600 dark:text-rose-400">একাউন্ট রিকভারি নোটিশ!</h2>
            </div>
            <div className="p-6 space-y-6">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300 leading-relaxed text-center">
                আপনার একাউন্টে কোনো একটি নিয়ম লঙ্ঘনের কারণে একাউন্টটি সাসপেন্ড করা হয়েছিলো। আপনি যে একজন রিয়েল ইউজার সেটি যাচাই করতে এবং একাউন্টটি পুনরায় সচল করার জন্য আপনার ব্যালেন্স থেকে ভেরিফিকেশন ফি হিসেবে ৳২০ কেটে নেওয়া হয়েছে (এটি অফেরতযোগ্য)। দয়া করে এখন থেকে সতর্কতা ও সঠিক নিয়মের সাথে কাজ জমা দিন।
              </p>
              <button
                onClick={handleCloseRecoveryModal}
                className="w-full bg-rose-600 hover:bg-rose-500 text-white font-bold py-3.5 rounded-xl transition active:scale-95 shadow-lg shadow-rose-900/20 flex items-center justify-center gap-2"
              >
                আমি বুঝতে পেরেছি
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
