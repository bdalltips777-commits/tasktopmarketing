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
  colorScheme?: 'light' | 'dark';
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppInstance;
    };
  }
}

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

export function getTelegramStartParam(): string | null {
  if (typeof window === 'undefined') return null;
  const startParam = window.Telegram?.WebApp?.initDataUnsafe?.start_param;
  if (startParam && startParam.trim()) {
    return startParam.trim();
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const urlRef =
      params.get('tgWebAppStartParam') ||
      params.get('start') ||
      params.get('ref');
    return urlRef?.trim() || null;
  } catch {
    return null;
  }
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
