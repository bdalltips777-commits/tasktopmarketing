import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Facebook, Instagram, Gift, Users, UserCircle, Copy, Check, Loader2, ArrowUpRight, History as HistoryIcon, Briefcase, Send, MessageCircle, Calendar, Trophy, AlertTriangle, X, Disc, Target } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { motion } from 'motion/react';
import SiteMenu from '../components/SiteMenu';

export default function Dashboard() {
  const { user, profile, loading: authLoading, authError, refreshProfile, logout } = useAuth();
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
    if (currentUser?.id) {
      handleReferral();
    }
  }, [currentUser?.id]);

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

  const siteDomain = settings?.referral_domain || window.location.hostname || 'tasktopmarketing.onrender.com';
  const referralLink = `${window.location.protocol}//${siteDomain}/signup?ref=${profile?.referralCode || ''}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isInitialLoading = authLoading || settingsLoading || (user && !profile && !authError);

  if (isInitialLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-white font-sans">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 animate-spin text-indigo-500" />
          <p className="text-slate-400 font-bold text-xs tracking-wide animate-pulse">
            ডাটা লোড হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...
          </p>
        </div>
      </div>
    );
  }

  if (user && !profile) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-white font-sans text-center">
        <div className="max-w-sm w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-xl">
          <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
          <h2 className="text-lg font-black text-white">তথ্য লোড করতে সমস্যা হয়েছে</h2>
          <p className="text-xs text-slate-400 font-bold leading-relaxed">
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
              className="bg-slate-800 hover:bg-slate-700 text-rose-400 font-black text-xs px-4 py-3 rounded-xl transition"
            >
              লগআউট
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Cards layout
  const cards = [
    { name: 'Daily Job (ডেইলি জব)', path: '/daily-jobs', icon: Calendar, color: 'text-fuchsia-400 bg-fuchsia-500/10 border-fuchsia-500/20' },
    { name: 'Micro Job (মাইক্রো জব)', path: '/micro-jobs', icon: Briefcase, color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' },
    { name: 'Daily Target (ডেইলি টার্গেট)', path: '/daily-target', icon: Target, color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
    { name: 'Lucky Spin (লাকি স্পিন)', path: '/lucky-spin', icon: Disc, color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
    { name: 'Gmail Work (জিমেইলের কাজ)', path: '/sell/gmail', icon: Mail, color: 'text-rose-400 bg-rose-500/10 border-rose-500/20' },
    { name: 'Facebook Work (ফেসবুকের কাজ)', path: '/sell/fb', icon: Facebook, color: 'text-blue-400 bg-blue-500/10 border-blue-500/20' },
    { name: 'Instagram Work (ইন্সটাগ্রামের কাজ)', path: '/sell/ig', icon: Instagram, color: 'text-pink-400 bg-pink-500/10 border-pink-500/20' },
    { name: 'Gift Code', path: '/gift-code', icon: Gift, color: 'text-purple-400 bg-purple-500/10 border-purple-500/20' },
    { name: 'Refer (রেফার)', path: '/refer', icon: Users, color: 'text-orange-400 bg-orange-500/10 border-orange-500/20' },
    { name: 'Leaderboard (লিডারবোর্ড)', path: '/leaderboard', icon: Trophy, color: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20' },
    { name: 'Profile (প্রোফাইল)', path: '/profile', icon: UserCircle, color: 'text-teal-400 bg-teal-500/10 border-teal-500/20' },
    { name: 'All History (অল হিস্টরি)', path: '/history', icon: HistoryIcon, color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20' }
  ];

  return (
    <div className="min-h-screen bg-slate-950 font-sans pb-24 relative overflow-x-hidden text-slate-100">
      {/* Background gradients */}
      <div className="absolute top-0 left-0 w-full h-[32rem] bg-gradient-to-b from-indigo-950 via-slate-950 to-transparent -z-10"></div>
      
      <header className="px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-4 max-w-7xl mx-auto flex justify-between items-center gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <img
            src="/assets/aistudio/Screenshot_2026-11-14-07-47-39-96_40deb401b9ffe8e1df2f1cc5ba480b12_9ab8eee9.jpg"
            alt="Task Top Marketing Logo"
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border border-amber-400/30 shadow-lg shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white to-indigo-200 tracking-tight truncate">
              টাস্ক টপ মার্কেটিং
            </h1>
            <p className="text-slate-400 font-bold text-xs sm:text-sm mt-0.5 truncate">
              স্বাগতম, {profile?.fullName || 'ইউজার'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {profile?.role === 'admin' && (
            <Link
              to="/admin"
              className="hidden md:inline-flex items-center gap-2 bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/30 px-4 py-2.5 rounded-2xl text-xs font-black transition shadow-lg"
            >
              Admin Panel
            </Link>
          )}
          <SiteMenu
            userName={profile?.fullName || 'ইউজার'}
            userEmail={profile?.email || user?.email || ''}
            balance={profile?.balance || 0}
            isAdmin={profile?.role === 'admin'}
            onLogout={logout}
          />
        </div>
      </header>

      <main className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-6">
        {/* Top Row: Balance + Banner/Notice Side-by-Side on Desktop */}
        <div className={`grid grid-cols-1 ${settings?.banner_url ? 'lg:grid-cols-12' : ''} gap-6 items-start`}>
          {/* Total Balance Card */}
          <motion.div 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className={`${settings?.banner_url ? 'lg:col-span-5' : ''} bg-slate-900/95 backdrop-blur-md p-6 sm:p-7 rounded-[2rem] shadow-xl border border-slate-800 flex flex-col justify-between`}
          >
            <div className="flex justify-between items-center gap-4 h-full">
               <div>
                  <p className="text-[10px] sm:text-xs text-slate-400 font-black uppercase tracking-wider mb-1.5">মোট ব্যালেন্স (Available Balance)</p>
                  <h2 className="text-3xl sm:text-4xl font-black text-indigo-400 flex items-baseline gap-1">
                    <span className="text-lg sm:text-xl font-normal text-slate-300">৳</span> {profile?.balance !== undefined ? profile.balance.toFixed(2) : '0.00'}
                  </h2>
               </div>
               <Link 
                 to="/withdraw" 
                 className="bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs sm:text-sm py-3.5 px-5 sm:px-6 rounded-2xl shadow-lg transition-all active:scale-95 flex items-center gap-1.5 shrink-0"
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
              className="lg:col-span-7 w-full rounded-[2rem] overflow-hidden shadow-lg border border-slate-850 bg-slate-900/80 relative touch-pan-x touch-pan-y select-none"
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
            className="w-full bg-slate-900/80 border border-slate-800 rounded-xl overflow-hidden shadow-md flex items-center"
          >
            <div className="bg-indigo-600 px-4 py-2.5 z-10 font-bold text-xs whitespace-nowrap shadow-xl">
              নোটিশ
            </div>
            <div className="overflow-hidden whitespace-nowrap flex-1 py-2.5">
              <div className="inline-block animate-[marquee_15s_linear_infinite] pl-full text-xs sm:text-sm font-medium text-slate-200">
                {settings.scrolling_notice}
              </div>
            </div>
          </motion.div>
        )}

        {/* Dynamic Grid of options: 2 cols on mobile, 3 on sm, 5 on desktop */}
        <motion.div 
           initial={{ opacity: 0, y: 15 }}
           animate={{ opacity: 1, y: 0 }}
           transition={{ delay: 0.2 }}
           className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5"
        >
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <Link 
                key={card.name} 
                to={card.path} 
                className="bg-slate-800/90 hover:bg-slate-800 p-4 sm:p-5 rounded-2xl shadow-md border border-slate-700/80 hover:border-indigo-500/40 flex flex-col items-center justify-center text-center gap-2.5 transition-all duration-300 hover:-translate-y-1"
              >
                <div className={`w-14 h-14 ${card.color} rounded-2xl flex items-center justify-center shadow-inner border`}>
                  <Icon className="w-7 h-7 sm:w-8 sm:h-8" />
                </div>
                <span className="font-bold text-white text-xs sm:text-sm tracking-tight">{card.name}</span>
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
            className="lg:col-span-7 bg-slate-900/50 border border-slate-850 p-6 sm:p-7 rounded-[2rem] shadow-md relative overflow-hidden flex flex-col justify-between"
          >
            <div className="absolute top-0 right-0 -mr-10 -mt-10 w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl"></div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white mb-1.5 relative z-10">রেফার করে ইনকাম করুন (Share &amp; Earn)</h3>
              <p className="text-xs sm:text-sm text-slate-400 font-bold mb-4 relative z-10">
                আপনার বন্ধুদের জিমেইল বিক্রি করতে রেফার করুন এবং প্রতি সফল রেফারেন্সে বোনাস পান ৳{settings?.referral_bonus || '0.00'}!
              </p>
            </div>
            
            <div className="flex gap-2 relative z-10">
              <input 
                type="text" 
                readOnly 
                value={referralLink} 
                className="flex-1 bg-slate-950 border border-slate-850 rounded-xl px-4 py-3 text-xs font-mono text-indigo-300 outline-none shadow-inner"
              />
              <button 
                onClick={handleCopy}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-3 rounded-xl font-bold shadow-md transition flex items-center justify-center shrink-0"
                title="লিংক কপি করুন"
              >
                {copied ? <Check className="w-5 h-5 text-emerald-400" /> : <Copy className="w-5 h-5" />}
              </button>
            </div>
          </motion.div>

          {/* Community & Admin Panel Card */}
          <div className="lg:col-span-5 bg-slate-900/50 border border-slate-850 p-6 sm:p-7 rounded-[2rem] shadow-md flex flex-col justify-between gap-4">
            <div className="space-y-3">
              {profile?.role === 'admin' && (
                <Link 
                  to="/admin" 
                  className="block w-full bg-indigo-600 hover:bg-indigo-700 text-white text-center font-black py-3.5 rounded-2xl shadow-xl hover:shadow-indigo-500/10 transition duration-300 border border-indigo-500/30 active:scale-[0.99] text-sm"
                >
                  Go to Admin Dashboard (অ্যাডমিন প্যানেল)
                </Link>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <a href={settings?.telegram_support_link || '#'} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 text-blue-400 px-4 py-3 rounded-xl transition text-xs sm:text-sm font-bold justify-center">
                  <Send className="w-4 h-4" /> Telegram Support
                </a>
                <a href={settings?.telegram_channel_link || '#'} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 text-blue-400 px-4 py-3 rounded-xl transition text-xs sm:text-sm font-bold justify-center">
                  <MessageCircle className="w-4 h-4" /> Telegram Channel
                </a>
              </div>
            </div>
            <p className="text-xs font-bold text-slate-500 text-center lg:text-right">© 2026 Task Top Marketing. All Rights Reserved.</p>
          </div>
        </div>
      </main>

      {/* Recovery Modal */}
      {showRecoveryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-slate-900 border border-rose-500/30 rounded-3xl max-w-md w-full shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
            <div className="bg-rose-500/10 p-6 flex flex-col items-center justify-center text-center border-b border-rose-500/20">
              <div className="w-16 h-16 bg-rose-500/20 rounded-full flex items-center justify-center mb-4 border border-rose-500/30 shadow-inner">
                <AlertTriangle className="w-8 h-8 text-rose-400" />
              </div>
              <h2 className="text-xl font-black text-rose-400">একাউন্ট রিকভারি নোটিশ!</h2>
            </div>
            <div className="p-6 space-y-6">
              <p className="text-sm font-bold text-slate-300 leading-relaxed text-center">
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
