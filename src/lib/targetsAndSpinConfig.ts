import { supabase } from './supabase';

export type DailyTargetTaskType =
  | 'gmail'
  | 'facebook'
  | 'instagram'
  | 'microjob'
  | 'dailyjob'
  | 'all_jobs'
  | 'referral'
  | 'any';

export interface DailyTargetRule {
  id: string;
  title: string;
  task_type: DailyTargetTaskType;
  required_count: number;
  bonus_amount: number;
  active: boolean;
}

export interface LuckySpinSegment {
  id: string;
  label: string;
  reward: number;
  weight: number;
  color: string;
}

export type SpinTierKey = 'low' | 'medium' | 'high';

export interface LuckySpinTierConfig {
  key: SpinTierKey;
  name: string;
  subtitle: string;
  enabled: boolean;
  spin_price: number;
  segments: LuckySpinSegment[];
}

export type LuckySpinMode = 'paid' | 'free';

export interface LuckySpinConfig {
  enabled: boolean;
  mode: LuckySpinMode;
  free_daily_limit: number;
  free_segments: LuckySpinSegment[];
  spin_price: number;
  notice?: string;
  segments: LuckySpinSegment[];
  tiers: Record<SpinTierKey, LuckySpinTierConfig>;
}

export const SPIN_TIER_ORDER: SpinTierKey[] = ['low', 'medium', 'high'];

export const TASK_TYPE_META: Record<
  DailyTargetTaskType,
  {
    label: string;
    shortLabel: string;
    route: string;
    badgeClass: string;
  }
> = {
  gmail: {
    label: 'জিমেইলের কাজ (Gmail Work)',
    shortLabel: 'জিমেইল কাজ',
    route: '/sell/gmail',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
  facebook: {
    label: 'ফেসবুকের কাজ (Facebook Work)',
    shortLabel: 'ফেসবুক কাজ',
    route: '/sell/fb',
    badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
  },
  instagram: {
    label: 'ইন্সটাগ্রামের কাজ (Instagram Work)',
    shortLabel: 'ইন্সটাগ্রাম কাজ',
    route: '/sell/ig',
    badgeClass: 'bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-500/30',
  },
  microjob: {
    label: 'মাইক্রো জব (Micro Job)',
    shortLabel: 'মাইক্রো জব',
    route: '/micro-jobs',
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  },
  dailyjob: {
    label: 'ডেইলি জব (Daily Job)',
    shortLabel: 'ডেইলি জব',
    route: '/daily-jobs',
    badgeClass: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/30',
  },
  all_jobs: {
    label: 'সকল জব (Micro + Daily Job)',
    shortLabel: 'যেকোনো জব',
    route: '/daily-jobs',
    badgeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
  },
  referral: {
    label: 'রেফার (Active Referral)',
    shortLabel: 'রেফার',
    route: '/refer',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  any: {
    label: 'যেকোনো কাজ (All Approved Tasks)',
    shortLabel: 'যেকোনো কাজ',
    route: '/daily-jobs',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
};

export const DEFAULT_DAILY_TARGETS: DailyTargetRule[] = [
  {
    id: 'target_gmail_1',
    title: 'আজকে ১টি জিমেইলের কাজ সম্পন্ন',
    task_type: 'gmail',
    required_count: 1,
    bonus_amount: 5,
    active: true,
  },
  {
    id: 'target_gmail_3',
    title: 'আজকে ৩টি জিমেইলের কাজ সম্পন্ন',
    task_type: 'gmail',
    required_count: 3,
    bonus_amount: 15,
    active: true,
  },
  {
    id: 'target_jobs_3',
    title: 'আজকে ৩টি জব সম্পন্ন',
    task_type: 'all_jobs',
    required_count: 3,
    bonus_amount: 10,
    active: true,
  },
];

export const DEFAULT_LOW_SPIN_SEGMENTS: LuckySpinSegment[] = [
  { id: 'low_loss_0a', label: '৳0', reward: 0, weight: 25, color: '#e11d48' },
  { id: 'low_3', label: '৳3', reward: 3, weight: 22, color: '#ea580c' },
  { id: 'low_5', label: '৳5', reward: 5, weight: 20, color: '#4f46e5' },
  { id: 'low_1', label: '৳1', reward: 1, weight: 15, color: '#475569' },
  { id: 'low_7', label: '৳7', reward: 7, weight: 10, color: '#059669' },
  { id: 'low_loss_0b', label: '৳0', reward: 0, weight: 15, color: '#be123c' },
  { id: 'low_13', label: '৳13', reward: 13, weight: 5, color: '#7c3aed' },
  { id: 'low_6', label: '৳6', reward: 6, weight: 10, color: '#d97706' },
];

export const DEFAULT_LUCKY_SPIN_SEGMENTS: LuckySpinSegment[] = [
  { id: 'seg_loss_0a', label: '৳0', reward: 0, weight: 25, color: '#e11d48' },
  { id: 'seg_5', label: '৳5', reward: 5, weight: 22, color: '#ea580c' },
  { id: 'seg_10', label: '৳10', reward: 10, weight: 20, color: '#4f46e5' },
  { id: 'seg_2', label: '৳2', reward: 2, weight: 15, color: '#475569' },
  { id: 'seg_15', label: '৳15', reward: 15, weight: 10, color: '#059669' },
  { id: 'seg_loss_0b', label: '৳0', reward: 0, weight: 15, color: '#be123c' },
  { id: 'seg_25', label: '৳25', reward: 25, weight: 5, color: '#7c3aed' },
  { id: 'seg_12', label: '৳12', reward: 12, weight: 10, color: '#d97706' },
];

export const DEFAULT_HIGH_SPIN_SEGMENTS: LuckySpinSegment[] = [
  { id: 'high_loss_0a', label: '৳0', reward: 0, weight: 25, color: '#e11d48' },
  { id: 'high_50', label: '৳50', reward: 50, weight: 22, color: '#ea580c' },
  { id: 'high_100', label: '৳100', reward: 100, weight: 20, color: '#4f46e5' },
  { id: 'high_20', label: '৳20', reward: 20, weight: 15, color: '#475569' },
  { id: 'high_150', label: '৳150', reward: 150, weight: 10, color: '#059669' },
  { id: 'high_loss_0b', label: '৳0', reward: 0, weight: 15, color: '#be123c' },
  { id: 'high_250', label: '৳250', reward: 250, weight: 5, color: '#7c3aed' },
  { id: 'high_120', label: '৳120', reward: 120, weight: 10, color: '#d97706' },
];

export const DEFAULT_LUCKY_SPIN_TIERS: Record<SpinTierKey, LuckySpinTierConfig> = {
  low: {
    key: 'low',
    name: 'Starter',
    subtitle: 'স্টার্টার',
    enabled: true,
    spin_price: 5,
    segments: DEFAULT_LOW_SPIN_SEGMENTS,
  },
  medium: {
    key: 'medium',
    name: 'Classic',
    subtitle: 'ক্লাসিক',
    enabled: true,
    spin_price: 10,
    segments: DEFAULT_LUCKY_SPIN_SEGMENTS,
  },
  high: {
    key: 'high',
    name: 'Premium',
    subtitle: 'প্রিমিয়াম',
    enabled: true,
    spin_price: 100,
    segments: DEFAULT_HIGH_SPIN_SEGMENTS,
  },
};

export const DEFAULT_FREE_SPIN_SEGMENTS: LuckySpinSegment[] = [
  { id: 'free_loss_0a', label: '৳0', reward: 0, weight: 30, color: '#64748b' },
  { id: 'free_1', label: '৳1', reward: 1, weight: 25, color: '#059669' },
  { id: 'free_2', label: '৳2', reward: 2, weight: 15, color: '#0284c7' },
  { id: 'free_05', label: '৳0.5', reward: 0.5, weight: 20, color: '#d97706' },
  { id: 'free_3', label: '৳3', reward: 3, weight: 8, color: '#7c3aed' },
  { id: 'free_loss_0b', label: '৳0', reward: 0, weight: 22, color: '#e11d48' },
  { id: 'free_5', label: '৳5', reward: 5, weight: 3, color: '#ea580c' },
  { id: 'free_1b', label: '৳1', reward: 1, weight: 18, color: '#0d9488' },
];

export const DEFAULT_LUCKY_SPIN_CONFIG: LuckySpinConfig = {
  enabled: true,
  mode: 'paid',
  free_daily_limit: 1,
  free_segments: DEFAULT_FREE_SPIN_SEGMENTS,
  spin_price: 10,
  notice: '',
  segments: DEFAULT_LUCKY_SPIN_SEGMENTS,
  tiers: DEFAULT_LUCKY_SPIN_TIERS,
};

export function getBdDateString(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    const utcPlus6 = new Date(date.getTime() + 6 * 60 * 60 * 1000);
    return utcPlus6.toISOString().slice(0, 10);
  }
}

export function getBdDayRangeISO(date: Date = new Date()): {
  dateStr: string;
  startISO: string;
  endISO: string;
} {
  const dateStr = getBdDateString(date);
  const start = new Date(`${dateStr}T00:00:00+06:00`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return {
    dateStr,
    startISO: start.toISOString(),
    endISO: end.toISOString(),
  };
}

export function normalizeDailyTargets(raw: unknown): DailyTargetRule[] {
  if (!Array.isArray(raw)) return DEFAULT_DAILY_TARGETS;

  const validTypes = Object.keys(TASK_TYPE_META) as DailyTargetTaskType[];
  return raw
    .filter((item): item is Record<string, any> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const taskType: DailyTargetTaskType = validTypes.includes(item.task_type)
        ? item.task_type
        : 'any';
      const requiredCount = Math.max(1, Math.floor(Number(item.required_count) || 1));
      const bonusAmount = Math.max(0.5, Number(item.bonus_amount) || 5);
      const fallbackTitle = `আজকে ${requiredCount}টি ${TASK_TYPE_META[taskType].shortLabel}`;

      return {
        id: String(item.id || `target_${idx + 1}`),
        title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : fallbackTitle,
        task_type: taskType,
        required_count: requiredCount,
        bonus_amount: bonusAmount,
        active: item.active !== false,
      };
    });
}

function normalizeSegments(rawSegments: unknown, fallback: LuckySpinSegment[]): LuckySpinSegment[] {
  const segmentsRaw = Array.isArray(rawSegments) ? rawSegments : fallback;
  const segments: LuckySpinSegment[] = segmentsRaw
    .filter((s: any) => s && typeof s === 'object')
    .map((s: any, idx: number) => ({
      id: String(s.id || `seg_${idx + 1}`),
      label: typeof s.label === 'string' && s.label.trim() ? s.label.trim() : `৳${Number(s.reward) || 0}`,
      reward: Math.max(0, Number(s.reward) || 0),
      weight: Math.max(1, Number(s.weight) || 1),
      color:
        typeof s.color === 'string' && s.color.trim()
          ? s.color.trim()
          : fallback[idx % fallback.length].color,
    }));

  return segments.length >= 2 ? segments : fallback;
}

function normalizeTier(
  key: SpinTierKey,
  rawTier: any,
  fallbackTier: LuckySpinTierConfig
): LuckySpinTierConfig {
  if (!rawTier || typeof rawTier !== 'object') return fallbackTier;

  const legacySubtitles = ['লো', 'মিডিয়াম', 'হাই'];
  const rawSub = typeof rawTier.subtitle === 'string' ? rawTier.subtitle.trim() : '';

  return {
    key,
    name:
      typeof rawTier.name === 'string' && rawTier.name.trim()
        ? rawTier.name.trim()
        : fallbackTier.name,
    subtitle:
      rawSub && !legacySubtitles.includes(rawSub)
        ? rawSub
        : fallbackTier.subtitle,
    enabled: rawTier.enabled !== false,
    spin_price: Math.max(1, Number(rawTier.spin_price) || fallbackTier.spin_price),
    segments: normalizeSegments(rawTier.segments, fallbackTier.segments),
  };
}

export function normalizeLuckySpinConfig(raw: any): LuckySpinConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_LUCKY_SPIN_CONFIG;

  const rawTiers = raw.tiers && typeof raw.tiers === 'object' ? raw.tiers : null;

  // Backward compatibility: if old config only has top-level spin_price/segments, apply them to medium tier
  const mediumSource = rawTiers?.medium ?? {
    name: DEFAULT_LUCKY_SPIN_TIERS.medium.name,
    subtitle: DEFAULT_LUCKY_SPIN_TIERS.medium.subtitle,
    enabled: true,
    spin_price: raw.spin_price ?? DEFAULT_LUCKY_SPIN_TIERS.medium.spin_price,
    segments: raw.segments ?? DEFAULT_LUCKY_SPIN_TIERS.medium.segments,
  };

  const tiers: Record<SpinTierKey, LuckySpinTierConfig> = {
    low: normalizeTier('low', rawTiers?.low, DEFAULT_LUCKY_SPIN_TIERS.low),
    medium: normalizeTier('medium', mediumSource, DEFAULT_LUCKY_SPIN_TIERS.medium),
    high: normalizeTier('high', rawTiers?.high, DEFAULT_LUCKY_SPIN_TIERS.high),
  };

  const mode: LuckySpinMode = raw.mode === 'free' ? 'free' : 'paid';
  const freeDailyLimit = Math.max(1, Math.min(100, Math.floor(Number(raw.free_daily_limit) || 1)));
  const freeSegments = normalizeSegments(raw.free_segments, DEFAULT_FREE_SPIN_SEGMENTS);

  return {
    enabled: raw.enabled !== false,
    mode,
    free_daily_limit: freeDailyLimit,
    free_segments: freeSegments,
    spin_price: tiers.medium.spin_price,
    notice: typeof raw.notice === 'string' ? raw.notice : DEFAULT_LUCKY_SPIN_CONFIG.notice,
    segments: tiers.medium.segments,
    tiers,
  };
}

export async function loadDailyTargetsConfig(): Promise<DailyTargetRule[]> {
  try {
    const { data, error } = await supabase
      .from('page_rules')
      .select('rules_text')
      .eq('page_type', 'daily_targets_config')
      .single();

    if (!error && data?.rules_text) {
      const parsed = JSON.parse(data.rules_text);
      return normalizeDailyTargets(parsed);
    }
  } catch (e) {
    console.warn('Could not load daily targets config, using defaults:', e);
  }
  return DEFAULT_DAILY_TARGETS;
}

export async function saveDailyTargetsConfig(
  targets: DailyTargetRule[]
): Promise<{ success: boolean; error?: string }> {
  const normalized = normalizeDailyTargets(targets);
  try {
    const { error } = await supabase.from('page_rules').upsert(
      {
        page_type: 'daily_targets_config',
        rules_text: JSON.stringify(normalized),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'page_type' }
    );
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e?.message || 'Unknown error' };
  }
}

export async function loadLuckySpinConfig(): Promise<LuckySpinConfig> {
  try {
    const { data, error } = await supabase
      .from('page_rules')
      .select('rules_text')
      .eq('page_type', 'lucky_spin_config')
      .single();

    if (!error && data?.rules_text) {
      const parsed = JSON.parse(data.rules_text);
      return normalizeLuckySpinConfig(parsed);
    }
  } catch (e) {
    console.warn('Could not load lucky spin config, using defaults:', e);
  }
  return DEFAULT_LUCKY_SPIN_CONFIG;
}

export async function saveLuckySpinConfig(
  cfg: LuckySpinConfig
): Promise<{ success: boolean; error?: string }> {
  const normalized = normalizeLuckySpinConfig(cfg);
  try {
    const { error } = await supabase.from('page_rules').upsert(
      {
        page_type: 'lucky_spin_config',
        rules_text: JSON.stringify(normalized),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'page_type' }
    );
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e?.message || 'Unknown error' };
  }
}
