import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { ArrowLeft, Users, Copy, Check, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { motion } from 'motion/react';
import { getUserReferralLink } from '../lib/telegramMiniApp';

export default function Refer() {
  const { profile } = useAuth();
  const [copied, setCopied] = useState(false);
  const [settings, setSettings] = useState<any>({
    referral_bonus: 5.00,
    referral_required_gmail_count: 1,
    referral_domain: 'tasktopmarketing.onrender.com'
  });
  const [loading, setLoading] = useState(true);
  const [referredUsers, setReferredUsers] = useState<any[]>([]);

  const setReferrals = (data: any[]) => {
    setReferredUsers(data || []);
  };

  const fetchMyReferrals = async () => {
    try {
      setLoading(true);
      // বর্তমান ইউজারের আইডি বের করা
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // ডাটাবেস থেকে রেফারেল এবং ইউজারের নাম/ইমেইল একসাথে টানা (নিরাপদ উপায়ে)
      let rows: any[] = [];
      const { data, error } = await supabase
        .from('referrals')
        .select(`
          id,
          referred_user_id,
          status,
          created_at,
          profiles!referred_user_id (
            full_name,
            email,
            telegram_username,
            auth_provider
          )
        `)
        .eq('referrer_id', user.id)
        .order('created_at', { ascending: false });

      if (!error && data) {
        rows = data;
      } else {
        // Fallback to my_referrals_view if referrals join fails
        const { data: viewData, error: viewError } = await supabase
          .from('my_referrals_view')
          .select('referral_id, referrer_id, referred_user_id, referral_status, created_at, referred_name, referred_email')
          .eq('referrer_id', user.id)
          .order('created_at', { ascending: false });

        if (viewError) throw viewError;
        rows = viewData || [];
      }

      // ডেটা সেট করা
      const uniqueReferrals = rows.filter((ref: any, index, self) => {
        const refProfile = Array.isArray(ref.profiles) ? ref.profiles[0] : ref.profiles;
        const refKey = ref.referred_user_id || refProfile?.email || ref.referred_email || ref.id || ref.referral_id || index;
        return index === self.findIndex((t: any, tIdx) => {
          const tProfile = Array.isArray(t.profiles) ? t.profiles[0] : t.profiles;
          const tKey = t.referred_user_id || tProfile?.email || t.referred_email || t.id || t.referral_id || tIdx;
          return tKey === refKey;
        });
      });
      setReferrals(uniqueReferrals);
    } catch (error) {
      console.error('Error fetching referrals:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const [{ data: sData }, { data: refRule }] = await Promise.all([
          supabase.from('system_settings').select('*').eq('id', 1).single(),
          supabase.from('page_rules').select('rules_text').eq('page_type', 'referral_settings').maybeSingle(),
        ]);

        let requiredGmail = Number(sData?.referral_required_gmail_count || 0);
        if ((!requiredGmail || requiredGmail < 1) && refRule?.rules_text) {
          try {
            const parsed = JSON.parse(refRule.rules_text);
            if (parsed?.required_gmail_count) {
              requiredGmail = Number(parsed.required_gmail_count);
            }
          } catch {}
        }

        if (sData) {
          setSettings({
            ...sData,
            referral_required_gmail_count: Math.max(1, Math.floor(requiredGmail || 1)),
          });
        }
      } catch (e) {
        console.error('Error fetching settings:', e);
      }
    };

    fetchSettings();
    fetchMyReferrals();
  }, [profile]);

  const requiredGmailCount = Math.max(1, Math.floor(Number(settings?.referral_required_gmail_count || 1)));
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-transparent dark:bg-slate-950 text-slate-900 dark:text-white transition-colors">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600 dark:text-indigo-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent dark:bg-slate-950 font-sans pb-20 relative text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <div className="absolute top-0 left-0 w-full h-64 bg-gradient-to-b from-indigo-100/70 via-slate-50 to-transparent dark:from-indigo-950/40 dark:via-transparent dark:to-transparent -z-10"></div>
      
      <header className="sticky top-0 z-10 backdrop-blur-md bg-white/85 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center gap-4">
          <Link to="/" className="p-3 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm transition"><ArrowLeft className="w-5 h-5 text-slate-700 dark:text-slate-300" /></Link>
          <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">Refer & Earn (রেফার)</h1>
        </div>
      </header>

      <div className="px-4 sm:px-6 lg:px-8 py-6 max-w-6xl mx-auto mt-2">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Invite Friends Card */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900/60 backdrop-blur-md border border-slate-200 dark:border-slate-850 p-6 sm:p-8 rounded-[2rem] shadow-lg dark:shadow-xl text-center">
             <div className="w-24 h-24 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner">
               <Users className="w-12 h-12" />
             </div>
             
             <h2 className="text-3xl font-black text-slate-900 dark:text-white mb-2">Invite Friends</h2>
             <p className="text-slate-600 dark:text-slate-400 font-bold text-xs sm:text-sm mb-6 leading-relaxed">
               আপনার রেফারেল লিংকটি বন্ধুদের সাথে শেয়ার করুন এবং রেফারকৃত বন্ধুর জিমেইল (Gmail) কাজ এপ্রুভ হলেই লাভ করুন <span className="text-indigo-600 dark:text-indigo-400 font-extrabold">৳{settings?.referral_bonus || '0.00'}</span> বোনাস!
             </p>
             
             <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-2xl p-4 flex gap-2 items-center">
               <input 
                 type="text" 
                 readOnly 
                 value={referralLink} 
                 className="flex-1 bg-transparent text-xs font-mono text-indigo-700 dark:text-indigo-300 outline-none truncate" 
               />
               <button 
                 onClick={handleCopy} 
                 className="bg-indigo-600 hover:bg-indigo-700 text-white p-3.5 rounded-xl transition shadow-md shrink-0"
                 title="কপি করুন"
               >
                  {copied ? <Check className="w-5 h-5 text-emerald-300 dark:text-emerald-400" /> : <Copy className="w-5 h-5" />}
               </button>
             </div>
          </div>

          {/* Right Column: Referrals List */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-850 p-6 sm:p-8 rounded-[2rem] shadow-lg dark:shadow-xl">
            <div className="flex items-center justify-between mb-4 border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-black text-slate-900 dark:text-white">আপনার রেফার তালিকা (Referrals)</h3>
              <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-3 py-1 rounded-full border border-indigo-500/20">
                মোট: {referredUsers.length}
              </span>
            </div>
            {referredUsers.length === 0 ? (
              <p className="text-xs sm:text-sm font-bold text-slate-500 text-center py-8">এখনো কাউকে রেফার করা হয়নি।</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {referredUsers.map((ref: any, i) => {
                  const profilesObj = Array.isArray(ref.profiles) ? ref.profiles[0] : ref.profiles;
                  const resolvedRef = {
                    ...ref,
                    profiles: profilesObj
                  };
                  const displayName = resolvedRef.profiles?.full_name || resolvedRef.referred_name || 'Unknown';
                  const email = resolvedRef.profiles?.email || resolvedRef.referred_email;
                  let maskedEmail = 'Unknown';
                  if (email && email.includes('@')) {
                    const [localPart, domain] = email.split('@');
                    if (localPart) {
                      const visibleLen = Math.max(1, Math.min(3, Math.floor(localPart.length / 2)));
                      maskedEmail = localPart.substring(0, visibleLen) + '***@' + domain;
                    } else {
                      maskedEmail = `***@${domain}`;
                    }
                  }
                  const isTgMember = resolvedRef.profiles?.auth_provider === 'telegram';
                  const tgHandle = resolvedRef.profiles?.telegram_username
                    ? `@${resolvedRef.profiles.telegram_username}`
                    : 'Telegram User';

                  const normalizedStatus = String(
                    resolvedRef.referral_status || resolvedRef.status || ''
                  ).trim().toLowerCase();
                  const isCompleted =
                    normalizedStatus === 'completed' ||
                    normalizedStatus === 'approved' ||
                    normalizedStatus === 'active';
                  const isPending = normalizedStatus === 'pending';
                  const isExpired =
                    normalizedStatus === 'expired' || normalizedStatus === 'rejected';

                  return (
                    <div key={resolvedRef.id || resolvedRef.referral_id || i} className="flex justify-between items-center bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800 gap-2">
                      <div className="flex flex-col gap-1 min-w-0">
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-300 truncate">{displayName}</p>
                        <p className="text-[11px] font-mono text-slate-500 truncate">
                          {isTgMember
                            ? tgHandle
                            : maskedEmail !== 'Unknown'
                              ? maskedEmail
                              : email || 'Unknown'}
                        </p>
                      </div>
                      <div className="shrink-0">
                        {isCompleted ? (
                          <span className="text-[10px] font-black text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-full border border-emerald-500/20">
                            সফল (Active)
                          </span>
                        ) : isPending ? (
                          <span
                            title={`${requiredGmailCount}টি জিমেইল কাজ এপ্রুভ হওয়ার জন্য অপেক্ষমান`}
                            className="text-[10px] font-black text-amber-700 dark:text-amber-400 bg-amber-500/10 px-3 py-1.5 rounded-full border border-amber-500/20"
                          >
                            অপেক্ষমান (Pending)
                          </span>
                        ) : isExpired ? (
                          <span className="text-[10px] font-black text-rose-700 dark:text-rose-400 bg-rose-500/10 px-3 py-1.5 rounded-full border border-rose-500/20">
                            ব্যর্থ (Expired)
                          </span>
                        ) : (
                          <span className="text-[10px] font-black text-amber-700 dark:text-amber-400 bg-amber-500/10 px-3 py-1.5 rounded-full border border-amber-500/20">
                            অপেক্ষমান (Pending)
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
