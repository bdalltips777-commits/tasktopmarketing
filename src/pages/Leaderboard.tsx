import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, Loader2, Trophy, Medal, Crown, Star, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { motion } from 'motion/react';

interface LeaderboardRow {
  user_id: string;
  full_name: string | null;
  telegram_username: string | null;
  auth_provider: string | null;
  active_referrals: number;
}

const ACTIVE_REFERRAL_STATUSES = new Set(['completed', 'approved', 'active']);

export default function Leaderboard() {
  const { profile } = useAuth();
  const [leaders, setLeaders] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchLeaderboard();
  }, []);

  const fetchLeaderboard = async () => {
    setLoading(true);
    setError('');

    try {
      // Primary source: Supabase view `referral_leaderboard`
      const { data: viewData, error: viewError } = await supabase
        .from('referral_leaderboard')
        .select('user_id, full_name, telegram_username, auth_provider, active_referrals')
        .gte('active_referrals', 1)
        .order('active_referrals', { ascending: false });

      if (!viewError && Array.isArray(viewData)) {
        const cleaned = viewData
          .map((row: any) => ({
            user_id: String(row.user_id || ''),
            full_name: row.full_name ?? null,
            telegram_username: row.telegram_username ?? null,
            auth_provider: row.auth_provider ?? null,
            active_referrals: Number(row.active_referrals || 0),
          }))
          .filter((row) => Boolean(row.user_id) && row.active_referrals >= 1)
          .sort((a, b) => b.active_referrals - a.active_referrals);

        setLeaders(cleaned);
        return;
      }

      // Fallback ONLY if the `referral_leaderboard` view is not created yet
      const isMissingView =
        viewError &&
        (viewError.code === '42P01' ||
          viewError.code === 'PGRST205' ||
          viewError.message?.toLowerCase().includes('referral_leaderboard') ||
          viewError.message?.toLowerCase().includes('schema cache'));

      if (!isMissingView && viewError) {
        throw viewError;
      }

      const { data: settingsData } = await supabase
        .from('leaderboard_settings')
        .select('last_reset_at')
        .maybeSingle();

      const resetTime = settingsData?.last_reset_at || '2000-01-01T00:00:00Z';

      const { data: referralsData, error: refError } = await supabase
        .from('referrals')
        .select('referrer_id, status, created_at')
        .gte('created_at', resetTime);

      if (refError) throw refError;

      const counts: Record<string, number> = {};
      (referralsData || []).forEach((ref: any) => {
        const normalizedStatus = String(ref.status || '').trim().toLowerCase();
        // Pending referrals NEVER count as active referrals
        if (!ACTIVE_REFERRAL_STATUSES.has(normalizedStatus)) return;
        if (!ref.referrer_id) return;
        counts[ref.referrer_id] = (counts[ref.referrer_id] || 0) + 1;
      });

      const qualifiedUserIds = Object.keys(counts).filter((id) => counts[id] >= 1);

      if (qualifiedUserIds.length === 0) {
        setLeaders([]);
        return;
      }

      const { data: profilesData, error: profError } = await supabase
        .from('profiles')
        .select('id, full_name, telegram_username, auth_provider')
        .in('id', qualifiedUserIds);

      if (profError) throw profError;

      const profileMap = new Map<string, any>();
      (profilesData || []).forEach((p: any) => {
        profileMap.set(p.id, p);
      });

      const fallbackLeaders: LeaderboardRow[] = qualifiedUserIds
        .map((uid) => {
          const p = profileMap.get(uid);
          return {
            user_id: uid,
            full_name: p?.full_name ?? null,
            telegram_username: p?.telegram_username ?? null,
            auth_provider: p?.auth_provider ?? null,
            active_referrals: counts[uid] || 0,
          };
        })
        .filter((row) => row.active_referrals >= 1)
        .sort((a, b) => b.active_referrals - a.active_referrals);

      setLeaders(fallbackLeaders);
    } catch (e: any) {
      console.error('Error fetching leaderboard', e);
      setError(e?.message || 'লিডারবোর্ড লোড করতে সমস্যা হয়েছে।');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-transparent dark:bg-slate-950 font-sans text-slate-900 dark:text-slate-100 pb-24 relative overflow-hidden">
      {/* Background elements */}
      <div className="absolute top-[-10%] left-[-10%] w-[120%] h-[500px] bg-[radial-gradient(ellipse_at_top,rgba(234,179,8,0.12),transparent_70%)] -z-10 pointer-events-none"></div>
      <div className="absolute top-20 left-1/4 w-96 h-96 bg-yellow-500/5 blur-[120px] rounded-full -z-10 animate-pulse pointer-events-none"></div>

      <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/80 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-900/80 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              to="/dashboard"
              className="p-3 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm transition active:scale-95"
            >
              <ArrowLeft className="w-5 h-5 text-slate-700 dark:text-slate-300" />
            </Link>
            <div className="flex flex-col">
              <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Trophy className="w-5 h-5 text-yellow-500" />
                Leaderboard
              </h1>
              <p className="text-[10px] text-amber-600 dark:text-yellow-500/80 uppercase tracking-widest font-bold">
                Top Active Referrers
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className="px-4 sm:px-6 lg:px-8 pt-8 pb-12 max-w-6xl mx-auto space-y-6">
        {error && (
          <div className="max-w-xl mx-auto p-4 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold rounded-2xl text-center">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center p-20 gap-4">
            <Loader2 className="w-10 h-10 animate-spin text-yellow-500" />
            <p className="text-slate-500 font-medium animate-pulse">Loading rankings...</p>
          </div>
        ) : leaders.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-xl mx-auto text-center p-12 bg-white dark:bg-slate-900/50 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-[2.5rem] shadow-xl dark:shadow-2xl relative overflow-hidden"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.03),transparent)]"></div>
            <Trophy className="w-20 h-20 text-slate-300 dark:text-slate-700 mx-auto mb-6" />
            <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-2">No Active Leaders Yet</h3>
            <p className="text-slate-600 dark:text-slate-400 font-medium text-base leading-relaxed max-w-xs mx-auto">
              এখনো কোনো সফল (Active) রেফার লিডারবোর্ডে নেই। আপনার রেফার করা বন্ধু অন্তত ১টি কাজ সম্পন্ন করলেই আপনার নাম এখানে দেখাবে!
            </p>
          </motion.div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
            {leaders.map((leader, idx) => {
              const rank = idx + 1;
              const isFirst = rank === 1;
              const isSecond = rank === 2;
              const isThird = rank === 3;
              const isCurrentUser = Boolean(profile?.id && profile.id === leader.user_id);

              const cleanUsername = leader.telegram_username
                ? leader.telegram_username.replace(/^@/, '').trim()
                : '';
              const displayName =
                leader.full_name?.trim() ||
                (cleanUsername ? `@${cleanUsername}` : 'Top Referrer');

              let cardBg = 'bg-white dark:bg-slate-900/80';
              let borderColor = isCurrentUser
                ? 'border-indigo-500/70 dark:border-indigo-400/60'
                : 'border-slate-200 dark:border-slate-800';
              let badgeColor = 'text-slate-500';
              let shadow = 'shadow-sm dark:shadow-lg';

              if (isFirst) {
                cardBg =
                  'bg-gradient-to-br from-yellow-50 to-amber-50/40 dark:from-yellow-900/20 dark:to-slate-900 border-yellow-400/50 dark:border-yellow-500/30';
                borderColor = 'border-yellow-400/60 dark:border-yellow-500/50';
                badgeColor = 'text-amber-600 dark:text-yellow-400';
                shadow = 'shadow-xl shadow-yellow-500/10 dark:shadow-2xl dark:shadow-yellow-900/20';
              } else if (isSecond) {
                cardBg =
                  'bg-gradient-to-br from-slate-100 to-white dark:from-slate-800/40 dark:to-slate-900 border-slate-300 dark:border-slate-400/20';
                borderColor = 'border-slate-300 dark:border-slate-400/30';
                badgeColor = 'text-slate-600 dark:text-slate-300';
                shadow = 'shadow-md dark:shadow-xl dark:shadow-slate-900/50';
              } else if (isThird) {
                cardBg =
                  'bg-gradient-to-br from-amber-50 to-orange-50/30 dark:from-amber-900/20 dark:to-slate-900 border-amber-300 dark:border-amber-700/20';
                borderColor = 'border-amber-300 dark:border-amber-700/30';
                badgeColor = 'text-amber-700 dark:text-amber-600';
                shadow = 'shadow-md dark:shadow-xl dark:shadow-amber-900/10';
              }

              return (
                <motion.div
                  key={leader.user_id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05, type: 'spring', stiffness: 300, damping: 24 }}
                  className={`${
                    isFirst ? 'md:col-span-2 lg:col-span-3' : ''
                  } relative overflow-hidden rounded-[2rem] border ${borderColor} ${cardBg} ${shadow} backdrop-blur-xl transition-all hover:scale-[1.01] cursor-default`}
                >
                  {isFirst && (
                    <>
                      <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-yellow-400 to-transparent opacity-50"></div>
                      <div className="absolute -top-24 -right-24 w-48 h-48 bg-yellow-500/20 blur-[60px] rounded-full pointer-events-none"></div>
                    </>
                  )}
                  {isSecond && (
                    <div className="absolute -top-24 -right-24 w-48 h-48 bg-slate-400/10 blur-[60px] rounded-full pointer-events-none"></div>
                  )}
                  {isThird && (
                    <div className="absolute -top-24 -right-24 w-48 h-48 bg-amber-600/10 blur-[60px] rounded-full pointer-events-none"></div>
                  )}

                  <div
                    className={`p-4 ${
                      isFirst ? 'sm:p-8' : 'sm:p-5'
                    } flex items-center gap-4 sm:gap-6 relative z-10`}
                  >
                    {/* Rank / Serial Badge */}
                    <div
                      className={`shrink-0 flex flex-col items-center justify-center ${
                        isFirst
                          ? 'w-16 h-16 sm:w-20 sm:h-20 bg-yellow-500/10 border border-yellow-500/30 shadow-[0_0_15px_rgba(234,179,8,0.2)]'
                          : isSecond
                          ? 'w-14 h-14 bg-slate-200/70 dark:bg-slate-400/10 border border-slate-300 dark:border-slate-400/20'
                          : isThird
                          ? 'w-14 h-14 bg-amber-500/10 border border-amber-300 dark:border-amber-700/20'
                          : 'w-12 h-12 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800'
                      } rounded-2xl`}
                    >
                      {isFirst ? (
                        <>
                          <Crown className={`w-7 h-7 sm:w-8 sm:h-8 ${badgeColor} drop-shadow-md`} />
                          <span className={`text-[10px] sm:text-xs font-black ${badgeColor} leading-none mt-1`}>
                            #{rank}
                          </span>
                        </>
                      ) : isSecond ? (
                        <>
                          <Medal className={`w-5 h-5 sm:w-6 sm:h-6 ${badgeColor}`} />
                          <span className={`text-[10px] font-black ${badgeColor} leading-none mt-0.5`}>
                            #{rank}
                          </span>
                        </>
                      ) : isThird ? (
                        <>
                          <Medal className={`w-5 h-5 sm:w-6 sm:h-6 ${badgeColor}`} />
                          <span className={`text-[10px] font-black ${badgeColor} leading-none mt-0.5`}>
                            #{rank}
                          </span>
                        </>
                      ) : (
                        <span className={`text-lg sm:text-xl font-black ${badgeColor}`}>#{rank}</span>
                      )}
                    </div>

                    {/* User Info */}
                    <div className="flex-1 min-w-0">
                      {isFirst && (
                        <div className="flex items-center gap-1.5 mb-1">
                          <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-yellow-500" />
                          <span className="text-[10px] sm:text-xs font-black text-amber-700 dark:text-yellow-500 uppercase tracking-widest">
                            Champion (Gold)
                          </span>
                        </div>
                      )}
                      {isSecond && (
                        <div className="flex items-center gap-1.5 mb-1">
                          <Sparkles className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                          <span className="text-[10px] sm:text-xs font-black text-slate-600 dark:text-slate-300 uppercase tracking-widest">
                            Runner Up (Silver)
                          </span>
                        </div>
                      )}
                      {isThird && (
                        <div className="flex items-center gap-1.5 mb-1">
                          <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-600" />
                          <span className="text-[10px] sm:text-xs font-black text-amber-700 dark:text-amber-600 uppercase tracking-widest">
                            Second Runner Up (Bronze)
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-2 min-w-0">
                        <h3
                          className={`${
                            isFirst
                              ? 'text-lg sm:text-2xl text-slate-900 dark:text-white'
                              : 'text-base sm:text-lg text-slate-800 dark:text-slate-200'
                          } font-black truncate`}
                        >
                          {displayName}
                        </h3>
                        {isCurrentUser && (
                          <span className="shrink-0 text-[10px] font-black px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/25">
                            You
                          </span>
                        )}
                      </div>
                      {leader.auth_provider === 'telegram' && cleanUsername && (
                        <p className="text-xs font-bold text-sky-600 dark:text-sky-400 truncate mt-0.5">
                          @{cleanUsername}
                        </p>
                      )}
                    </div>

                    {/* Active Referrals Score */}
                    <div
                      className={`shrink-0 flex flex-col items-center justify-center ${
                        isFirst
                          ? 'bg-yellow-500/10 border border-yellow-400/30 dark:border-yellow-500/20 px-5 py-3 sm:px-8 sm:py-4'
                          : 'bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800/50 px-4 py-2 sm:px-5 sm:py-3'
                      } rounded-2xl text-center`}
                    >
                      <p
                        className={`text-[10px] sm:text-xs ${
                          isFirst ? 'text-amber-700 dark:text-yellow-500/80' : 'text-slate-500'
                        } font-black uppercase tracking-wider mb-0.5 sm:mb-1`}
                      >
                        Active Referrals
                      </p>
                      <p
                        className={`${
                          isFirst
                            ? 'text-2xl sm:text-4xl text-amber-600 dark:text-yellow-400'
                            : 'text-xl sm:text-2xl text-slate-700 dark:text-slate-300'
                        } font-black flex items-center gap-1`}
                      >
                        {leader.active_referrals}
                        {isFirst && (
                          <Star className="w-4 h-4 sm:w-5 sm:h-5 text-yellow-500 fill-yellow-500 opacity-80" />
                        )}
                      </p>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
