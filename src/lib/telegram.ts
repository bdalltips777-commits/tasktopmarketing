import { supabase } from './supabase';

export const escapeTelegramHtml = (value: unknown): string => {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
};

export const formatBdTime = (date: Date = new Date()): string => {
  try {
    return date.toLocaleString('en-US', {
      timeZone: 'Asia/Dhaka',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  } catch {
    return date.toLocaleString('en-US');
  }
};

export const sendTelegramMessage = async (text: string, eventKey?: string) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }

  const trimmedText = String(text || '').trim();
  if (!trimmedText) {
    return;
  }

  // 1. Try server-side dispatch via Supabase Edge Function `telegram-notify`
  // with a short timeout so slow/un-deployed functions never block delivery.
  // Stop here ONLY if:
  //   - admin explicitly turned this message OFF (`data.disabled === true`), OR
  //   - the server confirmed it actually sent the message (`data.ok === true && !data.skipped`).
  try {
    const invokePromise = supabase.functions.invoke('telegram-notify', {
      body: {
        action: 'dispatch',
        event_key: eventKey || 'general',
        text: trimmedText,
      },
    });

    const timeoutPromise = new Promise<{ data: null; error: Error }>((resolve) => {
      setTimeout(() => resolve({ data: null, error: new Error('telegram-notify timeout') }), 3500);
    });

    const { data, error } = await Promise.race([invokePromise, timeoutPromise]);

    if (!error && data && typeof data === 'object') {
      const payload = data as { ok?: boolean; disabled?: boolean; skipped?: string };
      if (payload.disabled === true) {
        return;
      }
      if (payload.ok === true && !payload.skipped) {
        return;
      }
      if (payload.skipped) {
        console.warn('telegram-notify skipped, falling back to VITE env:', payload.skipped);
      }
    } else if (error) {
      console.warn('telegram-notify dispatch error, falling back to VITE env:', error.message);
    }
  } catch {
    // Fall through to direct VITE env sending below
  }

  // 2. Fallback: direct send using VITE_TELEGRAM_BOT_TOKEN & VITE_TELEGRAM_CHAT_ID
  const env = (import.meta as any).env || {};
  const botToken = String(env.VITE_TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(env.VITE_TELEGRAM_CHAT_ID || '').trim();

  if (!botToken || !chatId) {
    return;
  }

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;

  const params = new URLSearchParams({
    chat_id: chatId,
    text: trimmedText,
    parse_mode: 'HTML',
  });

  try {
    const res = await fetch(url, {
      method: 'POST',
      body: params,
      keepalive: true,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.warn('Telegram notification warning:', res.status, errText);
    }
  } catch {
    try {
      await fetch(url, {
        method: 'POST',
        mode: 'no-cors',
        body: params,
        keepalive: true,
      });
    } catch {
      // Best-effort notification
    }
  }
};
