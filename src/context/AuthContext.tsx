import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { getClientIP, getDeviceSummary } from '../lib/ipUtils';
import { sendTelegramMessage, escapeTelegramHtml, formatBdTime } from '../lib/telegram';
import { isAdminEmail, isAdminRecord } from '../lib/adminAccess';

export type PanelMode = 'admin' | 'user';
const PANEL_MODE_STORAGE_KEY = 'ttm_panel_mode';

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
}

interface AuthContextType {
  user: any | null;
  profile: Profile | null;
  isAdmin: boolean;
  panelMode: PanelMode;
  switchPanelMode: (mode: PanelMode) => void;
  loading: boolean;
  authError: string | null;
  signInWithEmail: (email: string, password: string) => Promise<any>;
  signUpWithEmail: (email: string, password: string, fullName: string, referredBy?: string | null) => Promise<any>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function generateReferralCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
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
  const [panelMode, setPanelMode] = useState<PanelMode>('user');
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const syncSeqRef = React.useRef(0);
  const profileRef = React.useRef<Profile | null>(null);
  const manualSignInRef = React.useRef(false);
  const inFlightSyncRef = React.useRef<{ userId: string; promise: Promise<Profile | null> } | null>(null);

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
      try {
        sessionStorage.removeItem(PANEL_MODE_STORAGE_KEY);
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
    setPanelMode(nextMode);
    try {
      sessionStorage.setItem(PANEL_MODE_STORAGE_KEY, nextMode);
    } catch {}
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

      if (!profileRow.referred_by) {
        const storedRef = localStorage.getItem('referred_by_code');
        if (storedRef) {
          try {
            const { data: referrer } = await supabase.from('profiles').select('id').eq('referral_code', storedRef.toUpperCase().trim());
            if (referrer && referrer.length > 0 && referrer[0].id !== userId) {
              const referrerId = referrer[0].id;
              const { error: updateProfileErr } = await supabase.from('profiles').update({ referred_by: referrerId }).eq('id', userId);
              if (!updateProfileErr) {
                profileRow.referred_by = referrerId;
                await supabase.from('referrals').insert({ referrer_id: referrerId, referred_user_id: userId, status: 'Pending' });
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
        lastIp: profileRow.last_ip || ''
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
        }
      } else {
        setAuthError(null);
        setUser(null);
        setProfileState(null);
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
          if (window.location.pathname !== '/login') {
            window.location.href = '/login?suspended=true';
          }
          return;
        }

        if (p) {
          setAuthError(null);
          setUser(session.user);
          setProfileState(p);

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

      // Skip redundant profile refetch if signInWithEmail is already handling login
      if (event === 'SIGNED_IN' && manualSignInRef.current) {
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
          `🕒 <b>Time:</b> ${escapeTelegramHtml(timeStr)}`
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
        `🕒 <b>Time:</b> ${escapeTelegramHtml(timeStr)}`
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
      `🕒 <b>Time:</b> ${escapeTelegramHtml(timeStr)}`
    );

    return data;
  };

  const logout = async () => {
    setAuthError(null);
    try {
      sessionStorage.removeItem(PANEL_MODE_STORAGE_KEY);
    } catch {}
    const { error } = await supabase.auth.signOut();
    if (error) {
      setAuthError(error.message);
      throw error;
    }
    setUser(null);
    setProfileState(null);
    setPanelMode('user');
  };

  const isAdmin = Boolean(user && profile && isAdminRecord(profile));
  const effectivePanelMode: PanelMode = isAdmin ? panelMode : 'user';

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        panelMode: effectivePanelMode,
        switchPanelMode,
        loading,
        authError,
        signInWithEmail,
        signUpWithEmail,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
