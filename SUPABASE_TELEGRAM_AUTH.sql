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
