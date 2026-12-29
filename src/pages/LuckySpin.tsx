import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Disc,
  Loader2,
  Sparkles,
  Lock,
  Coins,
  History,
  CreditCard,
  Plus,
  ShoppingBag,
  Crown,
  Zap,
  ShieldCheck,
  CheckCircle2,
  X,
  AlertCircle,
  Gift,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { sendTelegramMessage, escapeTelegramHtml, formatBdTime } from '../lib/telegram';
import {
  LuckySpinConfig,
  SpinTierKey,
  SPIN_TIER_ORDER,
  DEFAULT_LUCKY_SPIN_CONFIG,
  DEFAULT_FREE_SPIN_SEGMENTS,
  getBdDayRangeISO,
  loadLuckySpinConfig,
} from '../lib/targetsAndSpinConfig';

interface SpinOutcome {
  segment_label: string;
  spin_cost: number;
  win_amount: number;
  net_change: number;
  new_balance: number;
  tier: SpinTierKey | 'free';
  is_free?: boolean;
}

const TIER_VISUALS: Record<
  SpinTierKey,
  {
    icon: React.ComponentType<{ className?: string }>;
    activeCard: string;
    badge: string;
    button: string;
    ring: string;
  }
> = {
  low: {
    icon: ShieldCheck,
    activeCard: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 dark:border-emerald-500/60 shadow-lg shadow-emerald-500/10',
    badge: 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
    button: 'from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 shadow-emerald-500/20',
    ring: 'border-emerald-500/45 dark:border-emerald-500/35 shadow-[0_0_45px_rgba(16,185,129,0.16)]',
  },
  medium: {
    icon: Zap,
    activeCard: 'bg-amber-50 dark:bg-amber-500/15 border-amber-500 dark:border-amber-500/60 shadow-lg shadow-amber-500/10',
    badge: 'bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
    button: 'from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 shadow-amber-500/20',
    ring: 'border-amber-500/45 dark:border-amber-500/35 shadow-[0_0_50px_rgba(245,158,11,0.18)]',
  },
  high: {
    icon: Crown,
    activeCard: 'bg-violet-50 dark:bg-violet-500/20 border-violet-500 dark:border-violet-400/70 shadow-lg shadow-violet-500/15',
    badge: 'bg-violet-50 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-500/35',
    button: 'from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 shadow-violet-500/25',
    ring: 'border-violet-500/45 dark:border-violet-500/40 shadow-[0_0_55px_rgba(139,92,246,0.22)]',
  },
};

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSector(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    'M', cx, cy,
    'L', start.x, start.y,
    'A', r, r, 0, largeArcFlag, 0, end.x, end.y,
    'Z',
  ].join(' ');
}

export default function LuckySpin() {
  const { user, profile, refreshProfile } = useAuth();
  const [config, setConfig] = useState<LuckySpinConfig>(DEFAULT_LUCKY_SPIN_CONFIG);
  const [selectedTier, setSelectedTier] = useState<SpinTierKey>('medium');
  const [spinCards, setSpinCards] = useState<Record<SpinTierKey, number>>({
    low: 0,
    medium: 0,
    high: 0,
  });

  // Buy Spin Card Modal states
  const [showBuyModal, setShowBuyModal] = useState(false);
  const [openedFromZeroCards, setOpenedFromZeroCards] = useState(false);
  const [buyQtyInput, setBuyQtyInput] = useState<string>('1');
  const [buying, setBuying] = useState(false);
  const [modalError, setModalError] = useState('');
  const [buySuccessMsg, setBuySuccessMsg] = useState('');

  const [loading, setLoading] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [spinHistory, setSpinHistory] = useState<any[]>([]);
  const [freeUsedToday, setFreeUsedToday] = useState<number>(0);
  const [outcome, setOutcome] = useState<SpinOutcome | null>(null);
  const [error, setError] = useState('');

  const loadData = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const cfg = await loadLuckySpinConfig();
      setConfig(cfg);

      // Ensure selected tier always points to an enabled tier when in paid mode
      const nextEnabledTiers = SPIN_TIER_ORDER.filter(
        (tKey) => cfg.tiers[tKey]?.enabled !== false
      );
      if (nextEnabledTiers.length > 0) {
        setSelectedTier((prev) => (nextEnabledTiers.includes(prev) ? prev : nextEnabledTiers[0]));
      }

      const activeUserId = profile?.id || user?.id;
      if (activeUserId) {
        const { startISO, endISO } = getBdDayRangeISO();
        const [logsRes, cardsRes, freeCountRes] = await Promise.all([
          supabase
            .from('lucky_spin_logs')
            .select('*')
            .eq('user_id', activeUserId)
            .order('created_at', { ascending: false })
            .limit(15),
          supabase
            .from('lucky_spin_tickets')
            .select('tier, quantity')
            .eq('user_id', activeUserId),
          supabase
            .from('lucky_spin_logs')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', activeUserId)
            .eq('is_free', true)
            .gte('created_at', startISO)
            .lt('created_at', endISO),
        ]);

        if (!logsRes.error && logsRes.data) {
          setSpinHistory(logsRes.data);
        }

        if (!cardsRes.error && cardsRes.data) {
          const nextCards: Record<SpinTierKey, number> = { low: 0, medium: 0, high: 0 };
          for (const row of cardsRes.data as Array<{ tier: string; quantity: number }>) {
            if (row.tier === 'low' || row.tier === 'medium' || row.tier === 'high') {
              nextCards[row.tier] = Math.max(0, Number(row.quantity) || 0);
            }
          }
          setSpinCards(nextCards);
        }

        if (!freeCountRes.error && typeof freeCountRes.count === 'number') {
          setFreeUsedToday(freeCountRes.count);
        } else if (freeCountRes.error) {
          // Graceful fallback before SUPABASE_FREE_SPIN_MODE.sql adds is_free column
          setFreeUsedToday(0);
        }
      }
    } catch (e) {
      console.error('Error loading lucky spin:', e);
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true);
  }, [profile?.id, user?.id]);

  const isFreeMode = config.mode === 'free';
  const enabledTiers = SPIN_TIER_ORDER.filter((tKey) => config.tiers[tKey]?.enabled !== false);
  const effectiveSelectedTier: SpinTierKey = enabledTiers.includes(selectedTier)
    ? selectedTier
    : enabledTiers[0] || 'medium';
  const activeTier = config.tiers[effectiveSelectedTier] || config.tiers.medium;
  const activeVisual = isFreeMode
    ? {
        icon: Gift,
        activeCard:
          'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 dark:border-emerald-500/60 shadow-lg shadow-emerald-500/10',
        badge:
          'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
        button:
          'from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 shadow-emerald-500/20',
        ring:
          'border-emerald-500/45 dark:border-emerald-500/35 shadow-[0_0_45px_rgba(16,185,129,0.18)]',
      }
    : TIER_VISUALS[effectiveSelectedTier];

  const freeSegments =
    Array.isArray(config.free_segments) && config.free_segments.length >= 2
      ? config.free_segments
      : DEFAULT_FREE_SPIN_SEGMENTS;
  const segments = isFreeMode ? freeSegments : activeTier.segments;
  const sliceAngle = 360 / Math.max(1, segments.length);
  const currentBalance = Number(profile?.balance ?? 0);
  const activeCardCount = spinCards[effectiveSelectedTier] || 0;
  const freeDailyLimit = Math.max(1, Number(config.free_daily_limit) || 1);
  const remainingFreeSpins = Math.max(0, freeDailyLimit - freeUsedToday);
  const isSpinAvailable = isFreeMode
    ? config.enabled
    : config.enabled && enabledTiers.length > 0 && activeTier.enabled;
  const isTierActive = isFreeMode
    ? config.enabled && remainingFreeSpins > 0
    : config.enabled && enabledTiers.length > 0 && activeTier.enabled;

  const parsedBuyQty = Math.max(0, Math.floor(Number(buyQtyInput) || 0));
  const validBuyQty = parsedBuyQty >= 1 && parsedBuyQty <= 100;
  const totalBuyCost = validBuyQty ? activeTier.spin_price * parsedBuyQty : 0;
  const canAffordBuy = validBuyQty && currentBalance >= totalBuyCost;

  const handleSelectTier = (tier: SpinTierKey) => {
    if (spinning || buying) return;
    setSelectedTier(tier);
    setError('');
    setOutcome(null);
    setBuySuccessMsg('');
  };

  const openBuyCardModal = (fromZeroCards: boolean) => {
    if (spinning || buying) return;
    setOpenedFromZeroCards(fromZeroCards);
    setBuyQtyInput('1');
    setModalError('');
    setShowBuyModal(true);
  };

  const handleConfirmBuyCards = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const activeUserId = profile?.id || user?.id;
    if (!activeUserId || buying || spinning) return;
    setModalError('');

    if (!isSpinAvailable || isFreeMode) {
      setModalError(
        isFreeMode
          ? 'বর্তমানে ফ্রি স্পিন মোড চালু আছে। কার্ড কেনার প্রয়োজন নেই!'
          : 'এই স্পিন অপশনটি বর্তমানে বন্ধ রয়েছে।'
      );
      return;
    }

    if (!validBuyQty) {
      setModalError('সঠিক স্পিন কার্ডের পরিমাণ লিখুন (১ থেকে ১০০)।');
      return;
    }

    if (!canAffordBuy) {
      setModalError(`${parsedBuyQty}টি স্পিন কার্ড কিনতে ৳${totalBuyCost} ব্যালেন্স প্রয়োজন।`);
      return;
    }

    setBuying(true);
    try {
      const { data, error: rpcErr } = await supabase.rpc('buy_lucky_spin_tickets', {
        p_user_id: activeUserId,
        p_tier: effectiveSelectedTier,
        p_quantity: parsedBuyQty,
      });

      if (rpcErr) {
        if (
          rpcErr.code === 'PGRST202' ||
          rpcErr.code === '42883' ||
          rpcErr.message?.includes('buy_lucky_spin_tickets')
        ) {
          throw new Error('এই মুহূর্তে সার্ভিসটি সাময়িকভাবে অনুপলব্ধ। কিছুক্ষণ পর আবার চেষ্টা করুন।');
        }
        throw new Error(rpcErr.message);
      }

      const result = Array.isArray(data) ? data[0] : data;
      if (!result?.success) {
        throw new Error(result?.error || 'স্পিন কার্ড কেনা সম্পন্ন করা যায়নি।');
      }

      setSpinCards((prev) => ({
        ...prev,
        [effectiveSelectedTier]: Number(
          result.ticket_balance ?? prev[effectiveSelectedTier] + parsedBuyQty
        ),
      }));
      setShowBuyModal(false);
      setError('');
      setBuySuccessMsg(
        `${parsedBuyQty}টি ${activeTier.name} (${activeTier.subtitle}) স্পিন কার্ড কেনা হয়েছে! এখন "স্পিন করুন" বাটনে ক্লিক করুন।`
      );
      await refreshProfile();
    } catch (err: any) {
      setModalError(err?.message || 'স্পিন কার্ড কিনতে সমস্যা হয়েছে।');
    } finally {
      setBuying(false);
    }
  };

  const handleSpinButtonClick = async () => {
    const activeUserId = profile?.id || user?.id;
    if (!activeUserId || spinning || buying) return;
    setError('');
    setOutcome(null);
    setBuySuccessMsg('');

    if (!isSpinAvailable) {
      setError('লাকি স্পিন বর্তমানে বন্ধ রয়েছে।');
      return;
    }

    if (isFreeMode) {
      if (remainingFreeSpins < 1) {
        setError('আজকের ফ্রি স্পিন শেষ হয়ে গেছে। আগামীকাল আবার চেষ্টা করুন!');
        return;
      }
    } else if (activeCardCount < 1) {
      // Paid mode: never allow direct money spin without card
      openBuyCardModal(true);
      return;
    }

    setSpinning(true);
    try {
      const { data, error: rpcErr } = await supabase.rpc('play_lucky_spin', {
        p_user_id: activeUserId,
        p_tier: isFreeMode ? 'free' : effectiveSelectedTier,
        p_use_ticket: !isFreeMode,
      });

      if (rpcErr) {
        if (
          rpcErr.code === 'PGRST202' ||
          rpcErr.code === '42883' ||
          rpcErr.message?.includes('play_lucky_spin')
        ) {
          throw new Error('এই মুহূর্তে সার্ভিসটি সাময়িকভাবে অনুপলব্ধ। কিছুক্ষণ পর আবার চেষ্টা করুন।');
        }
        throw new Error(rpcErr.message);
      }

      const result = Array.isArray(data) ? data[0] : data;
      if (!result?.success) {
        throw new Error(result?.error || 'স্পিন সম্পন্ন করা যায়নি।');
      }

      const playedFree = Boolean(result.is_free || result.mode === 'free' || isFreeMode);

      if (playedFree) {
        setFreeUsedToday(Number(result.used_today ?? freeUsedToday + 1));
      } else {
        setSpinCards((prev) => ({
          ...prev,
          [effectiveSelectedTier]: Math.max(
            0,
            Number(result.remaining_tickets ?? prev[effectiveSelectedTier] - 1)
          ),
        }));
      }

      // Notify Telegram Bot
      const spinCostVal = playedFree ? 0 : Number(result.spin_cost ?? activeTier.spin_price);
      const winAmtVal = Number(result.win_amount ?? 0);
      const userNetVal = Number((winAmtVal - spinCostVal).toFixed(2));
      const adminNetVal = Number((spinCostVal - winAmtVal).toFixed(2));
      const userStatusText =
        userNetVal > 0
          ? `লাভ: +৳${userNetVal}`
          : userNetVal < 0
            ? `ক্ষতি: ৳${Math.abs(userNetVal)}`
            : `সম-সমান (৳0)`;
      const adminStatusText =
        adminNetVal > 0
          ? `লাভ: +৳${adminNetVal}`
          : adminNetVal < 0
            ? `ক্ষতি: ৳${Math.abs(adminNetVal)}`
            : `সম-সমান (৳0)`;
      const playerName =
        profile?.fullName ||
        user.user_metadata?.full_name ||
        user.email?.split('@')[0] ||
        'User';
      const playerEmail = profile?.email || user.email || '';

      void sendTelegramMessage(
        playedFree
          ? `🎁 <b>Lucky Spin Played (FREE)</b>\n\n` +
              `👤 <b>User:</b> ${escapeTelegramHtml(playerName)}\n` +
              `📧 <b>Email:</b> ${escapeTelegramHtml(playerEmail)}\n` +
              `🎁 <b>Spin Win:</b> ৳${winAmtVal} (${escapeTelegramHtml(result.segment_label || '')})\n` +
              `🔁 <b>Free Spins Today:</b> ${Number(result.used_today ?? freeUsedToday + 1)} / ${Number(result.free_daily_limit ?? freeDailyLimit)}\n` +
              `💰 <b>New Balance:</b> ৳${Number(result.new_balance ?? 0).toFixed(2)}\n` +
              `🕒 <b>Time:</b> ${escapeTelegramHtml(formatBdTime())}`
          : `🎡 <b>Lucky Spin Played</b>\n\n` +
              `👤 <b>User:</b> ${escapeTelegramHtml(playerName)}\n` +
              `📧 <b>Email:</b> ${escapeTelegramHtml(playerEmail)}\n` +
              `🏷️ <b>Option:</b> ${escapeTelegramHtml(activeTier.name)} (${escapeTelegramHtml(activeTier.subtitle)})\n` +
              `💳 <b>Spin Cost:</b> ৳${spinCostVal}\n` +
              `🎁 <b>Spin Win:</b> ৳${winAmtVal} (${escapeTelegramHtml(result.segment_label || '')})\n` +
              `📊 <b>User Result:</b> ${escapeTelegramHtml(userStatusText)}\n` +
              `🏦 <b>Admin Result:</b> ${escapeTelegramHtml(adminStatusText)}\n` +
              `🎫 <b>Cards Left:</b> ${Number(result.remaining_tickets ?? 0)} টি\n` +
              `💰 <b>New Balance:</b> ৳${Number(result.new_balance ?? 0).toFixed(2)}\n` +
              `🕒 <b>Time:</b> ${escapeTelegramHtml(formatBdTime())}`,
        playedFree ? 'spin_free' : 'spin_paid'
      );

      const chosenIdx = Math.max(0, Math.min(segments.length - 1, Number(result.segment_index ?? 0)));
      const targetMod = (360 - (((chosenIdx + 0.5) * sliceAngle) % 360)) % 360;
      const currentMod = ((rotation % 360) + 360) % 360;
      let delta = targetMod - currentMod;
      if (delta < 0) delta += 360;
      const jitter = (Math.random() - 0.5) * (sliceAngle * 0.42);
      const nextRotation = rotation + 5 * 360 + delta + jitter;

      setRotation(nextRotation);

      setTimeout(async () => {
        setOutcome({
          segment_label: result.segment_label,
          spin_cost: spinCostVal,
          win_amount: winAmtVal,
          net_change: Number(result.net_change ?? userNetVal),
          new_balance: Number(result.new_balance),
          tier: playedFree ? 'free' : effectiveSelectedTier,
          is_free: playedFree,
        });
        setSpinning(false);
        await Promise.all([refreshProfile(), loadData(false)]);
      }, 4200);
    } catch (err: any) {
      setError(err?.message || 'স্পিন করতে সমস্যা হয়েছে।');
      setSpinning(false);
    }
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-transparent dark:bg-slate-950 font-sans pb-24 relative text-slate-900 dark:text-slate-100">
      <div className="absolute top-0 left-0 w-full h-80 bg-gradient-to-b from-amber-500/10 dark:from-amber-950/35 via-slate-50 dark:via-slate-950 to-transparent -z-10"></div>

      <header className="sticky top-0 z-20 backdrop-blur-md bg-white/85 dark:bg-slate-950/85 border-b border-slate-200 dark:border-slate-900">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              className="p-2.5 sm:p-3 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm transition shrink-0"
            >
              <ArrowLeft className="w-5 h-5 text-slate-700 dark:text-slate-300" />
            </Link>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2 truncate">
                <Disc className="w-5 h-5 text-amber-500 dark:text-amber-400 shrink-0" />
                <span className="truncate">Lucky Spin (লাকি স্পিন)</span>
              </h1>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 sm:px-3.5 py-2 rounded-2xl text-right shadow-sm shrink-0">
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase">ব্যালেন্স</p>
            <p className="text-xs sm:text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums">৳{currentBalance.toFixed(2)}</p>
          </div>
        </div>
      </header>

      <main className="px-3 sm:px-6 lg:px-8 py-6 max-w-6xl mx-auto space-y-6">
        {loading ? (
          <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 flex flex-col items-center justify-center gap-3 shadow-sm">
            <Loader2 className="w-8 h-8 animate-spin text-amber-500 dark:text-amber-400" />
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">লোড হচ্ছে...</p>
          </div>
        ) : !config.enabled || (!isFreeMode && enabledTiers.length === 0) ? (
          <div className="max-w-lg mx-auto bg-white dark:bg-slate-900/70 border border-rose-200 dark:border-rose-500/30 rounded-3xl p-10 text-center space-y-3 shadow-sm">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
              <Lock className="w-7 h-7 text-rose-600 dark:text-rose-400" />
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              লাকি স্পিন বর্তমানে বন্ধ রয়েছে
            </h2>
            <p className="text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 leading-relaxed">
              {config.notice?.trim() || 'পরবর্তী আপডেটে আবার চালু হলে এখান থেকে খেলতে পারবেন।'}
            </p>
          </div>
        ) : (
          <>
            {config.notice?.trim() && (
              <div className="w-full p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 text-xs font-bold text-amber-800 dark:text-amber-300 text-center break-words">
                {config.notice}
              </div>
            )}

            {/* Top Enabled Options (Paid Mode Only — disabled tiers are completely hidden) */}
            {!isFreeMode && (
              <div
                className={`grid gap-2.5 sm:gap-4 ${
                  enabledTiers.length === 1
                    ? 'grid-cols-1 max-w-sm mx-auto'
                    : enabledTiers.length === 2
                      ? 'grid-cols-2'
                      : 'grid-cols-3'
                }`}
              >
                {enabledTiers.map((tierKey) => {
                  const tierCfg = config.tiers[tierKey];
                  const vis = TIER_VISUALS[tierKey];
                  const TierIcon = vis.icon;
                  const isSelected = effectiveSelectedTier === tierKey;
                  const tierCards = spinCards[tierKey] || 0;

                  return (
                    <button
                      key={tierKey}
                      type="button"
                      disabled={spinning}
                      onClick={() => handleSelectTier(tierKey)}
                      className={`relative min-w-0 rounded-2xl p-3 sm:p-4 border text-left transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer ${
                        isSelected
                          ? vis.activeCard
                          : 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 shadow-sm'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 mb-1.5 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black border ${vis.badge}`}
                        >
                          <TierIcon className="w-3 h-3 shrink-0" />
                          {tierCfg.name}
                        </span>
                        {tierCards > 0 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-slate-950/90 border border-emerald-200 dark:border-slate-700 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                            <CreditCard className="w-2.5 h-2.5" />
                            {tierCards}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-base font-black text-slate-900 dark:text-white truncate">
                        {tierCfg.subtitle}
                      </p>
                      <p className="text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-300 mt-0.5">
                        কার্ড মূল্য: ৳{tierCfg.spin_price}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Spin Wheel */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="lg:col-span-7 bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-[2rem] p-5 sm:p-8 shadow-xl dark:shadow-2xl flex flex-col items-center text-center space-y-5 min-w-0"
              >
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {isFreeMode ? (
                    <>
                      <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-black bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30">
                        <Gift className="w-3.5 h-3.5" />
                        ফ্রি স্পিন মোড (বিনামূল্যে)
                      </div>
                      <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-black text-emerald-700 dark:text-emerald-300">
                        আজকের বাকি: {remainingFreeSpins} / {freeDailyLimit} টি
                      </div>
                    </>
                  ) : (
                    <>
                      <div className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-black ${activeVisual.badge}`}>
                        <Coins className="w-3.5 h-3.5" />
                        {activeTier.name} ({activeTier.subtitle}) • ৳{activeTier.spin_price}
                      </div>
                      <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-black text-emerald-700 dark:text-emerald-300">
                        <CreditCard className="w-3.5 h-3.5" />
                        স্পিন কার্ড: {activeCardCount} টি
                      </div>
                    </>
                  )}
                </div>

                {/* Wheel Container */}
                <div className="relative w-64 h-64 sm:w-80 sm:h-80 flex items-center justify-center my-2">
                  {/* Top Pointer */}
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 drop-shadow-xl">
                    <div className="w-0 h-0 border-l-[14px] border-l-transparent border-r-[14px] border-r-transparent border-t-[26px] border-t-amber-500 dark:border-t-amber-400" />
                  </div>

                  {/* Outer Glow Ring */}
                  <div className={`absolute inset-0 rounded-full border-[6px] pointer-events-none ${activeVisual.ring}`} />

                  {/* Rotating SVG Wheel */}
                  <div
                    className="w-full h-full rounded-full overflow-hidden shadow-2xl border-4 border-slate-200 dark:border-slate-800"
                    style={{
                      transform: `rotate(${rotation}deg)`,
                      transition: spinning
                        ? 'transform 4.2s cubic-bezier(0.15, 0.85, 0.15, 1)'
                        : 'none',
                    }}
                  >
                    <svg viewBox="0 0 320 320" className="w-full h-full">
                      {segments.map((seg, i) => {
                        const startAngle = i * sliceAngle - 90;
                        const endAngle = (i + 1) * sliceAngle - 90;
                        const midAngle = startAngle + sliceAngle / 2;
                        const textPos = polarToCartesian(160, 160, 102, midAngle);

                        return (
                          <g key={seg.id || i}>
                            <path
                              d={describeSector(160, 160, 158, startAngle, endAngle)}
                              fill={seg.color}
                              stroke="#0f172a"
                              strokeWidth="2"
                            />
                            <text
                              x={textPos.x}
                              y={textPos.y}
                              fill="#ffffff"
                              fontSize={segments.length > 8 ? '11' : '13'}
                              fontWeight="900"
                              textAnchor="middle"
                              dominantBaseline="middle"
                              transform={`rotate(${midAngle + 90}, ${textPos.x}, ${textPos.y})`}
                            >
                              {seg.label}
                            </text>
                          </g>
                        );
                      })}
                      <circle cx="160" cy="160" r="24" fill="#0f172a" stroke="#f59e0b" strokeWidth="4" />
                      <text
                        x="160"
                        y="161"
                        fill="#fbbf24"
                        fontSize="10"
                        fontWeight="900"
                        textAnchor="middle"
                        dominantBaseline="middle"
                      >
                        {isFreeMode ? 'FREE' : 'SPIN'}
                      </text>
                    </svg>
                  </div>
                </div>

                {error && (
                  <div className="w-full p-3.5 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 rounded-2xl text-xs font-bold text-rose-700 dark:text-rose-300">
                    {error}
                  </div>
                )}

                {buySuccessMsg && (
                  <div className="w-full p-3.5 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-2xl text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{buySuccessMsg}</span>
                  </div>
                )}

                {outcome && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={`w-full p-4 rounded-2xl border space-y-1 ${
                      outcome.win_amount >= outcome.spin_cost
                        ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    <p className="text-base font-black flex items-center justify-center gap-2">
                      <Sparkles className="w-5 h-5" />
                      আপনি পেয়েছেন: ৳{outcome.win_amount}
                    </p>
                  </motion.div>
                )}

                {/* Single Primary Spin Button */}
                <div className="w-full max-w-sm space-y-2.5">
                  <button
                    type="button"
                    onClick={handleSpinButtonClick}
                    disabled={spinning || buying || !isTierActive}
                    className={`w-full py-4 px-6 rounded-2xl bg-gradient-to-r ${activeVisual.button} disabled:opacity-50 disabled:cursor-not-allowed text-white font-black text-base shadow-xl flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer`}
                  >
                    {spinning ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        স্পিন ঘুরছে...
                      </>
                    ) : isFreeMode ? (
                      remainingFreeSpins > 0 ? (
                        <>
                          <Gift className="w-5 h-5" />
                          ফ্রি স্পিন করুন (বাকি {remainingFreeSpins}টি)
                        </>
                      ) : (
                        <>
                          <Lock className="w-5 h-5" />
                          আজকের ফ্রি স্পিন শেষ
                        </>
                      )
                    ) : (
                      <>
                        <Disc className="w-5 h-5" />
                        স্পিন করুন
                      </>
                    )}
                  </button>

                  {!isFreeMode && activeCardCount > 0 && (
                    <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      এই অপশনে আপনার {activeCardCount}টি স্পিন কার্ড আছে।
                    </p>
                  )}
                  {isFreeMode && remainingFreeSpins === 0 && (
                    <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      আগামীকাল রাত ১২টার পর (BD Time) আবার ফ্রি স্পিন পাবেন।
                    </p>
                  )}
                </div>
              </motion.div>

              {/* Right Column: Free Spin Status OR Spin Card Balance + Recent History */}
              <div className="lg:col-span-5 space-y-6 min-w-0">
                {isFreeMode ? (
                  <div className="bg-white dark:bg-slate-900/70 border border-emerald-200 dark:border-emerald-500/30 rounded-3xl p-6 space-y-4 shadow-sm">
                    <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                      <Gift className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      আজকের ফ্রি স্পিন স্ট্যাটাস
                    </h3>
                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      <div className="rounded-2xl p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <p className="text-[10px] font-bold text-slate-500">দৈনিক লিমিট</p>
                        <p className="text-lg font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                          {freeDailyLimit} টি
                        </p>
                      </div>
                      <div className="rounded-2xl p-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25">
                        <p className="text-[10px] font-bold text-amber-700 dark:text-amber-300">ব্যবহৃত</p>
                        <p className="text-lg font-black text-amber-700 dark:text-amber-300 mt-0.5 tabular-nums">
                          {freeUsedToday} টি
                        </p>
                      </div>
                      <div className="rounded-2xl p-3 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25">
                        <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">বাকি আছে</p>
                        <p className="text-lg font-black text-emerald-700 dark:text-emerald-300 mt-0.5 tabular-nums">
                          {remainingFreeSpins} টি
                        </p>
                      </div>
                    </div>
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 text-center">
                      কোনো টাকা ছাড়াই প্রতিদিন {freeDailyLimit}টি ফ্রি স্পিন করতে পারবেন। রাত ১২টায় রিসেট হবে।
                    </p>
                  </div>
                ) : (
                  <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                      <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        আপনার স্পিন কার্ড
                      </h3>
                      <button
                        type="button"
                        disabled={spinning || !isSpinAvailable}
                        onClick={() => openBuyCardModal(false)}
                        className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-600/20 hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 hover:text-white border border-indigo-200 dark:border-indigo-500/30 text-xs font-black flex items-center gap-1 transition disabled:opacity-50 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> কার্ড কিনুন
                      </button>
                    </div>

                    <div
                      className={`grid gap-2.5 ${
                        enabledTiers.length === 1
                          ? 'grid-cols-1'
                          : enabledTiers.length === 2
                            ? 'grid-cols-2'
                            : 'grid-cols-3'
                      }`}
                    >
                      {enabledTiers.map((tKey) => {
                        const tCfg = config.tiers[tKey];
                        return (
                          <button
                            key={tKey}
                            type="button"
                            disabled={spinning}
                            onClick={() => handleSelectTier(tKey)}
                            className={`rounded-2xl p-3 border text-center transition cursor-pointer ${
                              effectiveSelectedTier === tKey
                                ? 'bg-amber-50 dark:bg-slate-950 border-amber-500/60 dark:border-amber-500/50'
                                : 'bg-slate-50 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <p className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                              {tCfg.name}
                            </p>
                            <p className="text-[10px] font-bold text-slate-500">
                              {tCfg.subtitle}
                            </p>
                            <p className="text-base font-black text-emerald-600 dark:text-emerald-400 mt-1">
                              {spinCards[tKey] || 0} টি
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Recent Spins */}
                <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm">
                  <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                    <History className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    আপনার সাম্প্রতিক স্পিন
                  </h3>
                  {spinHistory.length === 0 ? (
                    <p className="text-xs text-slate-500 font-bold text-center py-8">
                      এখনও কোনো স্পিন করা হয়নি।
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-[22rem] overflow-y-auto pr-1">
                      {spinHistory.map((log) => {
                        const isFreeLog = Boolean(log.is_free || log.tier === 'free');
                        const logTierKey: SpinTierKey =
                          log.tier === 'low' || log.tier === 'high' ? log.tier : 'medium';
                        const logTierCfg = config.tiers[logTierKey];

                        return (
                          <div
                            key={log.id}
                            className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-black text-slate-800 dark:text-slate-200 truncate">
                                প্রাপ্তি: ৳{log.win_amount}
                              </p>
                              <p className="text-[10px] text-slate-500 font-bold mt-0.5">
                                {isFreeLog
                                  ? 'ফ্রি স্পিন (FREE)'
                                  : `${logTierCfg.name} (${logTierCfg.subtitle}) • ৳${log.spin_cost}`}
                              </p>
                            </div>
                            <span
                              className={`text-xs font-black px-2.5 py-1 rounded-lg border shrink-0 ${
                                isFreeLog
                                  ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-50 dark:bg-slate-900 border-amber-200 dark:border-slate-800 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {log.segment_label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Buy Spin Card Popup Modal */}
      <AnimatePresence>
        {showBuyModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => !buying && setShowBuyModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      {activeTier.name} ({activeTier.subtitle}) স্পিন কার্ড
                    </h3>
                    <p className="text-xs font-bold text-amber-600 dark:text-amber-400">
                      প্রতি স্পিন কার্ড: ৳{activeTier.spin_price}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={buying}
                  onClick={() => setShowBuyModal(false)}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 leading-relaxed">
                {openedFromZeroCards
                  ? `আপনার কোনো স্পিন কার্ড নেই। আপনি প্রতি কার্ড ৳${activeTier.spin_price} টাকা দিয়ে স্পিন কার্ড কিনে স্পিন করতে পারবেন।`
                  : `আপনি প্রতি কার্ড ৳${activeTier.spin_price} টাকা দিয়ে ${activeTier.name} (${activeTier.subtitle}) স্পিন কার্ড কিনতে পারবেন।`}
              </div>

              <form onSubmit={handleConfirmBuyCards} className="space-y-4">
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-2">
                    স্পিন কার্ডের পরিমাণ লিখুন
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={100}
                    value={buyQtyInput}
                    onChange={(e) => {
                      setBuyQtyInput(e.target.value);
                      setModalError('');
                    }}
                    placeholder="যেমন: 1, 3, 5"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-amber-500 rounded-2xl px-4 py-3 text-base font-black text-slate-900 dark:text-white outline-none transition"
                  />

                  <div className="grid grid-cols-4 gap-2 mt-2.5">
                    {[1, 3, 5, 10].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setBuyQtyInput(String(preset));
                          setModalError('');
                        }}
                        className={`py-2 rounded-xl text-xs font-black border transition ${
                          parsedBuyQty === preset
                            ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400 dark:border-amber-500/50'
                            : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        {preset}টি
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Calculated Total Amount & Balance */}
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-500 dark:text-slate-400">মোট অ্যামাউন্ট:</span>
                    <span className="text-base font-black text-amber-600 dark:text-amber-400">
                      ৳{totalBuyCost.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-bold border-t border-slate-200 dark:border-slate-800/80 pt-2">
                    <span className="text-slate-500 dark:text-slate-400">আপনার ব্যালেন্স:</span>
                    <span
                      className={`font-black ${
                        canAffordBuy || !validBuyQty ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      ৳{currentBalance.toFixed(2)}
                    </span>
                  </div>
                </div>

                {validBuyQty && !canAffordBuy && (
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2.5 flex-wrap">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>আপনার অ্যাকাউন্টে পর্যাপ্ত ব্যালেন্স নেই।</span>
                    </div>
                    <Link
                      to="/deposit"
                      className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-black transition shrink-0"
                    >
                      ডিপোজিট করুন
                    </Link>
                  </div>
                )}

                {modalError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs font-bold text-rose-700 dark:text-rose-300">
                    {modalError}
                  </div>
                )}

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={buying}
                    onClick={() => setShowBuyModal(false)}
                    className="px-4 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-black text-xs transition"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={buying || !validBuyQty || !canAffordBuy}
                    className="flex-1 py-3.5 px-5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-black text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition active:scale-[0.98]"
                  >
                    {buying ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        কেনা হচ্ছে...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        কনফার্ম করুন (৳{totalBuyCost})
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
