import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { getClientIP, getDeviceSummary } from '../lib/ipUtils';
import { sendTelegramMessage, escapeTelegramHtml, formatBdTime } from '../lib/telegram';
import { isAdminEmail, isAdminRecord } from '../lib/adminAccess';
import {
  getTelegramInitData,
  getTelegramStartParam,
  isTelegramMiniAppEnv,
  prepareTelegramWebApp,
} from '../lib/telegramMiniApp';
import LogoutConfirmModal from '../components/LogoutConfirmModal';
import { PRESENCE_HEARTBEAT_INTERVAL_MS, sendPresenceHeartbeat } from '../lib/presence';

export type PanelMode = 'admin' | 'user';
const PANEL_MODE_STORAGE_KEY = 'ttm_panel_mode';
const SUPPORT_USER_STORAGE_KEY = 'ttm_support_user_id';

export interface Profile {
  id: string;
  fullName: string;
  email: string;
  role: string;
  balance: number;
  referralCode: string;
  referredBy: string | null;
  phoneNumber: string;
  isBlocked?: boolean;
  isVerified?: boolean;
  show_recovery_modal?: boolean;
  lastIp?: string;
  lastSeenAt?: string | null;
  telegramId?: string | null;
  telegramUsername?: string | null;
  authProvider?: string;
}

interface AuthContextType {
  user: any | null;
  profile: Profile | null;
  realProfile: Profile | null;
  supportTargetProfile: Profile | null;
  isSupportMode: boolean;
  isRealAdmin: boolean;
  isAdmin: boolean;
  isTelegramMiniApp: boolean;
  panelMode: PanelMode;
  switchPanelMode: (mode: PanelMode) => void;
  enterSupportMode: (targetUserOrId: any) => Promise<void>;
  exitSupportMode: () => void;
  loading: boolean;
  authError: string | null;
  signInWithEmail: (email: string, password: string) => Promise<any>;
  signUpWithEmail: (email: string, password: string, fullName: string, referredBy?: string | null) => Promise<any>;
  retryTelegramAuth: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function generateReferralCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function mapProfileRow(profileRow: any): Profile {
  const emailLower = String(profileRow?.email || '').toLowerCase();
  const resolvedRole = isAdminEmail(emailLower) ? 'admin' : (profileRow?.role || 'user');
  const isVerifiedAdmin = resolvedRole === 'admin';
  return {
    id: profileRow.id,
    fullName: profileRow.full_name || '',
    email: profileRow.email || '',
    role: resolvedRole,
    balance: Number(profileRow.wallet_balance || 0),
    referralCode: profileRow.referral_code || '',
    referredBy: profileRow.referred_by || null,
    phoneNumber: profileRow.phone_number || '',
    isBlocked: isVerifiedAdmin ? false : Boolean(profileRow.is_blocked),
    isVerified: Boolean(profileRow.is_verified),
    show_recovery_modal: isVerifiedAdmin ? false : Boolean(profileRow.show_recovery_modal),
    lastIp: profileRow.last_ip || '',
    lastSeenAt: profileRow.last_seen_at || null,
    telegramId: profileRow.telegram_id || null,
    telegramUsername: profileRow.telegram_username || null,
    authProvider: profileRow.auth_provider || 'email',
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallbackMessage = 'Request timed out'): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(fallbackMessage)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function queryProfileRowWithRetry(userId: string, maxAttempts = 2): Promise<{ data: any[] | null; error: any }> {
  if (!isSupabaseConfigured) {
    return {
      data: null,
      error: new Error('Supabase configuration is missing.'),
    };
  }

  let lastError: any = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeoutMs = attempt === 1 ? 12000 : 15000;
    const abortTimer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const { data, error } = await withTimeout(
        Promise.resolve(
          supabase
            .from('profiles')
            .select('*')
            .eq('id', userId)
            .abortSignal(controller.signal)
        ),
        timeoutMs + 1000,
        'Profile fetch timed out'
      );

      clearTimeout(abortTimer);

      if (error) {
        const msg = String(error.message || '').toLowerCase();
        const isTransient =
          msg.includes('abort') ||
          msg.includes('timed out') ||
          msg.includes('failed to fetch') ||
          msg.includes('network');

        if (isTransient && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        return { data: null, error };
      }

      return { data, error: null };
    } catch (err: any) {
      clearTimeout(abortTimer);
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
    }
  }

  return {
    data: null,
    error: lastError || new Error('Profile fetch timed out'),
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [supportTargetProfile, setSupportTargetProfile] = useState<Profile | null>(null);
  const [isTelegramMiniApp, setIsTelegramMiniApp] = useState<boolean>(() => isTelegramMiniAppEnv());
  const [panelMode, setPanelMode] = useState<PanelMode>('user');
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const syncSeqRef = React.useRef(0);
  const profileRef = React.useRef<Profile | null>(null);
  const supportTargetRef = React.useRef<Profile | null>(null);
  const manualSignInRef = React.useRef(false);
  const inFlightSyncRef = React.useRef<{ userId: string; promise: Promise<Profile | null> } | null>(null);

  const setSupportTargetState = (next: Profile | null) => {
    supportTargetRef.current = next;
    setSupportTargetProfile(next);
  };

  const resolveInitialAdminPanelMode = (): PanelMode => {
    try {
      const saved = sessionStorage.getItem(PANEL_MODE_STORAGE_KEY);
      if (saved === 'user' || saved === 'admin') {
        return saved;
      }
    } catch {}
    return 'admin';
  };

  const setProfileState = (next: Profile | null | ((prev: Profile | null) => Profile | null)) => {
    const prev = profileRef.current;
    const resolved = typeof next === 'function' ? next(prev) : next;
    profileRef.current = resolved;
    setProfile(resolved);

    if (!resolved || !isAdminRecord(resolved)) {
      setPanelMode('user');
      setSupportTargetState(null);
      try {
        sessionStorage.removeItem(PANEL_MODE_STORAGE_KEY);
        sessionStorage.removeItem(SUPPORT_USER_STORAGE_KEY);
      } catch {}
    } else if (!prev || !isAdminRecord(prev)) {
      setPanelMode(resolveInitialAdminPanelMode());
    }
  };

  const switchPanelMode = (nextMode: PanelMode) => {
    // Strictly allow panel switching for verified admin accounts only
    if (!isAdminRecord(profileRef.current)) {
      setPanelMode('user');
      return;
    }
    if (nextMode === 'admin' && supportTargetRef.current) {
      setSupportTargetState(null);
      try {
        sessionStorage.removeItem(SUPPORT_USER_STORAGE_KEY);
      } catch {}
    }
    setPanelMode(nextMode);
    try {
      sessionStorage.setItem(PANEL_MODE_STORAGE_KEY, nextMode);
    } catch {}
  };

  const fetchTargetProfileById = async (targetUserId: string): Promise<Profile | null> => {
    if (!targetUserId) return null;
    try {
      const { data, error } = await queryProfileRowWithRetry(targetUserId, 2);
      if (error || !data || data.length === 0) return null;
      return mapProfileRow(data[0]);
    } catch {
      return null;
    }
  };

  const enterSupportMode = async (targetUserOrId: any): Promise<void> => {
    // Strict security check: ONLY verified admin accounts may activate Support Mode
    if (!isAdminRecord(profileRef.current)) {
      return;
    }

    const targetId = typeof targetUserOrId === 'string' ? targetUserOrId : targetUserOrId?.id;
    if (!targetId) return;

    // Immediately hydrate with passed row if available for crisp UX, then refresh from DB
    if (typeof targetUserOrId === 'object' && targetUserOrId?.id) {
      setSupportTargetState(mapProfileRow(targetUserOrId));
    }

    const freshTarget = await fetchTargetProfileById(targetId);
    if (freshTarget) {
      setSupportTargetState(freshTarget);
    } else if (typeof targetUserOrId !== 'object' || !targetUserOrId?.id) {
      return;
    }

    try {
      sessionStorage.setItem(SUPPORT_USER_STORAGE_KEY, targetId);
      sessionStorage.setItem(PANEL_MODE_STORAGE_KEY, 'user');
    } catch {}
    setPanelMode('user');
  };

  const exitSupportMode = () => {
    setSupportTargetState(null);
    try {
      sessionStorage.removeItem(SUPPORT_USER_STORAGE_KEY);
      if (isAdminRecord(profileRef.current)) {
        sessionStorage.setItem(PANEL_MODE_STORAGE_KEY, 'admin');
      }
    } catch {}
    if (isAdminRecord(profileRef.current)) {
      setPanelMode('admin');
    }
  };

  const fetchProfileData = async (authUser: any): Promise<Profile | null> => {
    const userId = authUser?.id;
    if (!userId) return null;

    try {
      const { data, error } = await queryProfileRowWithRetry(userId, 2);

      if (error) {
        const msg = String(error.message || '');
        const isTimeout =
          msg.toLowerCase().includes('timed out') ||
          msg.toLowerCase().includes('abort');

        if (msg.includes('relation "public.profiles" does not exist') || error.code === '42P01') {
          setAuthError('Error: Supabase Database tables are not set up. Please run the SQL setup script from SUPABASE_SETUP.sql in your Supabase SQL Editor.');
        } else if (isTimeout) {
          console.warn('Profile fetch timed out after retry.');
          setAuthError('সার্ভার থেকে প্রোফাইল লোড হতে সময় লাগছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
        } else {
          setAuthError(`Profile fetch failed: ${msg}`);
        }
        return null;
      }

      if (!data || data.length === 0) {
        const email = authUser.email || '';
        const role = isAdminEmail(email) ? 'admin' : 'user';
        const refCode = generateReferralCode();

        let referredBy = null;
        const storedRef = localStorage.getItem('referred_by_code');
        if (storedRef) {
          try {
            const { data: referrer } = await supabase
              .from('profiles')
              .select('id')
              .eq('referral_code', storedRef.toUpperCase().trim());
            if (referrer && referrer.length > 0 && referrer[0].id !== userId) {
              referredBy = referrer[0].id;
            }
          } catch (e) {
            console.warn('Error fetching referrer:', e);
          }
        }

        const newProfileObj = {
          id: userId,
          email: email,
          full_name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || email.split('@')[0],
          role: role,
          wallet_balance: 0.00,
          referral_code: refCode,
          referred_by: referredBy,
          phone_number: '',
          is_blocked: false
        };

        const { error: insertError } = await supabase.from('profiles').insert(newProfileObj);
        if (insertError) {
          setAuthError(`Profile creation failed: ${insertError.message}`);
          return null;
        }

        return {
          id: newProfileObj.id,
          fullName: newProfileObj.full_name,
          email: newProfileObj.email,
          role: newProfileObj.role,
          balance: newProfileObj.wallet_balance,
          referralCode: newProfileObj.referral_code,
          referredBy: newProfileObj.referred_by,
          phoneNumber: newProfileObj.phone_number,
          isBlocked: false,
          isVerified: false,
          show_recovery_modal: false,
          lastIp: ''
        };
      }

      const profileRow = { ...data[0] };
      const emailLower = (profileRow.email || '').toLowerCase();
      const resolvedRole = isAdminEmail(emailLower) ? 'admin' : (profileRow.role || 'user');
      const isVerifiedAdmin = resolvedRole === 'admin';

      const isRecentlyCreatedAccount = profileRow.created_at
        ? (Date.now() - new Date(profileRow.created_at).getTime()) < 5 * 60 * 1000
        : false;

      if (
        !profileRow.referred_by &&
        profileRow.auth_provider !== 'telegram' &&
        !isTelegramMiniAppEnv() &&
        isRecentlyCreatedAccount
      ) {
        const storedRef = localStorage.getItem('referred_by_code');
        if (storedRef) {
          try {
            const { data: referrer } = await supabase
              .from('profiles')
              .select('id')
              .eq('referral_code', storedRef.toUpperCase().trim());
            if (referrer && referrer.length > 0 && referrer[0].id !== userId) {
              const referrerId = referrer[0].id;
              const { error: updateProfileErr } = await supabase
                .from('profiles')
                .update({ referred_by: referrerId })
                .eq('id', userId);
              if (!updateProfileErr) {
                profileRow.referred_by = referrerId;
                await supabase
                  .from('referrals')
                  .upsert(
                    { referrer_id: referrerId, referred_user_id: userId, status: 'Pending' },
                    { onConflict: 'referred_user_id', ignoreDuplicates: true }
                  );
                localStorage.removeItem('referred_by_code');
              }
            }
          } catch (e) {}
        }
      }

      // Ensure admin accounts always retain admin role and can NEVER remain blocked in DB
      if (isVerifiedAdmin && (profileRow.role !== 'admin' || profileRow.is_blocked)) {
        supabase
          .from('profiles')
          .update({ role: 'admin', is_blocked: false })
          .eq('id', userId)
          .then(() => {});
      }

      return {
        id: profileRow.id,
        fullName: profileRow.full_name || '',
        email: profileRow.email || '',
        role: resolvedRole,
        balance: Number(profileRow.wallet_balance || 0),
        referralCode: profileRow.referral_code || '',
        referredBy: profileRow.referred_by || null,
        phoneNumber: profileRow.phone_number || '',
        isBlocked: isVerifiedAdmin ? false : Boolean(profileRow.is_blocked),
        isVerified: Boolean(profileRow.is_verified),
        show_recovery_modal: isVerifiedAdmin ? false : (profileRow.show_recovery_modal || false),
        lastIp: profileRow.last_ip || '',
        lastSeenAt: profileRow.last_seen_at || null,
        telegramId: profileRow.telegram_id || null,
        telegramUsername: profileRow.telegram_username || null,
        authProvider: profileRow.auth_provider || 'email',
      };
    } catch (e: any) {
      console.warn('Error in fetchProfileData:', e?.message || e);
      setAuthError(e?.message || 'Could not load user profile');
      return null;
    }
  };

  const fetchProfileDeduplicated = (authUser: any, forceFresh = false): Promise<Profile | null> => {
    const userId = authUser?.id;
    if (!forceFresh && inFlightSyncRef.current && inFlightSyncRef.current.userId === userId) {
      return inFlightSyncRef.current.promise;
    }
    const promise = fetchProfileData(authUser).finally(() => {
      if (inFlightSyncRef.current?.promise === promise) {
        inFlightSyncRef.current = null;
      }
    });
    inFlightSyncRef.current = { userId, promise };
    return promise;
  };

  const refreshProfile = async () => {
    try {
      const { data: { session } } = await withTimeout(
        supabase.auth.getSession(),
        10000,
        'Session check timed out'
      );
      if (session?.user) {
        setAuthError(null);
        const p = await fetchProfileDeduplicated(session.user, true);
        if (p && (!p.isBlocked || isAdminRecord(p))) {
          setUser(session.user);
          setProfileState(p);
          if (isAdminRecord(p) && supportTargetRef.current?.id) {
            const refreshedTarget = await fetchTargetProfileById(supportTargetRef.current.id);
            if (refreshedTarget) {
              setSupportTargetState(refreshedTarget);
            }
          }
        }
      } else {
        setAuthError(null);
        setUser(null);
        setProfileState(null);
        setSupportTargetState(null);
      }
    } catch (e: any) {
      console.warn('Error refreshing profile:', e?.message || e);
      setAuthError('সার্ভার থেকে প্রোফাইল লোড হতে সময় লাগছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    }
  };

  useEffect(() => {
    let mounted = true;

    const resolveSession = async (session: any) => {
      const seq = ++syncSeqRef.current;

      if (!session?.user) {
        if (mounted && seq === syncSeqRef.current) {
          setUser(null);
          setProfileState(null);
          setLoading(false);
        }
        return;
      }

      try {
        const p = await fetchProfileDeduplicated(session.user);
        if (!mounted || seq !== syncSeqRef.current) return;

        if (p?.isBlocked && !isAdminRecord(p)) {
          supabase.auth.signOut().catch(() => {});
          setUser(null);
          setProfileState(null);
          setLoading(false);
          if (isTelegramMiniAppEnv()) {
            setAuthError('ACCOUNT_SUSPENDED');
          } else if (window.location.pathname !== '/login') {
            window.location.href = '/login?suspended=true';
          }
          return;
        }

        if (p) {
          setAuthError(null);
          setUser(session.user);
          setProfileState(p);

          // Re-hydrate Admin Support Mode target on reload for verified admins only
          if (isAdminRecord(p)) {
            let savedSupportId: string | null = null;
            try {
              savedSupportId = sessionStorage.getItem(SUPPORT_USER_STORAGE_KEY);
            } catch {}
            if (savedSupportId && savedSupportId !== p.id) {
              fetchTargetProfileById(savedSupportId).then((targetProf) => {
                if (mounted && targetProf && isAdminRecord(profileRef.current)) {
                  setSupportTargetState(targetProf);
                  setPanelMode('user');
                }
              }).catch(() => {});
            }
          }

          // Quietly sync active session IP once per browser session so Admin User list shows IP
          const sessionIpKey = `ttm_ip_synced_${session.user.id}`;
          let alreadySynced = false;
          try {
            alreadySynced = Boolean(sessionStorage.getItem(sessionIpKey));
          } catch {}

          if (!alreadySynced) {
            try {
              sessionStorage.setItem(sessionIpKey, '1');
            } catch {}
            getClientIP(false).then((ip) => {
              if (!mounted || !ip || ip === 'Unknown') return;
              supabase
                .from('profiles')
                .update({ last_ip: ip })
                .eq('id', session.user.id)
                .then(({ error: ipErr }) => {
                  if (!ipErr && mounted) {
                    setProfileState((prev) => (prev && prev.id === session.user.id ? { ...prev, lastIp: ip } : prev));
                  }
                });
            }).catch(() => {});
          }
        } else {
          setUser(session.user);
        }
      } catch (err: any) {
        console.warn('Session resolution error:', err?.message || err);
        if (mounted && seq === syncSeqRef.current) {
          setAuthError(err?.message || 'Authentication error');
        }
      } finally {
        if (mounted && seq === syncSeqRef.current) {
          setLoading(false);
        }
      }
    };

    const authenticateTelegramMiniApp = async () => {
      const initData = getTelegramInitData();
      if (!initData) return;

      prepareTelegramWebApp();
      setIsTelegramMiniApp(true);
      setAuthError(null);
      setLoading(true);
      manualSignInRef.current = true;

      try {
        const startParam = getTelegramStartParam();
        const { data, error } = await withTimeout(
          supabase.functions.invoke('telegram-auth', {
            body: { initData, start_param: startParam, startParam },
          }),
          20000,
          'টেলিগ্রাম ভেরিফিকেশন টাইমআউট হয়েছে। আবার চেষ্টা করুন।'
        );

        if (error) {
          let errMessage = error.message || 'Telegram authentication failed.';
          try {
            const ctx = (error as any).context;
            if (ctx && typeof ctx.json === 'function') {
              const parsed = await ctx.json();
              if (parsed?.error) {
                errMessage = parsed.error;
              }
            }
          } catch {}
          throw new Error(errMessage);
        }

        const accessToken = data?.session?.access_token;
        const refreshToken = data?.session?.refresh_token;

        if (!accessToken || !refreshToken) {
          throw new Error(data?.error || 'সার্ভার থেকে ভ্যালিড সেশন পাওয়া যায়নি।');
        }

        const { data: sessionData, error: setSessionErr } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (setSessionErr || !sessionData.session) {
          throw new Error(setSessionErr?.message || 'Failed to apply Telegram session.');
        }

        if (mounted) {
          await resolveSession(sessionData.session);
        }
      } catch (err: any) {
        console.warn('Telegram Mini App auto-login failed:', err?.message || err);
        if (mounted) {
          setUser(null);
          setProfileState(null);
          setAuthError(err?.message || 'টেলিগ্রাম দিয়ে স্বয়ংক্রিয় লগইন করা যায়নি।');
          setLoading(false);
        }
      } finally {
        manualSignInRef.current = false;
      }
    };

    // Hard safety fallback so initial loader never gets permanently stuck
    const safetyTimer = setTimeout(() => {
      if (mounted) {
        setLoading(false);
      }
    }, 28000);

    // Keep onAuthStateChange callback 100% synchronous to avoid GoTrueClient lock deadlocks
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT' || !session?.user) {
        syncSeqRef.current++;
        setAuthError(null);
        setUser(null);
        setProfileState(null);
        setLoading(false);
        return;
      }

      // Skip redundant profile refetch if signInWithEmail or Telegram auth is already handling login
      if (event === 'SIGNED_IN' && manualSignInRef.current) {
        return;
      }

      // Inside Telegram Mini App, never auto-hydrate a non-Telegram website session
      if (isTelegramMiniAppEnv() && !String(session.user.email || '').endsWith('@telegram.tasktop.local')) {
        return;
      }

      // On background token refresh, keep already-loaded profile intact
      if (event === 'TOKEN_REFRESHED' && profileRef.current?.id === session.user.id) {
        setUser(session.user);
        return;
      }

      // INITIAL_SESSION is handled alongside initSession cleanly via deduplication
      setTimeout(() => {
        if (mounted) {
          resolveSession(session);
        }
      }, 0);
    });

    const initSession = async () => {
      try {
        if (isTelegramMiniAppEnv()) {
          await authenticateTelegramMiniApp();
          return;
        }

        setIsTelegramMiniApp(false);
        const { data: { session }, error } = await withTimeout(
          supabase.auth.getSession(),
          10000,
          'Session check timed out'
        );
        if (error) {
          throw error;
        }
        if (mounted) {
          await resolveSession(session);
        }
      } catch (err: any) {
        console.warn('Session initialization error:', err?.message || err);
        if (mounted) {
          setAuthError(err?.message || 'Authentication error');
          setLoading(false);
        }
      } finally {
        clearTimeout(safetyTimer);
      }
    };

    initSession();

    return () => {
      mounted = false;
      clearTimeout(safetyTimer);
      subscription.unsubscribe();
    };
  }, []);

  const retryTelegramAuth = async () => {
    const initData = getTelegramInitData();
    if (!initData) return;

    prepareTelegramWebApp();
    setAuthError(null);
    setLoading(true);
    manualSignInRef.current = true;

    try {
      const startParam = getTelegramStartParam();
      const { data, error } = await supabase.functions.invoke('telegram-auth', {
        body: { initData, start_param: startParam, startParam },
      });

      if (error) {
        let errMessage = error.message || 'Telegram authentication failed.';
        try {
          const ctx = (error as any).context;
          if (ctx && typeof ctx.json === 'function') {
            const parsed = await ctx.json();
            if (parsed?.error) {
              errMessage = parsed.error;
            }
          }
        } catch {}
        throw new Error(errMessage);
      }

      if (!data?.session?.access_token || !data?.session?.refresh_token) {
        throw new Error(data?.error || 'Telegram authentication failed.');
      }

      const { data: sessionData, error: setSessionErr } = await supabase.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });

      if (setSessionErr || !sessionData.session) {
        throw new Error(setSessionErr?.message || 'Failed to apply Telegram session.');
      }

      const p = await fetchProfileDeduplicated(sessionData.session.user, true);
      if (p?.isBlocked && !isAdminRecord(p)) {
        await supabase.auth.signOut().catch(() => {});
        setUser(null);
        setProfileState(null);
        setAuthError('ACCOUNT_SUSPENDED');
        return;
      }

      if (p) {
        setUser(sessionData.session.user);
        setProfileState(p);
      }
    } catch (err: any) {
      setAuthError(err?.message || 'টেলিগ্রাম লগইন ব্যর্থ হয়েছে।');
    } finally {
      manualSignInRef.current = false;
      setLoading(false);
    }
  };

  const syncUserIpToDatabase = async (userId: string, ip: string): Promise<void> => {
    if (!userId || !ip || ip === 'Unknown') return;
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ last_ip: ip })
        .eq('id', userId);

      if (error && !error.message?.includes('last_ip')) {
        console.warn('Could not save user IP:', error.message);
      }
    } catch (e) {
      console.warn('IP sync failed:', e);
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    manualSignInRef.current = true;
    try {
      const ipPromise = getClientIP(true);
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        setAuthError(error.message);
        throw error;
      }

      const [p, ip] = await Promise.all([
        fetchProfileDeduplicated(data.user, true),
        ipPromise,
      ]);

      if (data.user?.id && ip && ip !== 'Unknown') {
        await syncUserIpToDatabase(data.user.id, ip);
        try {
          sessionStorage.setItem(`ttm_ip_synced_${data.user.id}`, '1');
        } catch {}
      }

      const displayName = p?.fullName || data.user?.user_metadata?.full_name || email.split('@')[0];
      const deviceSummary = getDeviceSummary();
      const timeStr = formatBdTime();

      if (p?.isBlocked && !isAdminRecord(p)) {
        sendTelegramMessage(
          `🚫 <b>Blocked Account Login Attempt</b>\n\n` +
          `👤 <b>Name:</b> ${escapeTelegramHtml(displayName)}\n` +
          `📧 <b>Email:</b> ${escapeTelegramHtml(email)}\n` +
          `🌐 <b>IP Address:</b> <code>${escapeTelegramHtml(ip)}</code>\n` +
          `📱 <b>Device:</b> ${escapeTelegramHtml(deviceSummary)}\n` +
          `🕒 <b>Time:</b> ${escapeTelegramHtml(timeStr)}`,
          'auth_login_blocked'
        );
        await supabase.auth.signOut();
        throw new Error('ACCOUNT_SUSPENDED');
      }

      sendTelegramMessage(
        `🔐 <b>Account Login</b>\n\n` +
        `👤 <b>Name:</b> ${escapeTelegramHtml(displayName)}\n` +
        `📧 <b>Email:</b> ${escapeTelegramHtml(email)}\n` +
        `🛡️ <b>Role:</b> ${escapeTelegramHtml((p?.role || 'user').toUpperCase())}\n` +
        `🌐 <b>Login IP:</b> <code>${escapeTelegramHtml(ip)}</code>\n` +
        `📱 <b>Device:</b> ${escapeTelegramHtml(deviceSummary)}\n` +
        `🕒 <b>Time:</b> ${escapeTelegramHtml(timeStr)}`,
        'auth_login'
      );

      if (p) {
        setUser(data.user);
        setProfileState({ ...p, lastIp: ip !== 'Unknown' ? ip : p.lastIp });
        setLoading(false);
      }
      return data;
    } finally {
      manualSignInRef.current = false;
    }
  };

  const signUpWithEmail = async (email: string, password: string, fullName: string, referredBy?: string | null) => {
    setAuthError(null);
    const ip = await getClientIP(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          referred_by: referredBy || null,
          last_ip: ip !== 'Unknown' ? ip : null,
        }
      }
    });

    if (error) {
      setAuthError(error.message);
      throw error;
    }

    if (data.user?.id && data.session && ip !== 'Unknown') {
      await syncUserIpToDatabase(data.user.id, ip);
    }

    const deviceSummary = getDeviceSummary();
    const timeStr = formatBdTime();
    sendTelegramMessage(
      `🆕 <b>New Account Registered</b>\n\n` +
      `👤 <b>Name:</b> ${escapeTelegramHtml(fullName)}\n` +
      `📧 <b>Email:</b> ${escapeTelegramHtml(email)}\n` +
      `🌐 <b>Signup IP:</b> <code>${escapeTelegramHtml(ip)}</code>\n` +
      `🔗 <b>Referred By:</b> ${escapeTelegramHtml(referredBy ? referredBy : 'None')}\n` +
      `📱 <b>Device:</b> ${escapeTelegramHtml(deviceSummary)}\n` +
      `🕒 <b>Time:</b> ${escapeTelegramHtml(timeStr)}`,
      'auth_signup'
    );

    return data;
  };

  const logout = async () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = async () => {
    setLoggingOut(true);
    setAuthError(null);
    try {
      sessionStorage.removeItem(PANEL_MODE_STORAGE_KEY);
      sessionStorage.removeItem(SUPPORT_USER_STORAGE_KEY);
    } catch {}
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setAuthError(error.message);
        throw error;
      }
      setUser(null);
      setProfileState(null);
      setSupportTargetState(null);
      setPanelMode('user');
      setShowLogoutModal(false);
    } finally {
      setLoggingOut(false);
    }
  };

  const isRealAdmin = Boolean(user && profile && isAdminRecord(profile));
  const isSupportMode = Boolean(isRealAdmin && supportTargetProfile);
  const effectiveProfile = isSupportMode ? supportTargetProfile : profile;
  const isAdmin = isRealAdmin;
  const effectivePanelMode: PanelMode = isRealAdmin ? (isSupportMode ? 'user' : panelMode) : 'user';

  // Background presence heartbeat for Admin Panel online dot / recent activity (1h)
  useEffect(() => {
    const activeUserId = user?.id;
    if (!activeUserId) return;

    const ping = (force = false) => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void sendPresenceHeartbeat(activeUserId, force);
    };

    ping(true);

    const intervalId = window.setInterval(() => ping(false), PRESENCE_HEARTBEAT_INTERVAL_MS);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') ping(false);
    };
    const handleFocus = () => ping(false);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [user?.id]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile: effectiveProfile,
        realProfile: profile,
        supportTargetProfile,
        isSupportMode,
        isRealAdmin,
        isAdmin,
        isTelegramMiniApp,
        panelMode: effectivePanelMode,
        switchPanelMode,
        enterSupportMode,
        exitSupportMode,
        loading,
        authError,
        signInWithEmail,
        signUpWithEmail,
        retryTelegramAuth,
        logout,
        refreshProfile,
      }}
    >
      {children}
      <LogoutConfirmModal
        open={showLogoutModal}
        loading={loggingOut}
        onCancel={() => !loggingOut && setShowLogoutModal(false)}
        onConfirm={() => {
          void confirmLogout().catch((err) => {
            console.error('Logout error:', err);
          });
        }}
      />
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
