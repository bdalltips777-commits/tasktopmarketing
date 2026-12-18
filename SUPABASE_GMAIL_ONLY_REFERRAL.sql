-- ============================================================================
-- Task Top Marketing — Gmail-Only Referral Activation & Admin Controls (SQL)
-- Run this script once in your Supabase Dashboard -> SQL Editor -> New Query
--
-- Features:
-- 1. Only APPROVED Gmail submissions (`submissions.type = 'gmail'`) activate a
--    Pending referral and credit the referrer's wallet_balance.
-- 2. Facebook, Instagram, Micro Jobs, and Daily Jobs NEVER activate referrals.
-- 3. Admin can configure `referral_required_gmail_count` (how many approved
--    Gmail tasks are required to activate a referral, default = 1) in settings.
-- 4. Admin can adjust the Gmail submission approve reward amount before/during
--    approval (`approve_submission` updates `price_at_submission` & wallet).
-- ============================================================================

-- 1. Add Admin-configurable required Gmail approval count to system_settings
ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS referral_required_gmail_count INTEGER NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'system_settings_req_gmail_check'
  ) THEN
    ALTER TABLE public.system_settings
      ADD CONSTRAINT system_settings_req_gmail_check
      CHECK (referral_required_gmail_count >= 1);
  END IF;
END $$;

UPDATE public.system_settings
   SET referral_required_gmail_count = 1
 WHERE id = 1
   AND (referral_required_gmail_count IS NULL OR referral_required_gmail_count < 1);

-- 2. Normalize referrals.status CHECK constraint so both legacy & lowercase statuses work
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
      FROM pg_constraint
     WHERE conrelid = 'public.referrals'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE 'ALTER TABLE public.referrals DROP CONSTRAINT IF EXISTS ' || quote_ident(c.conname) || ';';
  END LOOP;

  ALTER TABLE public.referrals
    ADD CONSTRAINT referrals_status_check
    CHECK (
      LOWER(TRIM(status)) IN ('pending', 'active', 'completed', 'approved', 'expired', 'rejected')
    );
END $$;

-- 3. Ensure NO rogue referral triggers exist on daily_job_submissions or micro_job_submissions
DO $$
DECLARE
  trig RECORD;
BEGIN
  FOR trig IN
    SELECT trigger_name
      FROM information_schema.triggers
     WHERE trigger_schema = 'public'
       AND event_object_table IN ('daily_job_submissions', 'micro_job_submissions')
       AND trigger_name ~* '(referral|reward_referrer)'
  LOOP
    EXECUTE 'DROP TRIGGER IF EXISTS ' || quote_ident(trig.trigger_name) || ' ON public.' || quote_ident(
      CASE WHEN EXISTS (
        SELECT 1 FROM information_schema.triggers
         WHERE trigger_schema = 'public' AND event_object_table = 'daily_job_submissions' AND trigger_name = trig.trigger_name
      ) THEN 'daily_job_submissions' ELSE 'micro_job_submissions' END
    ) || ';';
  END LOOP;
END $$;

-- 4. Signup referral trigger: always create Pending referral (0 upfront bonus)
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

-- 5. Case-insensitive referral update trigger: credits referrer ONCE on Pending -> Active/Completed/Approved
CREATE OR REPLACE FUNCTION public.process_referral_update()
RETURNS TRIGGER AS $$
DECLARE
  v_old_status TEXT;
  v_new_status TEXT;
  v_payout NUMERIC(10,2);
BEGIN
  v_old_status := LOWER(TRIM(COALESCE(OLD.status, '')));
  v_new_status := LOWER(TRIM(COALESCE(NEW.status, '')));

  IF v_old_status IN ('expired', 'rejected') AND v_new_status NOT IN ('expired', 'rejected') THEN
    RAISE EXCEPTION 'An expired referral cannot be reactivated or set to pending.';
  END IF;

  IF v_old_status IN ('active', 'completed', 'approved') AND v_new_status NOT IN ('active', 'completed', 'approved') THEN
    RAISE EXCEPTION 'An active referral cannot be modified or set back to pending.';
  END IF;

  NEW.updated_at := NOW();

  IF v_old_status = 'pending' AND v_new_status IN ('active', 'completed', 'approved') THEN
    v_payout := COALESCE(NEW.reward_amount, 0);
    IF v_payout <= 0 THEN
      SELECT COALESCE(referral_bonus, 5.00) INTO v_payout FROM public.system_settings WHERE id = 1;
    END IF;

    NEW.reward_amount := COALESCE(v_payout, 5.00);

    UPDATE public.profiles
       SET wallet_balance = COALESCE(wallet_balance, 0) + COALESCE(NEW.reward_amount, 0)
     WHERE id = NEW.referrer_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_referral_update ON public.referrals;
CREATE TRIGGER trigger_referral_update
  BEFORE UPDATE ON public.referrals
  FOR EACH ROW
  EXECUTE FUNCTION public.process_referral_update();

-- 6. Gmail-ONLY Referral Activation Trigger on public.submissions
--    - Only runs when type = 'gmail' transitions to 'Approved'
--    - Checks Admin-set `referral_required_gmail_count` (default 1)
--    - Facebook, Instagram, Micro Jobs, and Daily Jobs NEVER trigger activation
CREATE OR REPLACE FUNCTION public.activate_referral_on_gmail_approve()
RETURNS TRIGGER AS $$
DECLARE
  v_bonus NUMERIC(10,2);
  v_required_gmail INTEGER;
  v_approved_gmail_count INTEGER;
  v_referrer_id UUID;
BEGIN
  -- Strictly Gmail submissions ONLY, and only when newly approved
  IF LOWER(TRIM(COALESCE(NEW.type, ''))) = 'gmail'
     AND LOWER(TRIM(COALESCE(NEW.status, ''))) = 'approved'
     AND LOWER(TRIM(COALESCE(OLD.status, ''))) <> 'approved' THEN

    SELECT COALESCE(referral_bonus, 5.00),
           GREATEST(1, COALESCE(referral_required_gmail_count, 1))
      INTO v_bonus, v_required_gmail
      FROM public.system_settings
     WHERE id = 1;

    v_bonus := COALESCE(v_bonus, 5.00);
    v_required_gmail := GREATEST(1, COALESCE(v_required_gmail, 1));

    -- Count total approved Gmail submissions by this user
    SELECT COUNT(*)
      INTO v_approved_gmail_count
      FROM public.submissions
     WHERE user_id = NEW.user_id
       AND LOWER(TRIM(COALESCE(type, ''))) = 'gmail'
       AND LOWER(TRIM(COALESCE(status, ''))) = 'approved';

    -- Ensure Pending referral row exists if referred_by was recorded on profile
    SELECT referred_by INTO v_referrer_id
      FROM public.profiles
     WHERE id = NEW.user_id;

    IF v_referrer_id IS NOT NULL AND v_referrer_id <> NEW.user_id THEN
      INSERT INTO public.referrals (referrer_id, referred_user_id, reward_amount, status, created_at, updated_at)
      VALUES (v_referrer_id, NEW.user_id, v_bonus, 'Pending', NOW(), NOW())
      ON CONFLICT (referred_user_id) DO NOTHING;
    END IF;

    -- Activate Pending referral ONLY when approved Gmail count reaches Admin threshold
    IF v_approved_gmail_count >= v_required_gmail THEN
      UPDATE public.referrals
         SET status = 'Active',
             reward_amount = v_bonus
       WHERE referred_user_id = NEW.user_id
         AND LOWER(TRIM(COALESCE(status, ''))) = 'pending';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_activate_referral_on_gmail_approve ON public.submissions;
CREATE TRIGGER trg_activate_referral_on_gmail_approve
  AFTER UPDATE OF status ON public.submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.activate_referral_on_gmail_approve();

-- 7. Upgrade approve_submission RPC so Admin can change/override the approve reward amount
CREATE OR REPLACE FUNCTION public.approve_submission(sub_id UUID, target_user_id UUID, amount NUMERIC)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  updated_rows INTEGER;
  safe_amount NUMERIC(10,2);
BEGIN
  safe_amount := GREATEST(0, COALESCE(amount, 0));

  UPDATE public.submissions
     SET status = 'Approved',
         price_at_submission = safe_amount
   WHERE id = sub_id
     AND LOWER(TRIM(COALESCE(status, ''))) = 'pending';

  GET DIAGNOSTICS updated_rows = ROW_COUNT;

  IF updated_rows > 0 THEN
    UPDATE public.profiles
       SET wallet_balance = COALESCE(wallet_balance, 0) + safe_amount
     WHERE id = target_user_id;
    RETURN TRUE;
  ELSE
    RETURN FALSE;
  END IF;
END;
$$;

-- 8. Keep my_referrals_view & referral_leaderboard views aligned with case-insensitive Active statuses
DROP VIEW IF EXISTS public.my_referrals_view CASCADE;
CREATE VIEW public.my_referrals_view AS
SELECT
  r.id AS referral_id,
  r.referrer_id,
  r.referred_user_id,
  r.status AS referral_status,
  r.created_at,
  p.full_name AS referred_name,
  p.email AS referred_email,
  r.reward_amount,
  p.telegram_username AS referred_telegram_username,
  p.auth_provider AS referred_auth_provider
FROM public.referrals r
LEFT JOIN public.profiles p ON r.referred_user_id = p.id;

DROP VIEW IF EXISTS public.referral_leaderboard CASCADE;
CREATE VIEW public.referral_leaderboard AS
WITH reset_cfg AS (
  SELECT COALESCE(
    (SELECT last_reset_at FROM public.leaderboard_settings WHERE id = 1),
    '2000-01-01T00:00:00Z'::TIMESTAMPTZ
  ) AS reset_at
)
SELECT
  p.id AS user_id,
  p.full_name,
  p.telegram_username,
  p.auth_provider,
  COUNT(r.id)::INTEGER AS active_referrals
FROM public.profiles p
JOIN public.referrals r
  ON r.referrer_id = p.id
CROSS JOIN reset_cfg rc
WHERE LOWER(TRIM(COALESCE(r.status, ''))) IN ('active', 'completed', 'approved')
  AND COALESCE(r.updated_at, r.created_at) >= rc.reset_at
GROUP BY p.id, p.full_name, p.telegram_username, p.auth_provider
HAVING COUNT(r.id) > 0;

GRANT SELECT ON public.my_referrals_view TO authenticated, anon;
GRANT SELECT ON public.referral_leaderboard TO authenticated, anon;

-- 9. Reload PostgREST schema cache so new columns & RPC updates take effect immediately
NOTIFY pgrst, 'reload config';
