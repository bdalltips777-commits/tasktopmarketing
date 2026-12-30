import { supabase } from './supabase';

export interface MethodWithdrawConfig {
  enabled: boolean;
  min_amount: number;
  max_amount: number;
  disabled_amounts: number[];
  available_amounts: number[];
  custom_fees: Record<string, number>;
  closed_notice?: string;
}

export type ReferralCountMode = 'active' | 'all';
export type ReferralPeriodMode =
  | 'lifetime'
  | 'per_withdraw'
  | 'last_7_days'
  | 'last_30_days'
  | 'custom_days';

export interface WithdrawReferralRequirement {
  enabled: boolean;
  required_count: number;
  count_mode: ReferralCountMode;
  period_mode: ReferralPeriodMode;
  custom_days: number;
  reset_on_withdraw: boolean;
}

export interface WithdrawSettingsConfig {
  bKash: MethodWithdrawConfig;
  Nagad: MethodWithdrawConfig;
  referral_requirement: WithdrawReferralRequirement;
}

export type WithdrawMethodName = 'bKash' | 'Nagad';

export const DEFAULT_REFERRAL_REQUIREMENT: WithdrawReferralRequirement = {
  enabled: false,
  required_count: 1,
  count_mode: 'active',
  period_mode: 'lifetime',
  custom_days: 7,
  reset_on_withdraw: false,
};

export const DEFAULT_AMOUNTS: number[] = [50, 100, 200, 300, 500, 1000, 2000];

export const DEFAULT_FEE_MAP: Record<number, number> = {
  50: 10,
  100: 15,
  200: 25,
  300: 35,
  500: 50,
  1000: 80,
  2000: 100,
};

export function createDefaultMethodConfig(minAmount = 50): MethodWithdrawConfig {
  return {
    enabled: true,
    min_amount: minAmount,
    max_amount: 2000,
    disabled_amounts: [],
    available_amounts: [...DEFAULT_AMOUNTS],
    custom_fees: {
      '50': 10,
      '100': 15,
      '200': 25,
      '300': 35,
      '500': 50,
      '1000': 80,
      '2000': 100,
    },
    closed_notice: '',
  };
}

export const DEFAULT_WITHDRAW_SETTINGS: WithdrawSettingsConfig = {
  bKash: createDefaultMethodConfig(50),
  Nagad: createDefaultMethodConfig(50),
  referral_requirement: { ...DEFAULT_REFERRAL_REQUIREMENT },
};

const VALID_PERIOD_MODES: ReferralPeriodMode[] = [
  'lifetime',
  'per_withdraw',
  'last_7_days',
  'last_30_days',
  'custom_days',
];

function normalizeReferralRequirement(raw: any): WithdrawReferralRequirement {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_REFERRAL_REQUIREMENT };
  }
  const parsedCount = Math.max(0, Math.floor(Number(raw.required_count ?? 1) || 0));
  const mode: ReferralCountMode = raw.count_mode === 'all' ? 'all' : 'active';
  const rawPeriod = String(raw.period_mode || 'lifetime') as ReferralPeriodMode;
  const periodMode: ReferralPeriodMode = VALID_PERIOD_MODES.includes(rawPeriod)
    ? rawPeriod
    : 'lifetime';
  const customDays = Math.max(1, Math.min(3650, Math.floor(Number(raw.custom_days ?? 7) || 7)));
  const resetOnWithdraw = Boolean(raw.reset_on_withdraw) || periodMode === 'per_withdraw';

  return {
    enabled: Boolean(raw.enabled),
    required_count: parsedCount,
    count_mode: mode,
    period_mode: periodMode,
    custom_days: customDays,
    reset_on_withdraw: resetOnWithdraw,
  };
}

export function getReferralPeriodLabel(req?: Partial<WithdrawReferralRequirement> | null): string {
  if (!req) return 'লাইফটাইম';
  const period = req.period_mode || 'lifetime';
  const customDays = Math.max(1, Math.floor(Number(req.custom_days || 7)));
  const resetEach = Boolean(req.reset_on_withdraw) || period === 'per_withdraw';

  if (period === 'per_withdraw') {
    return 'প্রতি উইথড্রতে নতুন রেফার';
  }
  let base = 'লাইফটাইম';
  if (period === 'last_7_days') base = 'গত ১ সপ্তাহ (৭ দিন)';
  else if (period === 'last_30_days') base = 'গত ১ মাস (৩০ দিন)';
  else if (period === 'custom_days') base = `গত ${customDays} দিন`;

  if (resetEach) {
    return `${base} + প্রতি উইথড্রতে রিসেট`;
  }
  return base;
}

function normalizeMethodConfig(raw: any, fallbackMin = 50): MethodWithdrawConfig {
  const def = createDefaultMethodConfig(fallbackMin);
  if (!raw || typeof raw !== 'object') return def;

  const hasExplicitAvailable = Array.isArray(raw.available_amounts);
  const availableRaw = hasExplicitAvailable
    ? raw.available_amounts.map(Number).filter((n: number) => !isNaN(n) && n > 0)
    : def.available_amounts;

  const uniqueAvailable = Array.from(new Set<number>(availableRaw)).sort((a, b) => a - b);

  const disabledRaw = Array.isArray(raw.disabled_amounts)
    ? raw.disabled_amounts.map(Number).filter((n: number) => !isNaN(n) && n > 0)
    : [];

  const minAmt =
    raw.min_amount !== undefined && !isNaN(Number(raw.min_amount))
      ? Math.max(1, Number(raw.min_amount))
      : def.min_amount;

  const maxAmt =
    raw.max_amount !== undefined && !isNaN(Number(raw.max_amount))
      ? Math.max(minAmt, Number(raw.max_amount))
      : Math.max(minAmt, def.max_amount);

  const mergedFees: Record<string, number> = { ...def.custom_fees };
  if (raw.custom_fees && typeof raw.custom_fees === 'object') {
    Object.entries(raw.custom_fees).forEach(([k, v]) => {
      const numFee = Number(v);
      if (!isNaN(numFee) && numFee >= 0) {
        mergedFees[String(k)] = numFee;
      }
    });
  }

  return {
    enabled: raw.enabled !== false,
    min_amount: minAmt,
    max_amount: maxAmt,
    disabled_amounts: Array.from(new Set<number>(disabledRaw)).filter((x) => uniqueAvailable.includes(x)),
    available_amounts: hasExplicitAvailable ? uniqueAvailable : def.available_amounts,
    custom_fees: mergedFees,
    closed_notice: typeof raw.closed_notice === 'string' ? raw.closed_notice : '',
  };
}

export function normalizeWithdrawSettings(raw: any, fallbackMin = 50): WithdrawSettingsConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      bKash: createDefaultMethodConfig(fallbackMin),
      Nagad: createDefaultMethodConfig(fallbackMin),
      referral_requirement: { ...DEFAULT_REFERRAL_REQUIREMENT },
    };
  }
  return {
    bKash: normalizeMethodConfig(raw.bKash, fallbackMin),
    Nagad: normalizeMethodConfig(raw.Nagad, fallbackMin),
    referral_requirement: normalizeReferralRequirement(raw.referral_requirement),
  };
}

export function isAmountAllowedForMethod(amount: number, config: MethodWithdrawConfig): boolean {
  if (!config || !config.enabled) return false;
  if (isNaN(amount) || amount <= 0) return false;
  if (amount < config.min_amount || amount > config.max_amount) return false;
  if (config.disabled_amounts.includes(amount)) return false;
  if (!config.available_amounts.includes(amount)) return false;
  return true;
}

export function getAllowedAmountsForMethod(config: MethodWithdrawConfig): number[] {
  if (!config || !config.enabled) return [];
  return config.available_amounts.filter((amt) => isAmountAllowedForMethod(amt, config));
}

export function getFeeForAmount(amount: number, config?: MethodWithdrawConfig): number {
  if (config?.custom_fees && config.custom_fees[String(amount)] !== undefined) {
    return Number(config.custom_fees[String(amount)]) || 0;
  }
  return DEFAULT_FEE_MAP[amount] || 0;
}

export interface UserReferralCountResult {
  totalCount: number;
  activeCount: number;
  pendingCount: number;
  qualifyingCount: number;
  lastWithdrawAt: string | null;
  cutoffAt: string | null;
}

export async function fetchUserHistoricalReferralCount(
  userId: string,
  modeOrRequirement: ReferralCountMode | Partial<WithdrawReferralRequirement> = 'active'
): Promise<UserReferralCountResult> {
  if (!userId) {
    return {
      totalCount: 0,
      activeCount: 0,
      pendingCount: 0,
      qualifyingCount: 0,
      lastWithdrawAt: null,
      cutoffAt: null,
    };
  }

  const req: WithdrawReferralRequirement =
    typeof modeOrRequirement === 'string'
      ? { ...DEFAULT_REFERRAL_REQUIREMENT, count_mode: modeOrRequirement }
      : normalizeReferralRequirement(modeOrRequirement);

  const countMode: ReferralCountMode = req.count_mode;
  const periodMode: ReferralPeriodMode = req.period_mode;
  const customDays = Math.max(1, Math.floor(Number(req.custom_days || 7)));
  const resetOnWithdraw = Boolean(req.reset_on_withdraw) || periodMode === 'per_withdraw';

  try {
    // 1. Find latest non-rejected withdrawal timestamp if reset_on_withdraw is active
    let lastWithdrawAt: string | null = null;
    let lastWithdrawMs = 0;

    if (resetOnWithdraw) {
      try {
        const { data: wRows, error: wErr } = await supabase
          .from('withdrawals')
          .select('status, created_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(25);

        if (!wErr && Array.isArray(wRows)) {
          const latestValid = wRows.find((w: any) => {
            const st = String(w?.status || '').trim().toLowerCase();
            return !['rejected', 'cancelled', 'canceled', 'failed'].includes(st);
          });
          if (latestValid?.created_at) {
            lastWithdrawAt = String(latestValid.created_at);
            const parsedMs = new Date(lastWithdrawAt).getTime();
            if (!isNaN(parsedMs)) {
              lastWithdrawMs = parsedMs;
            }
          }
        }
      } catch {
        // ignore if withdrawals query fails
      }
    }

    // 2. Compute effective cutoff timestamp (most recent of time-window and last withdrawal)
    let cutoffMs = 0;
    const nowMs = Date.now();
    if (periodMode === 'last_7_days') {
      cutoffMs = nowMs - 7 * 24 * 60 * 60 * 1000;
    } else if (periodMode === 'last_30_days') {
      cutoffMs = nowMs - 30 * 24 * 60 * 60 * 1000;
    } else if (periodMode === 'custom_days') {
      cutoffMs = nowMs - customDays * 24 * 60 * 60 * 1000;
    }

    if (resetOnWithdraw && lastWithdrawMs > cutoffMs) {
      cutoffMs = lastWithdrawMs;
    }

    const cutoffAt = cutoffMs > 0 ? new Date(cutoffMs).toISOString() : null;

    // 3. Query referrals with timestamps
    const { data: refRows, error: refErr } = await supabase
      .from('referrals')
      .select('referred_user_id, status, created_at, updated_at')
      .eq('referrer_id', userId);

    const activeIds = new Set<string>();
    const pendingIds = new Set<string>();
    const expiredIds = new Set<string>();

    const isWithinCutoff = (tsRaw: unknown): boolean => {
      if (cutoffMs <= 0) return true;
      if (!tsRaw) return false;
      const t = new Date(String(tsRaw)).getTime();
      if (isNaN(t)) return false;
      return t > cutoffMs;
    };

    if (!refErr && Array.isArray(refRows)) {
      for (const row of refRows as any[]) {
        const refUid = row?.referred_user_id;
        if (!refUid) continue;
        const normalizedStatus = String(row.status || 'pending').trim().toLowerCase();

        if (
          normalizedStatus === 'completed' ||
          normalizedStatus === 'approved' ||
          normalizedStatus === 'active'
        ) {
          // For active referrals, credit by activation timestamp (updated_at fallback to created_at)
          const relevantTs = row.updated_at || row.created_at;
          if (isWithinCutoff(relevantTs)) {
            activeIds.add(refUid);
          } else {
            // Track as seen outside window so legacy profiles fallback doesn't double-add as pending
            expiredIds.add(refUid);
          }
        } else if (normalizedStatus === 'expired' || normalizedStatus === 'rejected') {
          expiredIds.add(refUid);
        } else {
          if (isWithinCutoff(row.created_at)) {
            pendingIds.add(refUid);
          } else {
            expiredIds.add(refUid);
          }
        }
      }
    }

    for (const id of activeIds) {
      pendingIds.delete(id);
    }

    // 4. Include legacy referrals stored only via profiles.referred_by (counted as Pending only)
    try {
      const { data: legacyProfiles } = await supabase
        .from('profiles')
        .select('id, created_at')
        .eq('referred_by', userId);

      if (Array.isArray(legacyProfiles)) {
        for (const prof of legacyProfiles as any[]) {
          if (
            prof?.id &&
            prof.id !== userId &&
            !activeIds.has(prof.id) &&
            !pendingIds.has(prof.id) &&
            !expiredIds.has(prof.id) &&
            isWithinCutoff(prof.created_at)
          ) {
            pendingIds.add(prof.id);
          }
        }
      }
    } catch {
      // Ignore fallback error if RLS restricts profiles
    }

    const activeCount = activeIds.size;
    const pendingCount = pendingIds.size;
    const qualifyingCount = countMode === 'all' ? activeCount + pendingCount : activeCount;

    return {
      totalCount: qualifyingCount,
      activeCount,
      pendingCount,
      qualifyingCount,
      lastWithdrawAt,
      cutoffAt,
    };
  } catch (err) {
    console.error('Error counting historical referrals:', err);
    return {
      totalCount: 0,
      activeCount: 0,
      pendingCount: 0,
      qualifyingCount: 0,
      lastWithdrawAt: null,
      cutoffAt: null,
    };
  }
}

export async function loadWithdrawSettings(): Promise<WithdrawSettingsConfig> {
  try {
    const { data: sData } = await supabase
      .from('system_settings')
      .select('*')
      .eq('id', 1)
      .single();

    const fallbackMin = sData?.min_withdraw ? Number(sData.min_withdraw) : 50;
    const directRequiredReferrals = Number(
      sData?.required_referrals ?? sData?.min_referrals ?? 0
    );

    let baseConfig: WithdrawSettingsConfig | null = null;
    if (sData?.withdraw_settings && typeof sData.withdraw_settings === 'object') {
      baseConfig = normalizeWithdrawSettings(sData.withdraw_settings, fallbackMin);
    }

    // Also check page_rules table for withdraw_settings JSON
    const { data: ruleRow } = await supabase
      .from('page_rules')
      .select('rules_text')
      .eq('page_type', 'withdraw_settings')
      .single();

    let resolvedConfig: WithdrawSettingsConfig | null = baseConfig;

    if (ruleRow?.rules_text) {
      try {
        const parsed = JSON.parse(ruleRow.rules_text);
        const ruleConfig = normalizeWithdrawSettings(parsed, fallbackMin);
        if (!resolvedConfig) {
          resolvedConfig = ruleConfig;
        } else if (!sData?.withdraw_settings?.referral_requirement && parsed?.referral_requirement) {
          resolvedConfig = {
            ...resolvedConfig,
            referral_requirement: ruleConfig.referral_requirement,
          };
        }
      } catch {
        // ignore JSON parse error
      }
    }

    const finalConfig = resolvedConfig || normalizeWithdrawSettings(null, fallbackMin);

    // Fallback to top-level system_settings column if configured directly in DB
    if (!finalConfig.referral_requirement.enabled && directRequiredReferrals > 0) {
      finalConfig.referral_requirement = {
        ...DEFAULT_REFERRAL_REQUIREMENT,
        enabled: true,
        required_count: Math.floor(directRequiredReferrals),
        count_mode: 'active',
      };
    }

    return finalConfig;
  } catch (err) {
    console.error('Error loading withdraw settings:', err);
    return normalizeWithdrawSettings(null, 50);
  }
}

export async function saveWithdrawSettings(
  config: WithdrawSettingsConfig
): Promise<{ success: boolean; usedFallback: boolean; error?: string }> {
  const normalized = normalizeWithdrawSettings(config);

  // Sync global min_withdraw with lowest active min_amount
  const activeMins = (['bKash', 'Nagad'] as WithdrawMethodName[])
    .filter((m) => normalized[m].enabled)
    .map((m) => normalized[m].min_amount);
  const globalMinWithdraw =
    activeMins.length > 0
      ? Math.min(...activeMins)
      : Math.min(normalized.bKash.min_amount, normalized.Nagad.min_amount);

  try {
    // Try saving to system_settings.withdraw_settings first
    const { error: sysErr } = await supabase
      .from('system_settings')
      .update({
        withdraw_settings: normalized,
        min_withdraw: globalMinWithdraw,
      })
      .eq('id', 1);

    if (!sysErr) {
      // Also keep page_rules synced in case any fallback reads it
      await supabase
        .from('page_rules')
        .upsert(
          {
            page_type: 'withdraw_settings',
            rules_text: JSON.stringify(normalized),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'page_type' }
        );
      return { success: true, usedFallback: false };
    }

    // If withdraw_settings column doesn't exist yet, fall back to page_rules table + min_withdraw
    if (
      sysErr.message.includes('withdraw_settings') ||
      sysErr.message.includes('schema cache') ||
      sysErr.code === 'PGRST204' ||
      sysErr.code === '42703'
    ) {
      await supabase
        .from('system_settings')
        .update({ min_withdraw: globalMinWithdraw })
        .eq('id', 1);

      const { error: ruleErr } = await supabase
        .from('page_rules')
        .upsert(
          {
            page_type: 'withdraw_settings',
            rules_text: JSON.stringify(normalized),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'page_type' }
        );

      if (ruleErr) {
        return { success: false, usedFallback: true, error: ruleErr.message };
      }
      return { success: true, usedFallback: true };
    }

    return { success: false, usedFallback: false, error: sysErr.message };
  } catch (e: any) {
    return { success: false, usedFallback: false, error: e?.message || 'Unknown error' };
  }
}
