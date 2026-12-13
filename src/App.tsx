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
import { ThemeProvider } from './context/ThemeContext';
import { Loader2 } from 'lucide-react';

// Code-split Admin panel so non-admin users never even download Admin bundle code
const Admin = React.lazy(() => import('./pages/Admin'));

function HomeGate() {
  const { user, profile, isAdmin, panelMode, loading, authError } = useAuth();

  if (loading || (user && !profile && !authError)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 transition-colors">
        <Loader2 className="w-9 h-9 animate-spin text-indigo-600 dark:text-indigo-400" />
      </div>
    );
  }

  if (!user) {
    return <Landing />;
  }

  if (isAdmin && panelMode === 'admin') {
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
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
