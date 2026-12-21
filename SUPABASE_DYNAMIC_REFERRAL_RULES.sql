-- ============================================================================
-- Task Top Marketing — Dynamic Admin-Controlled Referral Rules (SQL)
-- Run this script in Supabase Dashboard -> SQL Editor -> New Query
--
-- Features controlled dynamically from Admin Panel -> Referrals Tab:
-- 1. Activation condition ON/OFF (if OFF -> Auto-Active immediately on signup!)
-- 2. Required approved task count (e.g., 1, 2, 3...)
-- 3. Selectable qualifying tasks for activation:
--    gmail, facebook, instagram, micro_job, daily_job
-- 4. Expiration condition ON/OFF (if OFF -> NEVER auto-expire on rejection!)
-- 5. Max rejected task count to auto-expire a Pending referral
-- 6. Selectable qualifying tasks for expiration:
--    gmail, facebook, instagram, micro_job, daily_job
-- ============================================================================

-- 1. Ensure page_rules row exists for referral_settings (preserves existing JSON)
INSERT INTO public.page_rules (page_type, rules_text, updated_at)
VALUES (
  'referral_settings',
  '{
    "activation_condition_enabled": true,
    "required_approved_count": 1,
    "allowed_activation_tasks": ["gmail"],
    "expire_condition_enabled": false,
    "max_rejected_count": 3,
    "allowed_expire_tasks": ["gmail"],
    "required_gmail_count": 1,
    "gmail_only": true
  }',
  NOW()
)
ON CONFLICT (page_type) DO NOTHING;

-- 2. Normalize referrals.status CHECK constraint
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

-- 3. Helper function to safely read live Admin Panel referral rules from page_rules
CREATE OR REPLACE FUNCTION public.get_referral_rules()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raw TEXT;
  v_json JSONB;
  v_default JSONB := '{
    "activation_condition_enabled": true,
    "required_approved_count": 1,
    "allowed_activation_tasks": ["gmail"],
    "expire_condition_enabled": false,
    "max_rejected_count": 3,
    "allowed_expire_tasks": ["gmail"]
  }'::JSONB;
BEGIN
  SELECT rules_text INTO v_raw
    FROM public.page_rules
   WHERE page_type = 'referral_settings'
   LIMIT 1;

  IF v_raw IS NULL OR TRIM(v_raw) = '' THEN
    RETURN v_default;
  END IF;

  BEGIN
    v_json := v_raw::JSONB;
  EXCEPTION WHEN others THEN
    RETURN v_default;
  END;

  RETURN v_default || v_json;
END;
$$;

-- 4. Helper function to count a user's approved or rejected submissions across allowed task types
CREATE OR REPLACE FUNCTION public.count_user_referral_submissions(
  p_user_id UUID,
  p_allowed_tasks JSONB,
  p_status TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total INTEGER := 0;
  v_cnt INTEGER := 0;
  v_status TEXT := LOWER(TRIM(COALESCE(p_status, '')));
  v_has_gmail BOOLEAN := FALSE;
  v_has_fb BOOLEAN := FALSE;
  v_has_ig BOOLEAN := FALSE;
  v_has_micro BOOLEAN := FALSE;
  v_has_daily BOOLEAN := FALSE;
BEGIN
  IF p_user_id IS NULL OR p_allowed_tasks IS NULL OR jsonb_typeof(p_allowed_tasks) <> 'array' THEN
    RETURN 0;
  END IF;

  SELECT
    COALESCE(BOOL_OR(LOWER(TRIM(val)) = 'gmail'), FALSE),
    COALESCE(BOOL_OR(LOWER(TRIM(val)) IN ('facebook', 'fb')), FALSE),
    COALESCE(BOOL_OR(LOWER(TRIM(val)) IN ('instagram', 'ig')), FALSE),
    COALESCE(BOOL_OR(LOWER(TRIM(val)) IN ('micro_job', 'microjob', 'micro')), FALSE),
    COALESCE(BOOL_OR(LOWER(TRIM(val)) IN ('daily_job', 'dailyjob', 'daily')), FALSE)
  INTO v_has_gmail, v_has_fb, v_has_ig, v_has_micro, v_has_daily
  FROM jsonb_array_elements_text(p_allowed_tasks) AS val;

  IF v_has_gmail OR v_has_fb OR v_has_ig THEN
    SELECT COUNT(*)::INTEGER INTO v_cnt
      FROM public.submissions
     WHERE user_id = p_user_id
       AND LOWER(TRIM(COALESCE(status, ''))) = v_status
       AND (
         (v_has_gmail AND LOWER(TRIM(COALESCE(type, ''))) = 'gmail')
         OR (v_has_fb AND LOWER(TRIM(COALESCE(type, ''))) IN ('facebook', 'fb'))
         OR (v_has_ig AND LOWER(TRIM(COALESCE(type, ''))) IN ('instagram', 'ig'))
       );
    v_total := v_total + COALESCE(v_cnt, 0);
  END IF;

  IF v_has_micro THEN
    SELECT COUNT(*)::INTEGER INTO v_cnt
      FROM public.micro_job_submissions
     WHERE user_id = p_user_id
       AND LOWER(TRIM(COALESCE(status, ''))) = v_status;
    v_total := v_total + COALESCE(v_cnt, 0);
  END IF;

  IF v_has_daily THEN
    SELECT COUNT(*)::INTEGER INTO v_cnt
      FROM public.daily_job_submissions
     WHERE user_id = p_user_id
       AND LOWER(TRIM(COALESCE(status, ''))) = v_status;
    v_total := v_total + COALESCE(v_cnt, 0);
  END IF;

  RETURN v_total;
END;
$$;

-- 5. Signup referral trigger: respects activation_condition_enabled (Auto-Active if OFF!)
CREATE OR REPLACE FUNCTION public.reward_referrer_on_signup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bonus NUMERIC(10,2);
  v_ref_tg TEXT;
  v_ref_email TEXT;
  v_rules JSONB;
  v_activation_enabled BOOLEAN;
  v_inserted_id UUID;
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
        v_bonus := COALESCE(v_bonus, 5.00);

        v_rules := public.get_referral_rules();
        v_activation_enabled := COALESCE((v_rules->>'activation_condition_enabled')::BOOLEAN, TRUE);

        IF NOT v_activation_enabled THEN
          -- Auto-Active mode: activate immediately and credit bonus ONCE
          INSERT INTO public.referrals (referrer_id, referred_user_id, reward_amount, status, created_at, updated_at)
          VALUES (NEW.referred_by, NEW.id, v_bonus, 'Active', NOW(), NOW())
          ON CONFLICT (referred_user_id) DO NOTHING
          RETURNING id INTO v_inserted_id;

          IF v_inserted_id IS NOT NULL THEN
            UPDATE public.profiles
               SET wallet_balance = COALESCE(wallet_balance, 0) + v_bonus
             WHERE id = NEW.referred_by;
          END IF;
        ELSE
          INSERT INTO public.referrals (referrer_id, referred_user_id, reward_amount, status, created_at, updated_at)
          VALUES (NEW.referred_by, NEW.id, v_bonus, 'Pending', NOW(), NOW())
          ON CONFLICT (referred_user_id) DO NOTHING;
        END IF;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_reward_referrer_on_signup ON public.profiles;
CREATE TRIGGER trigger_reward_referrer_on_signup
  AFTER INSERT OR UPDATE OF referred_by ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.reward_referrer_on_signup();

-- 6. Keep referral status update trigger safe (credits referrer ONCE on Pending -> Active/Completed/Approved)
CREATE OR REPLACE FUNCTION public.process_referral_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
$$;

DROP TRIGGER IF EXISTS trigger_referral_update ON public.referrals;
CREATE TRIGGER trigger_referral_update
  BEFORE UPDATE ON public.referrals
  FOR EACH ROW
  EXECUTE FUNCTION public.process_referral_update();

-- 7. Remove legacy Gmail-only hardcoded trigger so Admin Panel rules are the single source of truth
DROP TRIGGER IF EXISTS trg_activate_referral_on_gmail_approve ON public.submissions;

-- 8. Unified dynamic trigger for submissions, micro_job_submissions, and daily_job_submissions
CREATE OR REPLACE FUNCTION public.evaluate_referral_on_submission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_status TEXT := LOWER(TRIM(COALESCE(NEW.status, '')));
  v_old_status TEXT := LOWER(TRIM(COALESCE(OLD.status, '')));
  v_task_type TEXT;
  v_rules JSONB;
  v_activation_enabled BOOLEAN;
  v_required_approved INTEGER;
  v_allowed_activation JSONB;
  v_expire_enabled BOOLEAN;
  v_max_rejected INTEGER;
  v_allowed_expire JSONB;
  v_bonus NUMERIC(10,2);
  v_referrer_id UUID;
  v_count INTEGER;
  v_task_matches BOOLEAN := FALSE;
BEGIN
  IF v_new_status = v_old_status OR v_new_status NOT IN ('approved', 'rejected') THEN
    RETURN NEW;
  END IF;

  -- Determine normalized task type based on table & record type
  IF TG_TABLE_NAME = 'micro_job_submissions' THEN
    v_task_type := 'micro_job';
  ELSIF TG_TABLE_NAME = 'daily_job_submissions' THEN
    v_task_type := 'daily_job';
  ELSE
    v_task_type := LOWER(TRIM(COALESCE(NEW.type, '')));
    IF v_task_type = 'fb' THEN v_task_type := 'facebook'; END IF;
    IF v_task_type = 'ig' THEN v_task_type := 'instagram'; END IF;
  END IF;

  v_rules := public.get_referral_rules();
  v_activation_enabled := COALESCE((v_rules->>'activation_condition_enabled')::BOOLEAN, TRUE);
  v_required_approved := GREATEST(1, COALESCE((v_rules->>'required_approved_count')::INTEGER, (v_rules->>'required_gmail_count')::INTEGER, 1));
  v_allowed_activation := COALESCE(v_rules->'allowed_activation_tasks', '["gmail"]'::JSONB);

  v_expire_enabled := COALESCE((v_rules->>'expire_condition_enabled')::BOOLEAN, FALSE);
  v_max_rejected := GREATEST(1, COALESCE((v_rules->>'max_rejected_count')::INTEGER, 3));
  v_allowed_expire := COALESCE(v_rules->'allowed_expire_tasks', '["gmail"]'::JSONB);

  SELECT COALESCE(referral_bonus, 5.00) INTO v_bonus
    FROM public.system_settings
   WHERE id = 1;
  v_bonus := COALESCE(v_bonus, 5.00);

  -- Ensure referral row exists if profile.referred_by is set
  SELECT referred_by INTO v_referrer_id
    FROM public.profiles
   WHERE id = NEW.user_id;

  IF v_referrer_id IS NOT NULL AND v_referrer_id <> NEW.user_id THEN
    INSERT INTO public.referrals (referrer_id, referred_user_id, reward_amount, status, created_at, updated_at)
    VALUES (v_referrer_id, NEW.user_id, v_bonus, 'Pending', NOW(), NOW())
    ON CONFLICT (referred_user_id) DO NOTHING;
  END IF;

  -- Case A: APPROVED -> check activation rule
  IF v_new_status = 'approved' THEN
    IF NOT v_activation_enabled THEN
      UPDATE public.referrals
         SET status = 'Active',
             reward_amount = v_bonus
       WHERE referred_user_id = NEW.user_id
         AND LOWER(TRIM(COALESCE(status, ''))) = 'pending';
      RETURN NEW;
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(v_allowed_activation) AS t
       WHERE LOWER(TRIM(t)) = v_task_type
    ) INTO v_task_matches;

    IF v_task_matches THEN
      v_count := public.count_user_referral_submissions(NEW.user_id, v_allowed_activation, 'approved');
      IF v_count >= v_required_approved THEN
        UPDATE public.referrals
           SET status = 'Active',
               reward_amount = v_bonus
         WHERE referred_user_id = NEW.user_id
           AND LOWER(TRIM(COALESCE(status, ''))) = 'pending';
      END IF;
    END IF;

  -- Case B: REJECTED -> check expiration rule
  ELSIF v_new_status = 'rejected' THEN
    IF NOT v_expire_enabled THEN
      RETURN NEW;
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(v_allowed_expire) AS t
       WHERE LOWER(TRIM(t)) = v_task_type
    ) INTO v_task_matches;

    IF v_task_matches THEN
      v_count := public.count_user_referral_submissions(NEW.user_id, v_allowed_expire, 'rejected');
      IF v_count >= v_max_rejected THEN
        UPDATE public.referrals
           SET status = 'Expired'
         WHERE referred_user_id = NEW.user_id
           AND LOWER(TRIM(COALESCE(status, ''))) = 'pending';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_eval_referral_on_submissions ON public.submissions;
CREATE TRIGGER trg_eval_referral_on_submissions
  AFTER UPDATE OF status ON public.submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.evaluate_referral_on_submission();

DROP TRIGGER IF EXISTS trg_eval_referral_on_micro_jobs ON public.micro_job_submissions;
CREATE TRIGGER trg_eval_referral_on_micro_jobs
  AFTER UPDATE OF status ON public.micro_job_submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.evaluate_referral_on_submission();

DROP TRIGGER IF EXISTS trg_eval_referral_on_daily_jobs ON public.daily_job_submissions;
CREATE TRIGGER trg_eval_referral_on_daily_jobs
  AFTER UPDATE OF status ON public.daily_job_submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.evaluate_referral_on_submission();

NOTIFY pgrst, 'reload schema';
