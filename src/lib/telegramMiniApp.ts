export interface TelegramWebAppUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

export interface TelegramWebAppInstance {
  initData?: string;
  initDataUnsafe?: {
    user?: TelegramWebAppUser;
    start_param?: string;
    auth_date?: number;
    hash?: string;
  };
  ready?: () => void;
  expand?: () => void;
  close?: () => void;
  openTelegramLink?: (url: string) => void;
  openLink?: (url: string, options?: { try_instant_view?: boolean }) => void;
  colorScheme?: 'light' | 'dark';
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppInstance;
    };
  }
}

export const TELEGRAM_BOT_USERNAME = 'tasktopmarketing_bot';
export const DEFAULT_WEB_REF_DOMAIN = 'tasktopmarketing.onrender.com';

/**
 * Returns true strictly when opened inside Telegram Mini App with signed `initData`.
 * Regular web browsers always return false.
 */
export function isTelegramMiniAppEnv(): boolean {
  if (typeof window === 'undefined') return false;
  const initData = window.Telegram?.WebApp?.initData;
  return typeof initData === 'string' && initData.trim().length > 0;
}

export function getTelegramInitData(): string {
  if (typeof window === 'undefined') return '';
  return window.Telegram?.WebApp?.initData?.trim() || '';
}

export function getTelegramWebAppUser(): TelegramWebAppUser | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp?.initDataUnsafe?.user ?? null;
}

/**
 * Extracts `start_param` from `initDataUnsafe.start_param`, falling back to parsing
 * `start_param` inside raw `initData`, and finally URL query parameters.
 */
export function getTelegramStartParam(): string | null {
  if (typeof window === 'undefined') return null;

  const unsafeStartParam = window.Telegram?.WebApp?.initDataUnsafe?.start_param;
  if (unsafeStartParam && unsafeStartParam.trim()) {
    return unsafeStartParam.trim();
  }

  const initData = getTelegramInitData();
  if (initData) {
    try {
      const initParams = new URLSearchParams(initData);
      const fromInitData = initParams.get('start_param');
      if (fromInitData && fromInitData.trim()) {
        return fromInitData.trim();
      }
    } catch {
      // Ignore malformed initData query string
    }
  }

  try {
    const params = new URLSearchParams(window.location.search);
    const urlRef =
      params.get('tgWebAppStartParam') ||
      params.get('startapp') ||
      params.get('start') ||
      params.get('ref');
    return urlRef?.trim() || null;
  } catch {
    return null;
  }
}

/**
 * Dynamically builds the user's referral link:
 * - Inside Telegram Mini App OR `auth_provider === 'telegram'`:
 *   `https://t.me/tasktopmarketing_bot?startapp=<referral_code>`
 * - Regular Website browser user:
 *   `https://tasktopmarketing.onrender.com/?ref=<referral_code>`
 */
export function getUserReferralLink(
  profile?: { referralCode?: string | null; authProvider?: string | null } | null,
  customDomain?: string | null
): string {
  const code = (profile?.referralCode || '').trim();
  const useTelegramLink = isTelegramMiniAppEnv() || profile?.authProvider === 'telegram';

  if (useTelegramLink) {
    return `https://t.me/${TELEGRAM_BOT_USERNAME}?startapp=${encodeURIComponent(code)}`;
  }

  const rawDomain = (customDomain || DEFAULT_WEB_REF_DOMAIN)
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const domain = rawDomain || DEFAULT_WEB_REF_DOMAIN;

  return `https://${domain}/?ref=${encodeURIComponent(code)}`;
}

export function prepareTelegramWebApp(): void {
  if (typeof window === 'undefined') return;
  try {
    const webApp = window.Telegram?.WebApp;
    webApp?.ready?.();
    webApp?.expand?.();
  } catch {
    // Non-fatal outside Telegram client
  }
}
