import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { fixCompletedGmailTypo, normalizeGmailAddress } from '../lib/emailUtils';
import SiteLegalFooter from '../components/SiteLegalFooter';
import ThemeToggleButton from '../components/ThemeToggleButton';

import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';

interface LoginProps {
  initialMode?: 'login' | 'signup';
}

export default function Login({ initialMode }: LoginProps) {
  const { user, isTelegramMiniApp, signInWithEmail, signUpWithEmail } = useAuth();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const routeIsSignup =
    initialMode === 'signup' ||
    location.pathname === '/signup' ||
    location.pathname === '/register';

  const [isRegister, setIsRegister] = useState(routeIsSignup);

  // Sync mode whenever route changes (/login <-> /signup or /register)
  useEffect(() => {
    setIsRegister(routeIsSignup);
    setError('');
  }, [routeIsSignup]);

  // Form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Suspended account states
  const [showSuspendedModal, setShowSuspendedModal] = useState(false);
  const [telegramSupport, setTelegramSupport] = useState('https://t.me/support');
  const [telegramChannel, setTelegramChannel] = useState('https://t.me/channel');

  const refQuery = searchParams.get('ref')?.trim() || '';
  const signupRoute = refQuery ? `/signup?ref=${encodeURIComponent(refQuery)}` : '/signup';
  const loginRoute = refQuery ? `/login?ref=${encodeURIComponent(refQuery)}` : '/login';

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const refId = urlParams.get('ref');

    if (urlParams.get('suspended') === 'true') {
      setShowSuspendedModal(true);
    }

    if (refId) {
      localStorage.setItem('referral_code', refId);
      setReferralCode(refId);

      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(refId)) {
        const resolveCode = async () => {
          try {
            const { data } = await supabase
              .from('profiles')
              .select('id')
              .eq('referral_code', refId.toUpperCase().trim());
            if (data && data.length > 0) {
              localStorage.setItem('referral_code', data[0].id);
            }
          } catch (err) {
            console.error('Error resolving referral code:', err);
          }
        };
        resolveCode();
      }
    } else {
      const savedRef = localStorage.getItem('referred_by_code')?.trim();
      if (savedRef) {
        setReferralCode((prev) => prev || savedRef);
      }
    }

    const fetchTelegramLinks = async () => {
      try {
        const { data, error } = await supabase
          .from('system_settings')
          .select('telegram_support_link, telegram_channel_link')
          .eq('id', 1)
          .single();
        if (data && !error) {
          if (data.telegram_support_link) setTelegramSupport(data.telegram_support_link);
          if (data.telegram_channel_link) setTelegramChannel(data.telegram_channel_link);
        }
      } catch (err) {
        console.error('Error fetching Telegram links:', err);
      }
    };
    fetchTelegramLinks();
  }, [searchParams]);

  if (isTelegramMiniApp || user) return <Navigate to="/" replace />;

  const getBengaliError = (errMessage: string) => {
    const msg = errMessage.toLowerCase();
    if (
      msg.includes('confirm') ||
      msg.includes('unconfirmed') ||
      msg.includes('not confirmed') ||
      msg.includes('verification')
    ) {
      return 'আপনার ইমেইলটি এখনো ভেরিফাই করা হয়নি (Email not confirmed)! দয়া করে আপনার ইমেইল ইনবক্স চেক করে অ্যাকাউন্টটি কনফার্ম করুন।';
    }
    if (
      msg.includes('invalid login credentials') ||
      msg.includes('incorrect password') ||
      msg.includes('invalid credential') ||
      msg.includes('cannot find user')
    ) {
      return 'ইমেইল অথবা পাসওয়ার্ড ভুল হয়েছে। দয়া করে সঠিক তথ্য দিন।';
    }
    if (
      msg.includes('already registered') ||
      msg.includes('email already in use') ||
      msg.includes('user already exists') ||
      msg.includes('already exists')
    ) {
      return 'এই ইমেইল দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট তৈরি করা রয়েছে।';
    }
    if (
      msg.includes('at least 6 characters') ||
      msg.includes('should be at least 6 characters')
    ) {
      return 'নিরাপত্তার স্বার্থে অন্তত ৬ অক্ষরের পাসওয়ার্ড ব্যবহার করুন।';
    }
    if (msg.includes('rate limit')) {
      return 'খুব বেশি চেষ্টা করা হয়েছে। দয়া করে কিছুক্ষণ পর আবার চেষ্টা করুন।';
    }
    return errMessage;
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setSuccess('');
    setLoading(true);

    const normalizedEmail = normalizeGmailAddress(email);
    if (normalizedEmail !== email) {
      setEmail(normalizedEmail);
    }

    if (!normalizedEmail || !password) {
      setError('দয়া করে সবগুলো ফিল্ড পূরণ করুন।');
      setLoading(false);
      return;
    }

    if (isRegister) {
      if (!fullName.trim()) {
        setError('দয়া করে আপনার সম্পূর্ণ নাম লিখুন।');
        setLoading(false);
        return;
      }
      if (password.length < 6) {
        setError('পাসওয়ার্ডটি অন্তত ৬ অক্ষরের হতে হবে।');
        setLoading(false);
        return;
      }
      if (password !== confirmPassword) {
        setError('পাসওয়ার্ড দুটি মেলেনি। আবার চেষ্টা করুন।');
        setLoading(false);
        return;
      }

      try {
        const urlParams = new URLSearchParams(window.location.search);
        const refId = urlParams.get('ref');

        const refVal =
          referralCode.trim() ||
          refId?.trim() ||
          localStorage.getItem('referred_by_code')?.trim() ||
          '';
        let resolvedReferrerId: string | null = null;

        if (refVal) {
          const uuidRegex =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
          if (uuidRegex.test(refVal)) {
            resolvedReferrerId = refVal;
          } else {
            try {
              const { data: profileByCode } = await supabase
                .from('profiles')
                .select('id')
                .eq('referral_code', refVal.toUpperCase().trim());
              if (profileByCode && profileByCode.length > 0) {
                resolvedReferrerId = profileByCode[0].id;
              }
            } catch (err) {
              console.error('Error resolving referral code to user ID:', err);
            }
          }
        }

        const data = await signUpWithEmail(
          normalizedEmail,
          password,
          fullName.trim(),
          resolvedReferrerId
        );

        if (!data || !data.user) {
          throw new Error('Registration failed to return a valid user profile.');
        }

        if (refVal) {
          localStorage.removeItem('referred_by_code');
        }

        setSuccess('রেজিস্ট্রেশন সফল হয়েছে! এখন আপনি লগইন করতে পারবেন।');
        setPassword('');
        setConfirmPassword('');
        navigate('/login', { replace: true });
      } catch (err: any) {
        console.error(err);
        setError(getBengaliError(err.message || 'রেজিস্ট্রেশন করতে সমস্যা হয়েছে।'));
      } finally {
        setLoading(false);
      }
    } else {
      try {
        await signInWithEmail(normalizedEmail, password);
      } catch (err: any) {
        if (err.message === 'ACCOUNT_SUSPENDED') {
          setShowSuspendedModal(true);
        } else {
          console.error(err);
          setError(getBengaliError(err.message || 'লগইন করতে সমস্যা হয়েছে।'));
        }
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen font-sans selection:bg-indigo-600 selection:text-white flex flex-col relative overflow-x-hidden transition-colors duration-200">
      {/* Top Bar */}
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-3 flex items-center justify-between gap-3 relative z-20">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/90 hover:bg-indigo-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-indigo-200/90 dark:border-slate-800 text-xs sm:text-sm font-black text-indigo-800 dark:text-slate-200 shadow-sm transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোমে ফিরে যান</span>
        </Link>

        <ThemeToggleButton variant="header" />
      </header>

      {/* Main Dedicated Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-6 sm:py-10">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="w-full max-w-md p-[2px] rounded-[2.15rem] bg-gradient-to-br from-indigo-400 via-fuchsia-400 to-amber-400 dark:from-indigo-500/40 dark:via-slate-800 dark:to-fuchsia-500/35 shadow-2xl shadow-indigo-900/15 dark:shadow-black/40"
        >
          <div className="w-full bg-gradient-to-br from-indigo-50/95 via-white/95 to-rose-50/95 dark:bg-none dark:bg-slate-900/95 backdrop-blur-xl rounded-[calc(2.15rem-2px)] p-6 sm:p-8 relative overflow-hidden">
          {/* Brand Header with Circular Double-Ring Gradient Logo */}
          <div className="flex flex-col items-center text-center mb-6 pt-1">
            <div className="p-[3px] rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-indigo-600 shadow-lg shadow-indigo-500/25 mb-3">
              <div className="p-[2px] rounded-full bg-white dark:bg-slate-950">
                <img
                  src="/assets/aistudio/Screenshot_2026-11-14-07-47-39-96_40deb401b9ffe8e1df2f1cc5ba480b12_9ab8eee9.jpg"
                  alt="Task Top Marketing Logo"
                  className="w-15 h-15 rounded-full object-cover block"
                />
              </div>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {isRegister
                ? 'Create Account (অ্যাকাউন্ট খুলুন)'
                : 'User Login (ইউজার লগইন)'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 font-semibold mt-1">
              {isRegister
                ? 'টাস্ক টপ মার্কেটিং-এ বিনামূল্যে নতুন অ্যাকাউন্ট তৈরি করুন'
                : 'আপনার ইমেইল ও পাসওয়ার্ড দিয়ে ড্যাশবোর্ডে প্রবেশ করুন'}
            </p>
          </div>

          {/* Dedicated Route Switcher Tabs */}
          <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-indigo-50/85 dark:bg-slate-950/80 border border-indigo-200/70 dark:border-slate-800 mb-6">
            <Link
              to={loginRoute}
              onClick={() => {
                setError('');
                setSuccess('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-black transition ${
                !isRegister
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-white'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>User Login</span>
            </Link>
            <Link
              to={signupRoute}
              onClick={() => {
                setError('');
                setSuccess('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-black transition ${
                isRegister
                  ? 'bg-gradient-to-r from-rose-500 to-fuchsia-600 text-white shadow-md shadow-rose-500/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-white'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Account</span>
            </Link>
          </div>

          {error && (
            <div className="mb-4 p-4 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold rounded-xl space-y-2">
              <div>{error}</div>
              {(error.toLowerCase().includes('confirm') || error.toLowerCase().includes('ভেরিফাই')) && (
                <div className="mt-3 pt-3 border-t border-rose-200 dark:border-rose-500/20 text-slate-700 dark:text-slate-300 font-normal space-y-2">
                  <p className="text-amber-700 dark:text-yellow-400 font-black">
                    ডেভেলপারদের জন্য সমাধান (Quick Fix for Developer):
                  </p>
                  <p>
                    সরাসরি ইমেইল ও পাসওয়ার্ড দিয়ে তাৎক্ষণিক অ্যাকাউন্ট তৈরি ও লগইনের জন্য নিচের কাজগুলো
                    করুন:
                  </p>
                  <ol className="list-decimal list-inside pl-1 space-y-1 text-[11px]">
                    <li>
                      আপনার{' '}
                      <a
                        href="https://supabase.com/dashboard"
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-600 dark:text-indigo-400 underline font-bold"
                      >
                        Supabase Dashboard
                      </a>
                      -এ প্রবেশ করুন।
                    </li>
                    <li>
                      বাম পাশের মেনু থেকে{' '}
                      <strong className="text-slate-900 dark:text-white">Authentication</strong>-এ যান।
                    </li>
                    <li>
                      মেনু থেকে <strong className="text-slate-900 dark:text-white">Providers</strong> এবং
                      তারপর <strong className="text-slate-900 dark:text-white">Email</strong> নির্বাচন
                      করুন।
                    </li>
                    <li>
                      সেখান থেকে{' '}
                      <strong className="text-amber-700 dark:text-amber-400 font-bold">
                        &quot;Confirm email&quot;
                      </strong>{' '}
                      অপশনটি{' '}
                      <strong className="text-rose-600 dark:text-rose-400 font-bold">
                        বন্ধ (Disable)
                      </strong>{' '}
                      করে দিন।
                    </li>
                    <li>
                      নিচে স্ক্রল করে <strong className="text-slate-900 dark:text-white">Save</strong>{' '}
                      বাটনে ক্লিক করুন।
                    </li>
                  </ol>
                </div>
              )}
            </div>
          )}

          {success && (
            <div className="mb-4 p-3.5 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs font-bold rounded-xl">
              {success}
            </div>
          )}

          <form onSubmit={handleAuth} className="space-y-4">
            {isRegister && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  সম্পূর্ণ নাম (Full Name)
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-indigo-500 dark:text-slate-500">
                    <User className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="আপনার নাম লিখুন"
                    className="w-full bg-indigo-50/40 dark:bg-slate-950 border border-indigo-200/80 dark:border-slate-800 rounded-xl pl-11 pr-4 py-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-950 outline-none transition font-bold"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ইমেইল ঠিকানা (Email Address)
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-indigo-500 dark:text-slate-500">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  value={email}
                  onChange={(e) => setEmail(fixCompletedGmailTypo(e.target.value))}
                  onBlur={() => setEmail((prev) => normalizeGmailAddress(prev))}
                  placeholder="example@gmail.com"
                  className="w-full bg-indigo-50/40 dark:bg-slate-950 border border-indigo-200/80 dark:border-slate-800 rounded-xl pl-11 pr-4 py-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-950 outline-none transition font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                পাসওয়ার্ড (Password)
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-indigo-500 dark:text-slate-500">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  minLength={6}
                  className="w-full bg-indigo-50/40 dark:bg-slate-950 border border-indigo-200/80 dark:border-slate-800 rounded-xl pl-11 pr-12 py-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-950 outline-none transition font-bold"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-slate-300 cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isRegister && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    পাসওয়ার্ড নিশ্চিত করুন (Confirm Password)
                  </label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-indigo-500 dark:text-slate-500">
                      <Lock className="w-4 h-4" />
                    </span>
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-indigo-50/40 dark:bg-slate-950 border border-indigo-200/80 dark:border-slate-800 rounded-xl pl-11 pr-12 py-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-950 outline-none transition font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-slate-300 cursor-pointer"
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    রেফার কোড (Referral Code) - Optional
                  </label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-emerald-600 dark:text-slate-500">
                      <Users className="w-4 h-4" />
                    </span>
                    <input
                      type="text"
                      value={referralCode}
                      onChange={(e) => setReferralCode(e.target.value)}
                      placeholder="Referred by"
                      className="w-full bg-emerald-50/40 dark:bg-slate-950 border border-emerald-200/80 dark:border-slate-800 rounded-xl pl-11 pr-4 py-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-950 outline-none transition font-bold uppercase"
                    />
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className={`w-full flex items-center justify-center gap-2 py-3.5 mt-2 rounded-xl text-xs sm:text-sm font-black text-white transition shadow-lg disabled:opacity-50 cursor-pointer ${
                isRegister
                  ? 'bg-gradient-to-r from-rose-500 via-fuchsia-600 to-indigo-600 hover:from-rose-600 hover:via-fuchsia-700 hover:to-indigo-700 shadow-rose-500/20'
                  : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 shadow-indigo-600/25'
              }`}
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isRegister ? (
                'Create Account (অ্যাকাউন্ট তৈরি করুন)'
              ) : (
                'User Login (লগইন করুন)'
              )}
            </button>
          </form>

          <div className="mt-6 text-center border-t border-indigo-100 dark:border-slate-800 pt-4">
            {isRegister ? (
              <Link
                to={loginRoute}
                onClick={() => {
                  setError('');
                  setSuccess('');
                }}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 transition"
              >
                আগে থেকে অ্যাকাউন্ট আছে? User Login করুন
              </Link>
            ) : (
              <Link
                to={signupRoute}
                onClick={() => {
                  setError('');
                  setSuccess('');
                }}
                className="text-xs font-bold text-rose-600 dark:text-indigo-400 hover:text-rose-700 dark:hover:text-indigo-300 transition"
              >
                অ্যাকাউন্ট নেই? Create Account করুন
              </Link>
            )}
          </div>
          </div>
        </motion.div>
      </main>

      {/* Footer */}
      <div className="relative z-10 w-full max-w-5xl mx-auto px-4 pb-5">
        <SiteLegalFooter
          showCopyright={true}
          className="border-t border-indigo-100 dark:border-slate-800/80"
        />
      </div>

      {/* Suspended Account Popup Modal */}
      {showSuspendedModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 dark:bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2rem] p-6 sm:p-8 max-w-md w-full shadow-2xl text-center space-y-6 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-rose-500" />

            <div className="w-16 h-16 bg-rose-500/10 text-rose-600 dark:text-rose-500 border border-rose-500/20 rounded-full flex items-center justify-center mx-auto shadow-lg">
              <span className="text-3xl">❌</span>
            </div>

            <div className="space-y-4">
              <h3 className="text-xl font-black text-rose-600 dark:text-rose-400">
                আপনার অ্যাকাউন্টটি সাসপেন্ড / ব্লক করা হয়েছে
              </h3>
              <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium leading-relaxed space-y-2 text-left">
                <p>
                  • আপনার অ্যাকাউন্টটি সাসপেন্ড করা হয়েছে অথবা পলিসি লঙ্ঘনের কারণে আপনার অ্যাকাউন্টটি
                  ব্লক করা হয়েছে।
                </p>
                <p>
                  • যদি আপনার মনে হয় যে আপনার অ্যাকাউন্টটি ভুলবশত ব্লক করা হয়েছে, অনুগ্রহ করে নিচের
                  দেওয়া মাধ্যমে আমাদের সাথে যোগাযোগ করুন।
                </p>
                <p>
                  • আপনি নিচের দেওয়া টেলিগ্রাম সাপোর্ট এবং টেলিগ্রাম চ্যানেলের মাধ্যমে আমাদের সাথে
                  যোগাযোগ করতে পারেন।
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <a
                href={telegramChannel}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white py-3.5 px-3 rounded-2xl text-xs font-black transition active:scale-[0.98] shadow-md"
              >
                📢 টেলিগ্রাম চ্যানেল
              </a>
              <a
                href={telegramSupport}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 bg-sky-500 hover:bg-sky-600 text-white py-3.5 px-3 rounded-2xl text-xs font-black transition active:scale-[0.98] shadow-md"
              >
                🛠️ টেলিগ্রাম সাপোর্ট
              </a>
            </div>

            <button
              type="button"
              onClick={() => setShowSuspendedModal(false)}
              className="w-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700/50 text-slate-700 dark:text-slate-300 py-3 rounded-xl text-xs font-bold transition active:scale-[0.98] cursor-pointer"
            >
              বন্ধ করুন (Close)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
