import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import AccountSell from './pages/AccountSell';
import MicroJob from './pages/MicroJob';
import DailyJob from './pages/DailyJob';
import Leaderboard from './pages/Leaderboard';
import GiftCode from './pages/GiftCode';
import Refer from './pages/Refer';
import Profile from './pages/Profile';
import Withdraw from './pages/Withdraw';
import History from './pages/History';
import LuckySpin from './pages/LuckySpin';
import DailyTarget from './pages/DailyTarget';
import Deposit from './pages/Deposit';
import { PWAInstallPrompt } from './components/PWAInstallPrompt';
import MandatoryJoinModal from './components/MandatoryJoinModal';
import SupportModeBanner from './components/SupportModeBanner';
import { ThemeProvider } from './context/ThemeContext';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';

// Code-split Admin panel so non-admin users never even download Admin bundle code
const Admin = React.lazy(() => import('./pages/Admin'));

function HomeGate() {
  const { user, profile, isAdmin, isSupportMode, isTelegramMiniApp, panelMode, loading, authError, retryTelegramAuth } = useAuth();

  if (loading || (user && !profile && !authError)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 transition-colors">
        <Loader2 className="w-9 h-9 animate-spin text-indigo-600 dark:text-indigo-400" />
        {isTelegramMiniApp && (
          <p className="text-xs font-bold">টেলিগ্রাম অ্যাকাউন্ট লোড হচ্ছে...</p>
        )}
      </div>
    );
  }

  if (!user) {
    if (isTelegramMiniApp) {
      const isSuspended = authError === 'ACCOUNT_SUSPENDED';
      return (
        <div className="min-h-screen flex items-center justify-center p-5 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
          <div className="max-w-sm w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 text-center space-y-4 shadow-xl">
            <AlertTriangle className="w-10 h-10 text-amber-500 dark:text-amber-400 mx-auto" />
            <h2 className="text-lg font-black">
              {isSuspended
                ? 'আপনার টেলিগ্রাম অ্যাকাউন্টটি সাসপেন্ড করা হয়েছে'
                : 'টেলিগ্রাম লগইন সম্পন্ন করা যায়নি'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 font-bold leading-relaxed">
              {isSuspended
                ? 'পলিসি লঙ্ঘনের কারণে আপনার অ্যাকাউন্টটি সাময়িকভাবে বন্ধ রয়েছে। বিস্তারিত জানতে টেলিগ্রাম সাপোর্টে যোগাযোগ করুন।'
                : authError || 'সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।'}
            </p>
            {!isSuspended && (
              <button
                type="button"
                onClick={() => retryTelegramAuth()}
                className="w-full inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs py-3 rounded-xl transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                আবার চেষ্টা করুন
              </button>
            )}
          </div>
        </div>
      );
    }
    return <Landing />;
  }

  if (isAdmin && !isSupportMode && panelMode === 'admin') {
    return (
      <React.Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-slate-950 transition-colors">
            <Loader2 className="w-9 h-9 animate-spin text-indigo-400" />
          </div>
        }
      >
        <Admin />
      </React.Suspense>
    );
  }

  return <Dashboard />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <SupportModeBanner />
          <Routes>
            <Route path="/" element={<HomeGate />} />
            <Route path="/welcome" element={<Landing />} />
            <Route path="/login" element={<Login initialMode="login" />} />
            <Route path="/signup" element={<Login initialMode="signup" />} />
            <Route path="/register" element={<Login initialMode="signup" />} />

            <Route element={<ProtectedRoute />}>
              <Route path="/sell/:type" element={<AccountSell />} />
              <Route path="/gift-code" element={<GiftCode />} />
              <Route path="/refer" element={<Refer />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/withdraw" element={<Withdraw />} />
              <Route path="/history" element={<History />} />
              <Route path="/micro-jobs" element={<MicroJob />} />
              <Route path="/daily-jobs" element={<DailyJob />} />
              <Route path="/leaderboard" element={<Leaderboard />} />
              <Route path="/lucky-spin" element={<LuckySpin />} />
              <Route path="/daily-target" element={<DailyTarget />} />
              <Route path="/deposit" element={<Deposit />} />
            </Route>

            {/* All unknown routes (including any manual /admin probes) silently redirect to / */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <PWAInstallPrompt />
          <MandatoryJoinModal />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
