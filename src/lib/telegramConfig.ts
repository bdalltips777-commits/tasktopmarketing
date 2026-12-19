import { supabase } from './supabase';

export type TelegramEventAudience = 'admin' | 'user';

export interface TelegramSettingsConfig {
  enabled: boolean;
  events: Record<string, boolean>;
}

export interface TelegramEventMeta {
  key: string;
  label: string;
  description: string;
  audience: TelegramEventAudience;
  group: string;
}

export const TELEGRAM_EVENT_CATALOG: TelegramEventMeta[] = [
  // ================= ADMIN ALERTS (to Admin Chat / Group via Env Bot) =================
  {
    key: 'auth_login',
    label: 'একাউন্ট লগইন',
    description: 'কোনো ইউজার লগইন করলে এডমিন বটে মেসেজ যাবে',
    audience: 'admin',
    group: 'লগইন ও রেজিস্ট্রেশন',
  },
  {
    key: 'auth_login_blocked',
    label: 'ব্লকড একাউন্ট লগইন চেষ্টা',
    description: 'সাসপেন্ডেড ইউজার লগইনের চেষ্টা করলে সতর্কবার্তা যাবে',
    audience: 'admin',
    group: 'লগইন ও রেজিস্ট্রেশন',
  },
  {
    key: 'auth_signup',
    label: 'নতুন একাউন্ট রেজিস্ট্রেশন',
    description: 'নতুন ইউজার সাইনআপ করলে এডমিন বটে তথ্য যাবে',
    audience: 'admin',
    group: 'লগইন ও রেজিস্ট্রেশন',
  },
  {
    key: 'work_account_sell',
    label: 'জিমেইল / ফেসবুক / ইনস্টাগ্রাম কাজ জমা',
    description: 'অ্যাকাউন্ট মার্কেটিং কাজ সাবমিট করলে মেসেজ যাবে',
    audience: 'admin',
    group: 'কাজ ও সাবমিশন',
  },
  {
    key: 'work_daily_job',
    label: 'ডেইলি জব সাবমিশন',
    description: 'ইউজার ডেইলি জব প্রুফ জমা দিলে মেসেজ যাবে',
    audience: 'admin',
    group: 'কাজ ও সাবমিশন',
  },
  {
    key: 'work_micro_job',
    label: 'মাইক্রো জব সাবমিশন',
    description: 'ইউজার মাইক্রো জব প্রুফ জমা দিলে মেসেজ যাবে',
    audience: 'admin',
    group: 'কাজ ও সাবমিশন',
  },
  {
    key: 'withdraw_request',
    label: 'নতুন উইথড্র রিকোয়েস্ট',
    description: 'ইউজার উইথড্র রিকোয়েস্ট দিলে মেসেজ যাবে',
    audience: 'admin',
    group: 'পেমেন্ট ও ফিন্যান্স',
  },
  {
    key: 'deposit_request',
    label: 'নতুন ডিপোজিট রিকোয়েস্ট',
    description: 'ইউজার ডিপোজিট সাবমিট করলে মেসেজ যাবে',
    audience: 'admin',
    group: 'পেমেন্ট ও ফিন্যান্স',
  },
  {
    key: 'deposit_approved',
    label: 'ডিপোজিট অ্যাপ্রুভ',
    description: 'এডমিন ডিপোজিট অ্যাপ্রুভ করলে লগ মেসেজ যাবে',
    audience: 'admin',
    group: 'পেমেন্ট ও ফিন্যান্স',
  },
  {
    key: 'deposit_rejected',
    label: 'ডিপোজিট রিজেক্ট',
    description: 'এডমিন ডিপোজিট রিজেক্ট করলে লগ মেসেজ যাবে',
    audience: 'admin',
    group: 'পেমেন্ট ও ফিন্যান্স',
  },
  {
    key: 'verification_fee_submit',
    label: 'ভেরিফিকেশন ফি সাবমিশন',
    description: 'ইউজার এড ফি / ভেরিফিকেশন পেমেন্ট জমা দিলে মেসেজ যাবে',
    audience: 'admin',
    group: 'ভেরিফিকেশন ও একাউন্ট',
  },
  {
    key: 'verification_fee_approved',
    label: 'ভেরিফিকেশন ফি অ্যাপ্রুভ',
    description: 'ভেরিফিকেশন অ্যাপ্রুভ করলে মেসেজ যাবে',
    audience: 'admin',
    group: 'ভেরিফিকেশন ও একাউন্ট',
  },
  {
    key: 'verification_fee_rejected',
    label: 'ভেরিফিকেশন ফি রিজেক্ট',
    description: 'ভেরিফিকেশন রিজেক্ট করলে মেসেজ যাবে',
    audience: 'admin',
    group: 'ভেরিফিকেশন ও একাউন্ট',
  },
  {
    key: 'account_suspended',
    label: 'একাউন্ট সাসপেন্ড (Auto/Manual)',
    description: 'কোনো একাউন্ট সাসপেন্ড হলে এডমিন সতর্কবার্তা যাবে',
    audience: 'admin',
    group: 'ভেরিফিকেশন ও একাউন্ট',
  },
  {
    key: 'account_recovered',
    label: 'একাউন্ট রিকভার / আনব্লক',
    description: 'একাউন্ট আনব্লক বা রিকভার করলে মেসেজ যাবে',
    audience: 'admin',
    group: 'ভেরিফিকেশন ও একাউন্ট',
  },
  {
    key: 'spin_paid',
    label: 'পেইড লাকি স্পিন খেলা',
    description: 'ইউজার কার্ড দিয়ে স্পিন খেললে লাভ/ক্ষতির হিসাব যাবে',
    audience: 'admin',
    group: 'লাকি স্পিন',
  },
  {
    key: 'spin_free',
    label: 'ফ্রি লাকি স্পিন খেলা',
    description: 'ইউজার ফ্রি ডেইলি স্পিন খেললে এডমিন বটে মেসেজ যাবে',
    audience: 'admin',
    group: 'লাকি স্পিন',
  },

  // ================= USER BOT ALERTS (to User's Telegram ID via Webhook) =================
  {
    key: 'user_submission_pending',
    label: 'কাজ জমা হয়েছে (Pending)',
    description: 'ইউজারের কাজ জমা হলে তার ব্যক্তিগত টেলিগ্রামে পেন্ডিং মেসেজ যাবে',
    audience: 'user',
    group: 'ইউজার টাস্ক আপডেট',
  },
  {
    key: 'user_submission_approved',
    label: 'কাজ অ্যাপ্রুভ (Approved)',
    description: 'কাজ অ্যাপ্রুভ হলে রিওয়ার্ডসহ ইউজারের টেলিগ্রামে মেসেজ যাবে',
    audience: 'user',
    group: 'ইউজার টাস্ক আপডেট',
  },
  {
    key: 'user_submission_rejected',
    label: 'কাজ রিজেক্ট (Rejected)',
    description: 'কাজ রিজেক্ট হলে ইউজারের টেলিগ্রামে মেসেজ যাবে',
    audience: 'user',
    group: 'ইউজার টাস্ক আপডেট',
  },
  {
    key: 'user_gift_code',
    label: 'গিফট কোড বোনাস',
    description: 'গিফট কোড ক্লেইম করলে ইউজারকে অভিনন্দন মেসেজ যাবে',
    audience: 'user',
    group: 'ইউজার বোনাস ও স্পিন',
  },
  {
    key: 'user_daily_target',
    label: 'ডেইলি টার্গেট বোনাস',
    description: 'ডেইলি টার্গেট পূরণ হলে ইউজারকে মেসেজ যাবে',
    audience: 'user',
    group: 'ইউজার বোনাস ও স্পিন',
  },
  {
    key: 'user_spin_paid',
    label: 'পেইড স্পিন ফলাফল',
    description: 'পেইড স্পিন খেলার পর ইউজারের টেলিগ্রামে ফলাফল যাবে',
    audience: 'user',
    group: 'ইউজার বোনাস ও স্পিন',
  },
  {
    key: 'user_spin_free',
    label: 'ফ্রি স্পিন ফলাফল',
    description: 'ফ্রি স্পিন খেলার পর ইউজারের টেলিগ্রামে ফলাফল (৳০ সহ) যাবে',
    audience: 'user',
    group: 'ইউজার বোনাস ও স্পিন',
  },
  {
    key: 'user_referral_pending',
    label: 'নতুন রেফার জয়েন (Pending)',
    description: 'রেফারকৃত বন্ধু জয়েন করলে রেফারারকে জানানো হবে',
    audience: 'user',
    group: 'ইউজার রেফার ও উইথড্র',
  },
  {
    key: 'user_referral_completed',
    label: 'রেফার সফল (Active + Bonus)',
    description: 'রেফার এক্টিভ ও বোনাস যোগ হলে রেফারারকে জানানো হবে',
    audience: 'user',
    group: 'ইউজার রেফার ও উইথড্র',
  },
  {
    key: 'user_withdraw_pending',
    label: 'উইথড্র রিকোয়েস্ট জমা (Pending)',
    description: 'উইথড্র রিকোয়েস্ট দিলে ইউজারকে জানানো হবে',
    audience: 'user',
    group: 'ইউজার রেফার ও উইথড্র',
  },
  {
    key: 'user_withdraw_paid',
    label: 'উইথড্র সম্পন্ন (Paid)',
    description: 'উইথড্র পেমেন্ট হলে ইউজারকে জানানো হবে',
    audience: 'user',
    group: 'ইউজার রেফার ও উইথড্র',
  },
  {
    key: 'user_withdraw_rejected',
    label: 'উইথড্র বাতিল (Rejected)',
    description: 'উইথড্র বাতিল হলে ইউজারকে জানানো হবে',
    audience: 'user',
    group: 'ইউজার রেফার ও উইথড্র',
  },
];

export function buildDefaultEventsMap(): Record<string, boolean> {
  const events: Record<string, boolean> = {};
  for (const item of TELEGRAM_EVENT_CATALOG) {
    events[item.key] = true;
  }
  return events;
}

export const DEFAULT_TELEGRAM_CONFIG: TelegramSettingsConfig = {
  enabled: true,
  events: buildDefaultEventsMap(),
};

export function normalizeTelegramConfig(raw: any): TelegramSettingsConfig {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_TELEGRAM_CONFIG;
  }

  const rawEvents = raw.events && typeof raw.events === 'object' ? raw.events : {};
  const events: Record<string, boolean> = {};

  for (const meta of TELEGRAM_EVENT_CATALOG) {
    const rawRule = rawEvents[meta.key];
    if (typeof rawRule === 'boolean') {
      events[meta.key] = rawRule;
    } else if (rawRule && typeof rawRule === 'object') {
      events[meta.key] = rawRule.enabled !== false;
    } else {
      events[meta.key] = true;
    }
  }

  return {
    enabled: raw.enabled !== false,
    events,
  };
}

export async function loadTelegramConfig(): Promise<{
  config: TelegramSettingsConfig;
  tableMissing: boolean;
  error?: string;
}> {
  try {
    const { data, error } = await supabase
      .from('telegram_settings')
      .select('config')
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      const msg = String(error.message || '').toLowerCase();
      const missing =
        error.code === '42P01' ||
        error.code === 'PGRST205' ||
        (msg.includes('telegram_settings') &&
          (msg.includes('does not exist') || msg.includes('schema cache')));
      return {
        config: DEFAULT_TELEGRAM_CONFIG,
        tableMissing: missing,
        error: error.message,
      };
    }

    if (data?.config) {
      return {
        config: normalizeTelegramConfig(data.config),
        tableMissing: false,
      };
    }

    return {
      config: DEFAULT_TELEGRAM_CONFIG,
      tableMissing: false,
    };
  } catch (e: any) {
    return {
      config: DEFAULT_TELEGRAM_CONFIG,
      tableMissing: false,
      error: e?.message || 'Failed to load Telegram settings',
    };
  }
}

export async function saveTelegramConfig(
  cfg: TelegramSettingsConfig
): Promise<{ success: boolean; error?: string; tableMissing?: boolean }> {
  const normalized = normalizeTelegramConfig(cfg);
  try {
    const { error } = await supabase.from('telegram_settings').upsert(
      {
        id: 1,
        config: normalized,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    if (error) {
      const msg = String(error.message || '').toLowerCase();
      const missing =
        error.code === '42P01' ||
        error.code === 'PGRST205' ||
        (msg.includes('telegram_settings') &&
          (msg.includes('does not exist') || msg.includes('schema cache')));
      return { success: false, error: error.message, tableMissing: missing };
    }
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e?.message || 'Unknown error' };
  }
}
