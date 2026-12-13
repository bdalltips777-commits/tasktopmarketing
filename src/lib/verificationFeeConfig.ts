import { supabase } from './supabase';

export type VerificationMethodName = 'bKash' | 'Nagad';

export interface VerificationMethodConfig {
  enabled: boolean;
  number: string;
  account_type: 'Personal' | 'Agent' | 'Merchant';
  instruction: string;
}

export interface VerificationFeeConfig {
  enabled: boolean;
  amount: number;
  bKash: VerificationMethodConfig;
  Nagad: VerificationMethodConfig;
}

export const DEFAULT_VERIFICATION_FEE_CONFIG: VerificationFeeConfig = {
  enabled: false,
  amount: 0,
  bKash: {
    enabled: true,
    number: '',
    account_type: 'Personal',
    instruction:
      'উপরের বিকাশ নাম্বারে নির্দিষ্ট ভেরিফিকেশন ফি সেন্ড মানি করে আপনার সেন্টার নাম্বার ও ট্রানজ্যাকশন আইডি (TrxID) সাবমিট করুন। অ্যাডমিন অ্যাপ্রুভ করলেই আপনার একাউন্ট স্থায়ীভাবে ভেরিফাই হয়ে যাবে।',
  },
  Nagad: {
    enabled: true,
    number: '',
    account_type: 'Personal',
    instruction:
      'উপরের নগদ নাম্বারে নির্দিষ্ট ভেরিফিকেশন ফি সেন্ড মানি করে আপনার সেন্টার নাম্বার ও ট্রানজ্যাকশন আইডি (TrxID) সাবমিট করুন। অ্যাডমিন অ্যাপ্রুভ করলেই আপনার একাউন্ট স্থায়ীভাবে ভেরিফাই হয়ে যাবে।',
  },
};

function normalizeMethod(
  raw: any,
  fallback: VerificationMethodConfig
): VerificationMethodConfig {
  if (!raw || typeof raw !== 'object') return fallback;

  const accountType =
    raw.account_type === 'Agent' || raw.account_type === 'Merchant'
      ? raw.account_type
      : 'Personal';

  return {
    enabled: raw.enabled !== false,
    number: typeof raw.number === 'string' ? raw.number.trim() : fallback.number,
    account_type: accountType,
    instruction:
      typeof raw.instruction === 'string' && raw.instruction.trim()
        ? raw.instruction.trim()
        : fallback.instruction,
  };
}

export function normalizeVerificationFeeConfig(raw: any): VerificationFeeConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_VERIFICATION_FEE_CONFIG;

  const parsedAmount = Math.max(0, Number(raw.amount) || 0);

  return {
    enabled: Boolean(raw.enabled),
    amount: parsedAmount,
    bKash: normalizeMethod(raw.bKash, DEFAULT_VERIFICATION_FEE_CONFIG.bKash),
    Nagad: normalizeMethod(raw.Nagad, DEFAULT_VERIFICATION_FEE_CONFIG.Nagad),
  };
}

export async function loadVerificationFeeConfig(): Promise<VerificationFeeConfig> {
  try {
    const { data, error } = await supabase
      .from('page_rules')
      .select('rules_text')
      .eq('page_type', 'verification_fee_settings')
      .single();

    if (!error && data?.rules_text) {
      const parsed = JSON.parse(data.rules_text);
      return normalizeVerificationFeeConfig(parsed);
    }
  } catch (e) {
    console.warn('Could not load verification fee settings, using defaults:', e);
  }
  return DEFAULT_VERIFICATION_FEE_CONFIG;
}

export async function saveVerificationFeeConfig(
  cfg: VerificationFeeConfig
): Promise<{ success: boolean; error?: string }> {
  const normalized = normalizeVerificationFeeConfig(cfg);
  try {
    const { error } = await supabase.from('page_rules').upsert(
      {
        page_type: 'verification_fee_settings',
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
