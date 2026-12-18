const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-telegram-bot-api-secret-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MINI_APP_BASE_URL = 'https://tasktopmarketing.onrender.com';
const SAFE_REF_CODE_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

interface TelegramUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
}

interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: {
    id: number;
    type?: string;
  };
  text?: string;
}

interface TelegramUpdate {
  update_id?: number;
  message?: TelegramMessage;
  edited_message?: TelegramMessage;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

function timingSafeEqualString(a: string, b: string): boolean {
  const aBytes = new TextEncoder().encode(a);
  const bBytes = new TextEncoder().encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

function escapeTelegramHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseStartCommand(text: string): { isStart: boolean; refCode: string | null } {
  const trimmed = text.trim();
  // Matches `/start`, `/start@bot_username`, `/start CODE`, `/start@bot_username CODE`
  const match = trimmed.match(/^\/start(?:@[a-zA-Z0-9_]+)?(?:\s+([^\s]+))?/i);
  if (!match) {
    return { isStart: false, refCode: null };
  }

  const candidate = (match[1] || '').trim();
  const refCode = candidate && SAFE_REF_CODE_REGEX.test(candidate) ? candidate : null;
  return { isStart: true, refCode };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
    if (!botToken) {
      return jsonResponse({ error: 'Server missing TELEGRAM_BOT_TOKEN secret.' }, 500);
    }

    // Optional webhook secret header verification if TELEGRAM_WEBHOOK_SECRET is configured
    const expectedSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET');
    if (expectedSecret) {
      const providedSecret = req.headers.get('x-telegram-bot-api-secret-token') || '';
      if (!providedSecret || !timingSafeEqualString(providedSecret, expectedSecret)) {
        return jsonResponse({ error: 'Unauthorized webhook request.' }, 401);
      }
    }

    const update = (await req.json().catch(() => null)) as TelegramUpdate | null;
    const message = update?.message || update?.edited_message;

    if (!message || !message.chat?.id || typeof message.text !== 'string') {
      return jsonResponse({ ok: true, ignored: true }, 200);
    }

    const { isStart, refCode } = parseStartCommand(message.text);
    if (!isStart) {
      return jsonResponse({ ok: true, ignored: true }, 200);
    }

    const rawFirstName = message.from?.first_name?.trim() || 'বন্ধু';
    const safeFirstName = escapeTelegramHtml(rawFirstName);

    const miniAppUrl = refCode
      ? `${MINI_APP_BASE_URL}/?ref=${encodeURIComponent(refCode)}`
      : MINI_APP_BASE_URL;

    const welcomeText =
      `👋 স্বাগতম <b>${safeFirstName}</b>!\n\n` +
      `<b>Task Top Marketing</b>-এ আপনাকে স্বাগতম। এখানে আপনি সহজ মাইক্রো-জব, ডেইলি জব এবং Gmail/Facebook/Instagram অ্যাকাউন্ট সাবমিট করে প্রতিদিন আয় করতে পারবেন।\n\n` +
      `💰 <b>আয়ের উপায়সমূহ:</b>\n` +
      `• ডেইলি জব ও মাইক্রো জব\n` +
      `• Gmail, Facebook ও Instagram কাজ\n` +
      `• বন্ধুদের রেফার করে বাড়তি বোনাস\n` +
      `• বিকাশ / নগদে দ্রুত পেমেন্ট উইথড্র\n\n` +
      `শুরু করতে নিচের বাটনে ক্লিক করে মিনি অ্যাপ ওপেন করুন 👇`;

    const telegramApiUrl = `https://api.telegram.org/bot${botToken}/sendMessage`;
    const tgResponse = await fetch(telegramApiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chat_id: message.chat.id,
        text: welcomeText,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: '🚀 ওপেন মিনি অ্যাপ',
                web_app: {
                  url: miniAppUrl,
                },
              },
            ],
          ],
        },
      }),
    });

    if (!tgResponse.ok) {
      const tgErr = await tgResponse.text().catch(() => 'Unknown Telegram API error');
      console.error('Telegram sendMessage failed:', tgResponse.status, tgErr);
      // Return 200 so Telegram does not repeatedly retry blocked/stale chats
      return jsonResponse({ ok: false, telegram_status: tgResponse.status }, 200);
    }

    return jsonResponse({ ok: true, sent: true }, 200);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Webhook processing failed.';
    console.error('telegram-webhook error:', message);
    return jsonResponse({ ok: false, error: message }, 200);
  }
});
