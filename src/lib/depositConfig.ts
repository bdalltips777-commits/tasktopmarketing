import { supabase } from './supabase';

export type DepositMethodName = 'bKash' | 'Nagad';

export interface DepositMethodConfig {
  enabled: boolean;
  number: string;
  account_type: 'Personal' | 'Agent' | 'Merchant';
  min_amount: number;
  max_amount: number;
  instruction: string;
}

export interface DepositSettingsConfig {
  bKash: DepositMethodConfig;
  Nagad: DepositMethodConfig;
}

export const DEFAULT_DEPOSIT_SETTINGS: DepositSettingsConfig = {
  bKash: {
    enabled: true,
    number: '',
    account_type: 'Personal',
    min_amount: 10,
    max_amount: 25000,
    instruction:
      'উপরের বিকাশ নাম্বারে টাকা পাঠিয়ে আপনার সেন্টার নাম্বার, ট্রানজ্যাকশন আইডি (TrxID) এবং অ্যামাউন্ট বসিয়ে সাবমিট করুন। অ্যাডমিন অ্যাপ্রুভ করলেই টাকা আপনার অ্যাকাউন্টে যোগ হয়ে যাবে।',
  },
  Nagad: {
    enabled: true,
    number: '',
    account_type: 'Personal',
    min_amount: 10,
    max_amount: 25000,
    instruction:
      'উপরের নগদ নাম্বারে টাকা পাঠিয়ে আপনার সেন্টার নাম্বার, ট্রানজ্যাকশন আইডি (TrxID) এবং অ্যামাউন্ট বসিয়ে সাবমিট করুন। অ্যাডমিন অ্যাপ্রুভ করলেই টাকা আপনার অ্যাকাউন্টে যোগ হয়ে যাবে।',
  },
};

function normalizeDepositMethod(raw: any, fallback: DepositMethodConfig): DepositMethodConfig {
  if (!raw || typeof raw !== 'object') return fallback;

  const accountType =
    raw.account_type === 'Agent' || raw.account_type === 'Merchant'
      ? raw.account_type
      : 'Personal';
  const minAmount = Math.max(1, Number(raw.min_amount) || fallback.min_amount);
  const maxAmount = Math.max(minAmount, Number(raw.max_amount) || fallback.max_amount);

  return {
    enabled: raw.enabled !== false,
    number: typeof raw.number === 'string' ? raw.number.trim() : fallback.number,
    account_type: accountType,
    min_amount: minAmount,
    max_amount: maxAmount,
    instruction:
      typeof raw.instruction === 'string' && raw.instruction.trim()
        ? raw.instruction.trim()
        : fallback.instruction,
  };
}

export function normalizeDepositSettings(raw: any): DepositSettingsConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_DEPOSIT_SETTINGS;

  return {
    bKash: normalizeDepositMethod(raw.bKash, DEFAULT_DEPOSIT_SETTINGS.bKash),
    Nagad: normalizeDepositMethod(raw.Nagad, DEFAULT_DEPOSIT_SETTINGS.Nagad),
  };
}

export async function loadDepositSettings(): Promise<DepositSettingsConfig> {
  try {
    const { data, error } = await supabase
      .from('page_rules')
      .select('rules_text')
      .eq('page_type', 'deposit_settings')
      .single();

    if (!error && data?.rules_text) {
      const parsed = JSON.parse(data.rules_text);
      return normalizeDepositSettings(parsed);
    }
  } catch (e) {
    console.warn('Could not load deposit settings, using defaults:', e);
  }
  return DEFAULT_DEPOSIT_SETTINGS;
}

export async function saveDepositSettings(
  cfg: DepositSettingsConfig
): Promise<{ success: boolean; error?: string }> {
  const normalized = normalizeDepositSettings(cfg);
  try {
    const { error } = await supabase.from('page_rules').upsert(
      {
        page_type: 'deposit_settings',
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
