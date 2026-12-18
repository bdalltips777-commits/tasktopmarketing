import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webhook-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SUBMISSION_TABLES = new Set([
  'submissions',
  'daily_job_submissions',
  'micro_job_submissions',
]);

const HANDLED_TABLES = new Set([
  'submissions',
  'daily_job_submissions',
  'micro_job_submissions',
  'gift_code_claims',
  'daily_target_claims',
  'lucky_spin_logs',
  'referrals',
  'withdrawals',
]);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface WebhookRecord {
  id?: string;
  user_id?: string;
  referrer_id?: string;
  referred_user_id?: string;
  code_id?: string;
  job_id?: string;
  type?: string;
  status?: string;
  amount?: number | string | null;
  reward?: number | string | null;
  reward_amount?: number | string | null;
  price_at_submission?: number | string | null;
  prize?: number | string | null;
  [key: string]: unknown;
}

interface SupabaseWebhookPayload {
  type?: 'INSERT' | 'UPDATE' | 'DELETE' | string;
  table?: string;
  schema?: string;
  record?: WebhookRecord | null;
  old_record?: WebhookRecord | null;
}

function json200(body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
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

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extractNumericAmount(...candidates: unknown[]): number | null {
  for (const val of candidates) {
    if (val === null || val === undefined || val === '') continue;
    const num = Number(val);
    if (Number.isFinite(num)) {
      return num;
    }
  }
  return null;
}

function formatTaka(num: number): string {
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

function getSubmissionTypeLabel(table: string, record: WebhookRecord): string {
  if (table === 'daily_job_submissions') return 'Daily Job';
  if (table === 'micro_job_submissions') return 'Micro Job';
  const rawType = String(record.type || '').trim().toLowerCase();
  if (rawType === 'gmail') return 'Gmail';
  if (rawType === 'facebook') return 'Facebook';
  if (rawType === 'instagram') return 'Instagram';
  if (rawType === 'giftcode') return 'Gift Code';
  return 'টাস্ক';
}

async function sendTelegramHtmlMessage(
  botToken: string,
  chatId: string,
  htmlText: string
): Promise<{ sent: boolean; status?: number }> {
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: htmlText,
      parse_mode: 'HTML',
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => 'Unknown Telegram API error');
    console.error('Telegram sendMessage failed:', resp.status, errText);
    return { sent: false, status: resp.status };
  }

  return { sent: true, status: resp.status };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!botToken || !supabaseUrl || !supabaseServiceRoleKey) {
      console.error('Missing required server secrets for telegram-notify.');
      return json200({ ok: false, skipped: 'Missing server configuration' });
    }

    // Optional webhook shared secret check if SUPABASE_WEBHOOK_SECRET is set
    const expectedSecret = Deno.env.get('SUPABASE_WEBHOOK_SECRET');
    if (expectedSecret) {
      const providedSecret =
        req.headers.get('x-webhook-secret') ||
        req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ||
        '';
      if (!providedSecret || !timingSafeEqualString(providedSecret, expectedSecret)) {
        return new Response(JSON.stringify({ error: 'Unauthorized webhook request.' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    const payload = (await req.json().catch(() => null)) as SupabaseWebhookPayload | null;
    if (!payload) {
      return json200({ ok: true, skipped: 'Invalid JSON payload' });
    }

    const eventType = String(payload.type || '').trim().toUpperCase();
    const schema = String(payload.schema || 'public').trim().toLowerCase();
    const table = String(payload.table || '').trim();
    const record = payload.record ?? null;
    const oldRecord = payload.old_record ?? null;

    if (
      schema !== 'public' ||
      (eventType !== 'INSERT' && eventType !== 'UPDATE') ||
      !record ||
      !HANDLED_TABLES.has(table)
    ) {
      return json200({ ok: true, skipped: 'Unhandled event or table' });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const newStatus = String(record.status ?? '').trim().toLowerCase();
    const oldStatus = String(oldRecord?.status ?? '').trim().toLowerCase();

    let targetProfileId = '';
    let messageHtml: string | null = null;

    // 1. Task Submissions (submissions, daily_job_submissions, micro_job_submissions)
    if (SUBMISSION_TABLES.has(table)) {
      targetProfileId = String(record.user_id || '').trim();
      const jobLabel = escapeHtml(getSubmissionTypeLabel(table, record));

      if (eventType === 'INSERT') {
        if (!newStatus || newStatus === 'pending') {
          messageHtml =
            `⏳ আপনার কাজটি সফলভাবে জমা হয়েছে! বর্তমানে এটি অ্যাডমিন রিভিউয়ের জন্য পেন্ডিং (Pending) অবস্থায় আছে।\n\n` +
            `📌 <b>কাজের ধরন:</b> ${jobLabel}`;
        }
      } else if (eventType === 'UPDATE' && newStatus !== oldStatus) {
        if (newStatus === 'approved') {
          let rewardNum = extractNumericAmount(
            record.reward_amount,
            record.reward,
            record.price_at_submission,
            record.amount
          );

          // Fallback lookup for daily_jobs / micro_jobs reward if not stored on submission row
          if (
            rewardNum === null &&
            (table === 'daily_job_submissions' || table === 'micro_job_submissions') &&
            typeof record.job_id === 'string' &&
            UUID_REGEX.test(record.job_id)
          ) {
            const parentTable = table === 'daily_job_submissions' ? 'daily_jobs' : 'micro_jobs';
            const { data: parentJob } = await supabaseAdmin
              .from(parentTable)
              .select('reward_amount')
              .eq('id', record.job_id)
              .maybeSingle();
            rewardNum = extractNumericAmount(parentJob?.reward_amount);
          }

          if (rewardNum !== null && rewardNum > 0) {
            messageHtml =
              `✅ অভিনন্দন! আপনার জমাকৃত কাজটি অ্যাপ্রুভ (Approved) হয়েছে এবং <b>৳${escapeHtml(formatTaka(rewardNum))}</b> রিওয়ার্ড আপনার ওয়ালেটে যোগ করা হয়েছে।\n\n` +
              `📌 <b>কাজের ধরন:</b> ${jobLabel}`;
          } else {
            messageHtml =
              `✅ অভিনন্দন! আপনার জমাকৃত কাজটি অ্যাপ্রুভ (Approved) হয়েছে এবং রিওয়ার্ড আপনার ওয়ালেটে যোগ করা হয়েছে।\n\n` +
              `📌 <b>কাজের ধরন:</b> ${jobLabel}`;
          }
        } else if (newStatus === 'rejected') {
          messageHtml =
            `❌ দুঃখিত! আপনার জমাকৃত কাজটি রিজেক্ট (Rejected) করা হয়েছে।\n\n` +
            `📌 <b>কাজের ধরন:</b> ${jobLabel}`;
        }
      }
    }

    // 2. Gift Code Claims (gift_code_claims)
    else if (table === 'gift_code_claims') {
      if (eventType === 'INSERT') {
        targetProfileId = String(record.user_id || '').trim();
        let bonusNum = extractNumericAmount(record.amount, record.reward, record.reward_amount);

        if (
          bonusNum === null &&
          typeof record.code_id === 'string' &&
          UUID_REGEX.test(record.code_id)
        ) {
          const { data: giftCode } = await supabaseAdmin
            .from('gift_codes')
            .select('reward_amount')
            .eq('id', record.code_id)
            .maybeSingle();
          bonusNum = extractNumericAmount(giftCode?.reward_amount);
        }

        if (bonusNum !== null && bonusNum > 0) {
          messageHtml = `🎁 অভিনন্দন! আপনি সফলভাবে গিফট কোড ক্লেইম করেছেন এবং <b>৳${escapeHtml(formatTaka(bonusNum))}</b> বোনাস আপনার ওয়ালেটে যোগ হয়েছে!`;
        } else {
          messageHtml = `🎁 অভিনন্দন! আপনি সফলভাবে গিফট কোড ক্লেইম করেছেন এবং বোনাস আপনার ওয়ালেটে যোগ হয়েছে!`;
        }
      }
    }

    // 3. Daily Target Claims (daily_target_claims)
    else if (table === 'daily_target_claims') {
      if (eventType === 'INSERT') {
        targetProfileId = String(record.user_id || '').trim();
        const bonusNum = extractNumericAmount(record.reward_amount, record.reward, record.amount);

        if (bonusNum !== null && bonusNum > 0) {
          messageHtml = `🎯 দারুণ! আপনার ডেইলি টার্গেট পূরণ হয়েছে এবং <b>৳${escapeHtml(formatTaka(bonusNum))}</b> টার্গেট বোনাস আপনার ওয়ালেটে যোগ হয়েছে!`;
        } else {
          messageHtml = `🎯 দারুণ! আপনার ডেইলি টার্গেট পূরণ হয়েছে এবং টার্গেট বোনাস আপনার ওয়ালেটে যোগ হয়েছে!`;
        }
      }
    }

    // 4. Lucky Spin Earnings (lucky_spin_logs)
    else if (table === 'lucky_spin_logs') {
      if (eventType === 'INSERT') {
        targetProfileId = String(record.user_id || '').trim();
        const rewardNum = extractNumericAmount(
          record.reward,
          record.amount,
          record.reward_amount,
          record.prize
        );

        if (rewardNum !== null) {
          if (rewardNum > 0) {
            messageHtml = `🎡 অভিনন্দন! লাকি স্পিন থেকে আপনি <b>৳${escapeHtml(formatTaka(rewardNum))}</b> বোনাস জিতেছেন এবং তা আপনার ওয়ালেটে যোগ হয়েছে!`;
          }
        } else if (typeof record.prize === 'string' && record.prize.trim()) {
          messageHtml = `🎡 অভিনন্দন! লাকি স্পিন থেকে আপনি <b>${escapeHtml(record.prize.trim())}</b> জিতেছেন এবং তা আপনার অ্যাকাউন্টে যোগ হয়েছে!`;
        } else {
          messageHtml = `🎡 অভিনন্দন! লাকি স্পিন থেকে আপনি বোনাস জিতেছেন এবং তা আপনার ওয়ালেটে যোগ হয়েছে!`;
        }
      }
    }

    // 5. Referrals (referrals) — notifies the Referrer (record.referrer_id)
    else if (table === 'referrals') {
      targetProfileId = String(record.referrer_id || '').trim();
      const referredUserId = String(record.referred_user_id || '').trim();

      const isInsertPending =
        eventType === 'INSERT' && (!newStatus || newStatus === 'pending');

      const completedStatuses = new Set(['completed', 'approved', 'active']);
      const isStatusCompleted =
        eventType === 'UPDATE' &&
        completedStatuses.has(newStatus) &&
        !completedStatuses.has(oldStatus);

      if (isInsertPending || isStatusCompleted) {
        let referredUserName = 'একজন নতুন বন্ধু';
        if (referredUserId && UUID_REGEX.test(referredUserId)) {
          const { data: referredProfile } = await supabaseAdmin
            .from('profiles')
            .select('full_name, telegram_username')
            .eq('id', referredUserId)
            .maybeSingle();

          const candidateName =
            referredProfile?.full_name?.trim() ||
            (referredProfile?.telegram_username
              ? `@${referredProfile.telegram_username.trim()}`
              : '');
          if (candidateName) {
            referredUserName = candidateName;
          }
        }

        const safeReferredName = escapeHtml(referredUserName);

        if (isInsertPending) {
          messageHtml = `👥 নতুন রেফার! আপনার রেফারেল লিংক থেকে <b>${safeReferredName}</b> জয়েন করেছেন (অবস্থা: Pending)। তিনি একটি সঠিক জিমেইল/কাজ সম্পন্ন করলেই আপনার রেফারেল বোনাস ওয়ালেটে যোগ হবে!`;
        } else if (isStatusCompleted) {
          const bonusNum =
            extractNumericAmount(record.reward_amount, record.reward, record.amount) ?? 5;
          messageHtml = `🎉 রেফার সফল! আপনার রেফারকৃত বন্ধু <b>${safeReferredName}</b> প্রথম কাজ সম্পন্ন করেছেন এবং আপনার ওয়ালেটে <b>৳${escapeHtml(formatTaka(bonusNum))}</b> রেফারেল বোনাস যোগ হয়েছে!`;
        }
      }
    }

    // 6. Withdrawals (withdrawals)
    else if (table === 'withdrawals') {
      targetProfileId = String(record.user_id || '').trim();
      const amountNum = extractNumericAmount(record.amount, record.reward_amount, record.reward) ?? 0;
      const amountDisplay = escapeHtml(formatTaka(amountNum));

      if (eventType === 'INSERT') {
        if (!newStatus || newStatus === 'pending') {
          messageHtml = `💸 আপনার <b>৳${amountDisplay}</b> উইথড্র রিকোয়েস্ট সফলভাবে জমা হয়েছে এবং বর্তমানে পেন্ডিং (Pending) অবস্থায় আছে।`;
        }
      } else if (eventType === 'UPDATE' && newStatus !== oldStatus) {
        const paidStatuses = new Set(['approved', 'paid', 'completed']);
        if (paidStatuses.has(newStatus) && !paidStatuses.has(oldStatus)) {
          messageHtml = `✅ অভিনন্দন! আপনার <b>৳${amountDisplay}</b> উইথড্র পেমেন্ট সফলভাবে সম্পন্ন (Paid) হয়েছে!`;
        } else if (newStatus === 'rejected') {
          messageHtml = `❌ দুঃখিত! আপনার <b>৳${amountDisplay}</b> উইথড্র রিকোয়েস্টটি বাতিল (Rejected) করা হয়েছে।`;
        }
      }
    }

    if (!messageHtml) {
      return json200({ ok: true, skipped: 'No notification required for this event' });
    }

    if (!targetProfileId || !UUID_REGEX.test(targetProfileId)) {
      return json200({ ok: true, skipped: 'Missing or invalid target user ID' });
    }

    const { data: targetProfile, error: profileErr } = await supabaseAdmin
      .from('profiles')
      .select('telegram_id')
      .eq('id', targetProfileId)
      .maybeSingle();

    if (profileErr) {
      console.error('Failed to look up target telegram_id:', profileErr.message);
      return json200({ ok: false, skipped: 'Database lookup failed' });
    }

    const telegramId = targetProfile?.telegram_id
      ? String(targetProfile.telegram_id).trim()
      : '';
    if (!telegramId) {
      return json200({ ok: true, skipped: 'Target user has no telegram_id' });
    }

    const result = await sendTelegramHtmlMessage(botToken, telegramId, messageHtml);
    return json200({ ok: result.sent, notified: result.sent, telegram_status: result.status });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Notification processing failed.';
    console.error('telegram-notify error:', errMsg);
    return json200({ ok: false, error: errMsg });
  }
});
