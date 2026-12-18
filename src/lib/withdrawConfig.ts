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

export interface WithdrawReferralRequirement {
  enabled: boolean;
  required_count: number;
  count_mode: ReferralCountMode;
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

function normalizeReferralRequirement(raw: any): WithdrawReferralRequirement {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_REFERRAL_REQUIREMENT };
  }
  const parsedCount = Math.max(0, Math.floor(Number(raw.required_count ?? 1) || 0));
  const mode: ReferralCountMode = raw.count_mode === 'all' ? 'all' : 'active';
  return {
    enabled: Boolean(raw.enabled),
    required_count: parsedCount,
    count_mode: mode,
  };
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

export async function fetchUserHistoricalReferralCount(
  userId: string,
  _mode: ReferralCountMode = 'active'
): Promise<{ totalCount: number; activeCount: number; pendingCount: number }> {
  if (!userId) {
    return { totalCount: 0, activeCount: 0, pendingCount: 0 };
  }

  try {
    // Query ALL historical referrals (no leaderboard reset cutoff date)
    const { data: refRows, error: refErr } = await supabase
      .from('referrals')
      .select('referred_user_id, status')
      .eq('referrer_id', userId);

    const activeIds = new Set<string>();
    const pendingIds = new Set<string>();
    const expiredIds = new Set<string>();

    if (!refErr && Array.isArray(refRows)) {
      for (const row of refRows) {
        const refUid = row?.referred_user_id;
        if (!refUid) continue;
        const normalizedStatus = String(row.status || 'pending').trim().toLowerCase();

        if (
          normalizedStatus === 'completed' ||
          normalizedStatus === 'approved' ||
          normalizedStatus === 'active'
        ) {
          activeIds.add(refUid);
        } else if (normalizedStatus === 'expired' || normalizedStatus === 'rejected') {
          expiredIds.add(refUid);
        } else {
          // Pending referrals MUST NEVER count as active/completed
          pendingIds.add(refUid);
        }
      }
    }

    // Remove any ID that already transitioned cleanly
    for (const id of activeIds) {
      pendingIds.delete(id);
    }

    // Also include legacy referrals stored only via profiles.referred_by (counted as Pending only)
    try {
      const { data: legacyProfiles } = await supabase
        .from('profiles')
        .select('id')
        .eq('referred_by', userId);

      if (Array.isArray(legacyProfiles)) {
        for (const prof of legacyProfiles) {
          if (
            prof?.id &&
            prof.id !== userId &&
            !activeIds.has(prof.id) &&
            !pendingIds.has(prof.id) &&
            !expiredIds.has(prof.id)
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
    // Pending referrals never count toward completed/active referrals
    const totalCount = activeCount;

    return { totalCount, activeCount, pendingCount };
  } catch (err) {
    console.error('Error counting historical referrals:', err);
    return { totalCount: 0, activeCount: 0, pendingCount: 0 };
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
