import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_AUTH_AGE_SECONDS = 86400; // 24 hours replay-attack window
const TELEGRAM_EMAIL_DOMAIN = 'telegram.tasktop.local';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface TelegramUserPayload {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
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

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function hmacSha256(keyBytes: Uint8Array, message: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    new TextEncoder().encode(message)
  );
  return new Uint8Array(signature);
}

/**
 * Verifies Telegram Mini App `initData` strictly using HMAC-SHA256
 * per https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
async function verifyTelegramInitData(
  initData: string,
  botToken: string
): Promise<{ user: TelegramUserPayload; startParam: string | null }> {
  const params = new URLSearchParams(initData);
  const hashHex = params.get('hash');

  if (!hashHex) {
    throw new Error('Missing Telegram signature hash.');
  }

  const providedHash = hexToBytes(hashHex);
  if (!providedHash) {
    throw new Error('Malformed Telegram signature hash.');
  }

  const authDateRaw = params.get('auth_date');
  const authDate = Number(authDateRaw);
  const nowSeconds = Math.floor(Date.now() / 1000);

  if (!Number.isFinite(authDate) || authDate <= 0) {
    throw new Error('Invalid Telegram auth_date.');
  }
  if (nowSeconds - authDate > MAX_AUTH_AGE_SECONDS || authDate - nowSeconds > 300) {
    throw new Error('Telegram session data has expired. Please reopen the Mini App.');
  }

  // Build data-check-string from all key=value pairs except hash, sorted alphabetically
  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key !== 'hash') {
      pairs.push(`${key}=${value}`);
    }
  }
  pairs.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const dataCheckString = pairs.join('\n');

  // secret_key = HMAC_SHA256(key="WebAppData", msg=botToken)
  const webAppDataKey = new TextEncoder().encode('WebAppData');
  const secretKey = await hmacSha256(webAppDataKey, botToken);

  // computed_hash = HMAC_SHA256(key=secret_key, msg=data_check_string)
  const computedHash = await hmacSha256(secretKey, dataCheckString);

  if (!timingSafeEqual(computedHash, providedHash)) {
    throw new Error('Invalid Telegram initData signature.');
  }

  const userJson = params.get('user');
  if (!userJson) {
    throw new Error('Missing Telegram user payload.');
  }

  let parsedUser: TelegramUserPayload;
  try {
    parsedUser = JSON.parse(userJson) as TelegramUserPayload;
  } catch {
    throw new Error('Invalid Telegram user JSON.');
  }

  if (!parsedUser || !Number.isInteger(parsedUser.id) || parsedUser.id <= 0) {
    throw new Error('Invalid Telegram user ID.');
  }

  const startParam = params.get('start_param')?.trim() || null;

  return {
    user: parsedUser,
    startParam,
  };
}

function generateReferralCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).toUpperCase().slice(-1))
    .join('')
    .slice(0, 6);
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
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!botToken) {
      return jsonResponse(
        { error: 'Server missing TELEGRAM_BOT_TOKEN secret.' },
        500
      );
    }

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
      return jsonResponse(
        { error: 'Server missing Supabase environment variables.' },
        500
      );
    }

    let body: { initData?: string; startParam?: string } = {};
    try {
      body = (await req.json()) as { initData?: string; startParam?: string };
    } catch {
      return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
    }

    const initData = typeof body.initData === 'string' ? body.initData.trim() : '';
    if (!initData) {
      return jsonResponse({ error: 'Missing Telegram initData.' }, 400);
    }

    // 1. Cryptographically verify initData via HMAC-SHA256
    const { user: tgUser, startParam: initStartParam } = await verifyTelegramInitData(
      initData,
      botToken
    );

    const telegramId = String(tgUser.id);
    const telegramUsername = tgUser.username
      ? tgUser.username.replace(/^@/, '').trim()
      : null;
    const fullName =
      [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim() ||
      telegramUsername ||
      `Telegram User ${telegramId}`;
    const telegramEmail = `${telegramId}@${TELEGRAM_EMAIL_DOMAIN}`;

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const supabaseAnon = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    // 2. Check if a Telegram-based account already exists in public.profiles
    //    NEVER auto-merge with any standard website email account.
    const { data: existingProfile, error: lookupError } = await supabaseAdmin
      .from('profiles')
      .select('id, email, full_name, telegram_id, telegram_username, auth_provider, is_blocked')
      .eq('telegram_id', telegramId)
      .maybeSingle();

    if (lookupError) {
      return jsonResponse(
        { error: `Database lookup failed: ${lookupError.message}` },
        500
      );
    }

    let targetAuthEmail = telegramEmail;

    if (existingProfile) {
      if (existingProfile.is_blocked) {
        return jsonResponse({ error: 'ACCOUNT_SUSPENDED' }, 403);
      }

      // Ensure we strictly authenticate the isolated Telegram account
      const { data: authUserResult, error: authUserErr } =
        await supabaseAdmin.auth.admin.getUserById(existingProfile.id);

      if (authUserErr || !authUserResult?.user?.email) {
        return jsonResponse(
          { error: 'Associated Telegram auth account could not be loaded.' },
          500
        );
      }

      targetAuthEmail = authUserResult.user.email;

      // Sync latest Telegram display name / username if changed
      if (
        existingProfile.telegram_username !== telegramUsername ||
        (!existingProfile.full_name && fullName)
      ) {
        await supabaseAdmin
          .from('profiles')
          .update({
            telegram_username: telegramUsername,
            full_name: existingProfile.full_name || fullName,
            auth_provider: 'telegram',
          })
          .eq('id', existingProfile.id);
      }
    } else {
      // 3. Brand new Telegram user: resolve optional referral param safely (code or UUID)
      const rawRefCandidate = (initStartParam || body.startParam || '').trim();
      let resolvedReferrerId: string | null = null;

      if (rawRefCandidate) {
        if (UUID_REGEX.test(rawRefCandidate)) {
          const { data: refById } = await supabaseAdmin
            .from('profiles')
            .select('id')
            .eq('id', rawRefCandidate)
            .maybeSingle();
          if (refById?.id) {
            resolvedReferrerId = refById.id;
          }
        } else {
          const { data: refByCode } = await supabaseAdmin
            .from('profiles')
            .select('id')
            .eq('referral_code', rawRefCandidate.toUpperCase())
            .maybeSingle();
          if (refByCode?.id) {
            resolvedReferrerId = refByCode.id;
          }
        }
      }

      // Create brand-new isolated Supabase Auth user (<telegram_id>@telegram.tasktop.local)
      let userId: string | null = null;
      const { data: createdAuth, error: createAuthError } =
        await supabaseAdmin.auth.admin.createUser({
          email: telegramEmail,
          email_confirm: true,
          user_metadata: {
            full_name: fullName,
            telegram_id: telegramId,
            telegram_username: telegramUsername,
            auth_provider: 'telegram',
            referred_by: resolvedReferrerId,
          },
        });

      if (createAuthError) {
        // Handle recovery if auth user existed from a partial signup with this exact dummy Telegram email
        const isAlreadyRegistered = createAuthError.message
          .toLowerCase()
          .includes('already');

        if (!isAlreadyRegistered) {
          return jsonResponse(
            { error: `Failed to create Telegram user: ${createAuthError.message}` },
            500
          );
        }

        const { data: existingByEmail } = await supabaseAdmin
          .from('profiles')
          .select('id')
          .eq('email', telegramEmail)
          .maybeSingle();

        if (existingByEmail?.id) {
          userId = existingByEmail.id;
        } else {
          // Recover orphan auth.users record strictly matching <telegram_id>@telegram.tasktop.local
          const { data: linkProbe } = await supabaseAdmin.auth.admin.generateLink({
            type: 'magiclink',
            email: telegramEmail,
          });
          userId = linkProbe?.user?.id ?? null;
        }
      } else {
        userId = createdAuth.user?.id ?? null;
      }

      if (!userId) {
        return jsonResponse(
          { error: 'Unable to resolve newly created Telegram user ID.' },
          500
        );
      }

      // Ensure public.profiles record has telegram_id, telegram_username, and auth_provider = 'telegram'
      const { data: triggerProfile } = await supabaseAdmin
        .from('profiles')
        .select('id, referral_code, referred_by')
        .eq('id', userId)
        .maybeSingle();

      if (triggerProfile) {
        const updatePayload: Record<string, unknown> = {
          telegram_id: telegramId,
          telegram_username: telegramUsername,
          auth_provider: 'telegram',
          full_name: fullName,
          email: telegramEmail,
        };
        if (!triggerProfile.referred_by && resolvedReferrerId && resolvedReferrerId !== userId) {
          updatePayload.referred_by = resolvedReferrerId;
        }

        const { error: updateErr } = await supabaseAdmin
          .from('profiles')
          .update(updatePayload)
          .eq('id', userId);

        if (updateErr) {
          return jsonResponse(
            { error: `Failed to update Telegram profile: ${updateErr.message}` },
            500
          );
        }
      } else {
        const { error: insertErr } = await supabaseAdmin.from('profiles').insert({
          id: userId,
          email: telegramEmail,
          full_name: fullName,
          role: 'user',
          wallet_balance: 0.0,
          referral_code: generateReferralCode(),
          referred_by: resolvedReferrerId !== userId ? resolvedReferrerId : null,
          phone_number: '',
          is_blocked: false,
          telegram_id: telegramId,
          telegram_username: telegramUsername,
          auth_provider: 'telegram',
        });

        if (insertErr) {
          return jsonResponse(
            { error: `Failed to insert Telegram profile: ${insertErr.message}` },
            500
          );
        }
      }

      targetAuthEmail = telegramEmail;
    }

    // 4. Generate a valid Supabase session via admin.generateLink + server-side verifyOtp
    const { data: linkData, error: linkError } =
      await supabaseAdmin.auth.admin.generateLink({
        type: 'magiclink',
        email: targetAuthEmail,
      });

    if (linkError || !linkData?.properties) {
      return jsonResponse(
        { error: `Failed to generate auth link: ${linkError?.message || 'Unknown error'}` },
        500
      );
    }

    const tokenHash = linkData.properties.hashed_token;
    const emailOtp = linkData.properties.email_otp;

    let verifiedSession = null;
    let verifiedUser = null;

    if (tokenHash) {
      const { data: otpData, error: otpErr } = await supabaseAnon.auth.verifyOtp({
        token_hash: tokenHash,
        type: 'magiclink',
      });
      if (!otpErr && otpData.session) {
        verifiedSession = otpData.session;
        verifiedUser = otpData.user;
      }
    }

    if (!verifiedSession && emailOtp) {
      const { data: otpFallback, error: fallbackErr } =
        await supabaseAnon.auth.verifyOtp({
          email: targetAuthEmail,
          token: emailOtp,
          type: 'email',
        });
      if (fallbackErr || !otpFallback.session) {
        return jsonResponse(
          {
            error: `Failed to verify OTP session: ${fallbackErr?.message || 'No session returned'}`,
          },
          500
        );
      }
      verifiedSession = otpFallback.session;
      verifiedUser = otpFallback.user;
    }

    if (!verifiedSession) {
      return jsonResponse(
        { error: 'Unable to mint Supabase session for Telegram user.' },
        500
      );
    }

    return jsonResponse(
      {
        session: {
          access_token: verifiedSession.access_token,
          refresh_token: verifiedSession.refresh_token,
          expires_in: verifiedSession.expires_in,
          expires_at: verifiedSession.expires_at,
          token_type: verifiedSession.token_type,
        },
        user: verifiedUser,
      },
      200
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Telegram authentication failed.';
    const status = message.toLowerCase().includes('signature') ||
      message.toLowerCase().includes('expired') ||
      message.toLowerCase().includes('missing telegram')
      ? 401
      : 500;
    return jsonResponse({ error: message }, status);
  }
});
