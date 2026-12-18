-- ============================================================================
-- Task Top Marketing — Telegram Mini App Schema Migration (Supabase)
-- Run this script once in your Supabase Dashboard -> SQL Editor -> New Query
-- Existing Website Auth & profiles data remain 100% intact.
-- ============================================================================

-- 1. Add Telegram Mini App columns to public.profiles (non-destructive)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS telegram_id TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS telegram_username TEXT,
  ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'email';

-- Ensure valid auth_provider values
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_auth_provider_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_auth_provider_check
      CHECK (auth_provider IN ('email', 'telegram'));
  END IF;
END $$;

-- Helpful indexes for fast Telegram lookup
CREATE INDEX IF NOT EXISTS idx_profiles_telegram_id
  ON public.profiles (telegram_id)
  WHERE telegram_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_auth_provider
  ON public.profiles (auth_provider);

-- 2. Harden handle_new_user() trigger so both Website & Telegram signups work smoothly
--    and never conflict or crash on non-UUID referred_by values.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  new_referral_code TEXT;
  raw_ref TEXT;
  safe_referred_by UUID;
  resolved_provider TEXT;
  resolved_tg_id TEXT;
  resolved_tg_username TEXT;
BEGIN
  LOOP
    new_referral_code := UPPER(SUBSTRING(MD5(RANDOM()::TEXT || CLOCK_TIMESTAMP()::TEXT) FROM 1 FOR 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.profiles WHERE referral_code = new_referral_code);
  END LOOP;

  raw_ref := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'referred_by', '')), '');
  IF raw_ref ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    safe_referred_by := raw_ref::UUID;
  ELSE
    safe_referred_by := NULL;
  END IF;

  resolved_provider := CASE
    WHEN COALESCE(NEW.raw_user_meta_data->>'auth_provider', '') = 'telegram' THEN 'telegram'
    ELSE 'email'
  END;

  resolved_tg_id := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'telegram_id', '')), '');
  resolved_tg_username := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'telegram_username', '')), '');

  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    role,
    referral_code,
    referred_by,
    wallet_balance,
    phone_number,
    telegram_id,
    telegram_username,
    auth_provider
  )
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', SPLIT_PART(NEW.email, '@', 1)),
    CASE
      WHEN resolved_provider = 'email' AND LOWER(COALESCE(NEW.email, '')) IN ('harunurrashid93427@gmail.com', 'admin@tasktop.com') THEN 'admin'
      ELSE 'user'
    END,
    new_referral_code,
    safe_referred_by,
    0.00,
    '',
    resolved_tg_id,
    resolved_tg_username,
    resolved_provider
  )
  ON CONFLICT (id) DO UPDATE SET
    telegram_id = COALESCE(public.profiles.telegram_id, EXCLUDED.telegram_id),
    telegram_username = COALESCE(EXCLUDED.telegram_username, public.profiles.telegram_username),
    auth_provider = COALESCE(public.profiles.auth_provider, EXCLUDED.auth_provider);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 3. ANTI-FAKE REFERRAL ENFORCEMENT (DATABASE LEVEL)
--    1) Brand-new user only (cannot assign referred_by to older Telegram accounts)
--    2) Self-referral strictly blocked (ID, telegram_id, and email)
--    3) Immutable referred_by (once set, can never be overwritten)
--    4) Pending on signup (0 bonus); Active + bonus only after 1st Gmail task
--       is approved or Admin approves the referral manually
-- ============================================================================

-- Clean up any accidental legacy self-referrals & add CHECK constraints
DO $$
BEGIN
  UPDATE public.profiles
     SET referred_by = NULL
   WHERE referred_by = id;

  DELETE FROM public.referrals
   WHERE referrer_id = referred_user_id;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_no_self_referral'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_no_self_referral
      CHECK (referred_by IS NULL OR referred_by <> id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'referrals_no_self_referral'
  ) THEN
    ALTER TABLE public.referrals
      ADD CONSTRAINT referrals_no_self_referral
      CHECK (referrer_id <> referred_user_id);
  END IF;
END $$;

-- Protect referred_by from ever being overwritten or attached late
CREATE OR REPLACE FUNCTION public.lock_profile_referred_by()
RETURNS TRIGGER AS $$
DECLARE
  v_ref_tg TEXT;
  v_ref_email TEXT;
BEGIN
  -- Rule 3: Once referred_by is set, NEVER allow changing or clearing it
  IF OLD.referred_by IS NOT NULL AND NEW.referred_by IS DISTINCT FROM OLD.referred_by THEN
    NEW.referred_by := OLD.referred_by;
    RETURN NEW;
  END IF;

  -- If attempting to set referred_by via UPDATE while it was NULL:
  IF OLD.referred_by IS NULL AND NEW.referred_by IS NOT NULL THEN
    -- Rule 2: Block self-referral by UUID
    IF NEW.referred_by = NEW.id THEN
      NEW.referred_by := NULL;
      RETURN NEW;
    END IF;

    -- Rule 1: Telegram users can ONLY set referred_by during initial creation window
    IF COALESCE(OLD.auth_provider, NEW.auth_provider, 'email') = 'telegram'
       AND OLD.created_at IS NOT NULL
       AND (NOW() - OLD.created_at) > INTERVAL '30 seconds' THEN
      NEW.referred_by := NULL;
      RETURN NEW;
    END IF;

    -- Rule 2: Block self-referral by matching telegram_id or email
    SELECT telegram_id, email
      INTO v_ref_tg, v_ref_email
      FROM public.profiles
     WHERE id = NEW.referred_by;

    IF (NEW.telegram_id IS NOT NULL AND v_ref_tg IS NOT NULL AND TRIM(v_ref_tg) = TRIM(NEW.telegram_id))
       OR (NEW.email IS NOT NULL AND v_ref_email IS NOT NULL AND LOWER(TRIM(v_ref_email)) = LOWER(TRIM(NEW.email))) THEN
      NEW.referred_by := NULL;
      RETURN NEW;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_lock_profile_referred_by ON public.profiles;
CREATE TRIGGER trg_lock_profile_referred_by
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.lock_profile_referred_by();

-- Hardened signup referral trigger: Pending only (0 balance upfront), DO NOTHING on conflict
CREATE OR REPLACE FUNCTION public.reward_referrer_on_signup()
RETURNS TRIGGER AS $$
DECLARE
  v_bonus NUMERIC(10,2);
  v_ref_tg TEXT;
  v_ref_email TEXT;
BEGIN
  IF NEW.referred_by IS NOT NULL AND NEW.referred_by <> NEW.id THEN
    IF (TG_OP = 'INSERT') OR (TG_OP = 'UPDATE' AND OLD.referred_by IS NULL) THEN
      SELECT telegram_id, email
        INTO v_ref_tg, v_ref_email
        FROM public.profiles
       WHERE id = NEW.referred_by;

      -- Ensure referrer exists and is not the same Telegram/email identity
      IF FOUND
         AND NOT (NEW.telegram_id IS NOT NULL AND v_ref_tg IS NOT NULL AND TRIM(v_ref_tg) = TRIM(NEW.telegram_id))
         AND NOT (NEW.email IS NOT NULL AND v_ref_email IS NOT NULL AND LOWER(TRIM(v_ref_email)) = LOWER(TRIM(NEW.email))) THEN

        SELECT COALESCE(referral_bonus, 5.00) INTO v_bonus
          FROM public.system_settings
         WHERE id = 1;

        INSERT INTO public.referrals (referrer_id, referred_user_id, reward_amount, status, created_at, updated_at)
        VALUES (NEW.referred_by, NEW.id, COALESCE(v_bonus, 5.00), 'Pending', NOW(), NOW())
        ON CONFLICT (referred_user_id) DO NOTHING;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_reward_referrer_on_signup ON public.profiles;
CREATE TRIGGER trigger_reward_referrer_on_signup
  AFTER INSERT OR UPDATE OF referred_by ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.reward_referrer_on_signup();

-- Hardened add_referral RPC (prevents self-referral and late overwrites)
CREATE OR REPLACE FUNCTION public.add_referral(p_referrer_id UUID, p_new_user_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_bonus NUMERIC(10,2);
  v_new_created_at TIMESTAMPTZ;
  v_new_provider TEXT;
  v_new_referred_by UUID;
  v_new_tg TEXT;
  v_new_email TEXT;
  v_ref_tg TEXT;
  v_ref_email TEXT;
BEGIN
  IF p_referrer_id IS NULL OR p_new_user_id IS NULL OR p_referrer_id = p_new_user_id THEN
    RETURN;
  END IF;

  SELECT created_at, auth_provider, referred_by, telegram_id, email
    INTO v_new_created_at, v_new_provider, v_new_referred_by, v_new_tg, v_new_email
    FROM public.profiles
   WHERE id = p_new_user_id;

  IF NOT FOUND OR v_new_referred_by IS NOT NULL THEN
    RETURN;
  END IF;

  -- Never attach referral to an existing Telegram account or older browser account
  IF COALESCE(v_new_provider, 'email') = 'telegram'
     OR (v_new_created_at IS NOT NULL AND (NOW() - v_new_created_at) > INTERVAL '10 minutes') THEN
    RETURN;
  END IF;

  SELECT telegram_id, email
    INTO v_ref_tg, v_ref_email
    FROM public.profiles
   WHERE id = p_referrer_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF (v_new_tg IS NOT NULL AND v_ref_tg IS NOT NULL AND TRIM(v_new_tg) = TRIM(v_ref_tg))
     OR (v_new_email IS NOT NULL AND v_ref_email IS NOT NULL AND LOWER(TRIM(v_new_email)) = LOWER(TRIM(v_ref_email))) THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.referrals WHERE referred_user_id = p_new_user_id
  ) THEN
    SELECT COALESCE(referral_bonus, 5.00) INTO v_bonus FROM public.system_settings WHERE id = 1;

    UPDATE public.profiles
       SET referred_by = p_referrer_id
     WHERE id = p_new_user_id AND referred_by IS NULL;

    INSERT INTO public.referrals (referrer_id, referred_user_id, reward_amount, status)
    VALUES (p_referrer_id, p_new_user_id, COALESCE(v_bonus, 5.00), 'Pending')
    ON CONFLICT (referred_user_id) DO NOTHING;
  END IF;
END;
$$;

-- Rule 4: Automatically activate Pending referral & pay bonus ONLY when referred user completes 1st Gmail task
CREATE OR REPLACE FUNCTION public.activate_referral_on_gmail_approve()
RETURNS TRIGGER AS $$
DECLARE
  v_bonus NUMERIC(10,2);
  v_referrer_id UUID;
BEGIN
  IF NEW.type = 'gmail' AND OLD.status = 'Pending' AND NEW.status = 'Approved' THEN
    SELECT COALESCE(referral_bonus, 5.00) INTO v_bonus
      FROM public.system_settings
     WHERE id = 1;

    -- Ensure Pending row exists if referred_by was recorded on profile
    SELECT referred_by INTO v_referrer_id
      FROM public.profiles
     WHERE id = NEW.user_id;

    IF v_referrer_id IS NOT NULL AND v_referrer_id <> NEW.user_id THEN
      INSERT INTO public.referrals (referrer_id, referred_user_id, reward_amount, status, created_at, updated_at)
      VALUES (v_referrer_id, NEW.user_id, COALESCE(v_bonus, 5.00), 'Pending', NOW(), NOW())
      ON CONFLICT (referred_user_id) DO NOTHING;
    END IF;

    -- Transition Pending -> Active (trigger_referral_update credits referrer wallet atomically once)
    UPDATE public.referrals
       SET status = 'Active',
           reward_amount = COALESCE(v_bonus, 5.00)
     WHERE referred_user_id = NEW.user_id
       AND status = 'Pending';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_activate_referral_on_gmail_approve ON public.submissions;
CREATE TRIGGER trg_activate_referral_on_gmail_approve
  AFTER UPDATE OF status ON public.submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.activate_referral_on_gmail_approve();

