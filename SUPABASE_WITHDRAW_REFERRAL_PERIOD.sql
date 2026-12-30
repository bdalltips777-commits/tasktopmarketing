-- ============================================================================
-- Task Top Marketing — Dynamic Withdraw Referral Period & Reset System (SQL)
-- Run this script in Supabase Dashboard -> SQL Editor -> New Query
--
-- Supports ALL Admin Panel controls inside withdraw_settings.referral_requirement:
-- 1. enabled (true / false)
-- 2. required_count (1, 2, 3, ...)
-- 3. count_mode ('active' | 'all')
-- 4. period_mode:
--    - 'lifetime'     : All referrals ever
--    - 'per_withdraw' : Fresh referrals after the user's last non-rejected withdraw
--    - 'last_7_days'  : Rolling 7 days (1 week)
--    - 'last_30_days' : Rolling 30 days (1 month)
--    - 'custom_days'  : Rolling N days using custom_days
-- 5. reset_on_withdraw (true / false) — can combine with 7d, 30d, custom_days, or lifetime!
-- ============================================================================

-- 1. Ensure withdraw_settings JSONB column exists on system_settings
ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS withdraw_settings JSONB DEFAULT NULL;

-- 2. Helper function returning live withdraw referral stats for a user
CREATE OR REPLACE FUNCTION public.get_withdraw_referral_count(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ws JSONB;
  v_rules_txt TEXT;
  v_req JSONB;
  v_enabled BOOLEAN := FALSE;
  v_required INTEGER := 1;
  v_count_mode TEXT := 'active';
  v_period_mode TEXT := 'lifetime';
  v_custom_days INTEGER := 7;
  v_reset_on_withdraw BOOLEAN := FALSE;
  v_last_withdraw_at TIMESTAMPTZ := NULL;
  v_cutoff_at TIMESTAMPTZ := NULL;
  v_active_count INTEGER := 0;
  v_pending_count INTEGER := 0;
  v_qualifying_count INTEGER := 0;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'enabled', false,
      'required_count', 0,
      'qualifying_count', 0,
      'active_count', 0,
      'pending_count', 0,
      'eligible', true
    );
  END IF;

  -- Load live withdraw_settings from system_settings, fallback to page_rules
  SELECT withdraw_settings INTO v_ws
    FROM public.system_settings
   WHERE id = 1;

  IF v_ws IS NULL THEN
    SELECT rules_text INTO v_rules_txt
      FROM public.page_rules
     WHERE page_type = 'withdraw_settings'
     LIMIT 1;
    IF v_rules_txt IS NOT NULL AND TRIM(v_rules_txt) <> '' THEN
      BEGIN
        v_ws := v_rules_txt::JSONB;
      EXCEPTION WHEN OTHERS THEN
        v_ws := NULL;
      END;
    END IF;
  END IF;

  v_req := COALESCE(v_ws->'referral_requirement', '{}'::JSONB);
  v_enabled := COALESCE((v_req->>'enabled')::BOOLEAN, FALSE);
  v_required := GREATEST(0, COALESCE((v_req->>'required_count')::INTEGER, 1));
  v_count_mode := LOWER(TRIM(COALESCE(v_req->>'count_mode', 'active')));
  IF v_count_mode NOT IN ('active', 'all') THEN
    v_count_mode := 'active';
  END IF;

  v_period_mode := LOWER(TRIM(COALESCE(v_req->>'period_mode', 'lifetime')));
  IF v_period_mode NOT IN ('lifetime', 'per_withdraw', 'last_7_days', 'last_30_days', 'custom_days') THEN
    v_period_mode := 'lifetime';
  END IF;

  v_custom_days := GREATEST(1, LEAST(3650, COALESCE((v_req->>'custom_days')::INTEGER, 7)));
  v_reset_on_withdraw := COALESCE((v_req->>'reset_on_withdraw')::BOOLEAN, FALSE) OR (v_period_mode = 'per_withdraw');

  -- Find last non-rejected withdrawal timestamp if reset_on_withdraw is active
  IF v_reset_on_withdraw THEN
    SELECT MAX(created_at) INTO v_last_withdraw_at
      FROM public.withdrawals
     WHERE user_id = p_user_id
       AND LOWER(TRIM(COALESCE(status, ''))) NOT IN ('rejected', 'cancelled', 'canceled', 'failed');
  END IF;

  -- Compute rolling time-window cutoff
  IF v_period_mode = 'last_7_days' THEN
    v_cutoff_at := NOW() - INTERVAL '7 days';
  ELSIF v_period_mode = 'last_30_days' THEN
    v_cutoff_at := NOW() - INTERVAL '30 days';
  ELSIF v_period_mode = 'custom_days' THEN
    v_cutoff_at := NOW() - make_interval(days => v_custom_days);
  END IF;

  -- Combine with last withdrawal cutoff (take whichever is more recent)
  IF v_reset_on_withdraw AND v_last_withdraw_at IS NOT NULL THEN
    IF v_cutoff_at IS NULL OR v_last_withdraw_at > v_cutoff_at THEN
      v_cutoff_at := v_last_withdraw_at;
    END IF;
  END IF;

  -- Count Active referrals within window (using activation timestamp updated_at, fallback created_at)
  SELECT COUNT(DISTINCT referred_user_id)::INTEGER INTO v_active_count
    FROM public.referrals
   WHERE referrer_id = p_user_id
     AND LOWER(TRIM(COALESCE(status, ''))) IN ('active', 'completed', 'approved')
     AND (v_cutoff_at IS NULL OR COALESCE(updated_at, created_at) > v_cutoff_at);

  -- Count Pending referrals within window (using signup timestamp created_at)
  SELECT COUNT(DISTINCT referred_user_id)::INTEGER INTO v_pending_count
    FROM public.referrals
   WHERE referrer_id = p_user_id
     AND LOWER(TRIM(COALESCE(status, ''))) = 'pending'
     AND (v_cutoff_at IS NULL OR created_at > v_cutoff_at);

  IF v_count_mode = 'all' THEN
    v_qualifying_count := COALESCE(v_active_count, 0) + COALESCE(v_pending_count, 0);
  ELSE
    v_qualifying_count := COALESCE(v_active_count, 0);
  END IF;

  RETURN jsonb_build_object(
    'enabled', v_enabled,
    'required_count', v_required,
    'count_mode', v_count_mode,
    'period_mode', v_period_mode,
    'custom_days', v_custom_days,
    'reset_on_withdraw', v_reset_on_withdraw,
    'active_count', COALESCE(v_active_count, 0),
    'pending_count', COALESCE(v_pending_count, 0),
    'qualifying_count', v_qualifying_count,
    'last_withdraw_at', v_last_withdraw_at,
    'cutoff_at', v_cutoff_at,
    'eligible', (NOT v_enabled OR v_required <= 0 OR v_qualifying_count >= v_required)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_withdraw_referral_count(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_withdraw_referral_count(UUID) TO authenticated;

-- 3. Drop old signature if return type differs, then create bulletproof request_withdrawal_safe RPC
DROP FUNCTION IF EXISTS public.request_withdrawal_safe(UUID, NUMERIC, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.request_withdrawal_safe(
  p_user_id UUID,
  p_amount NUMERIC,
  p_method TEXT,
  p_account_number TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_admin BOOLEAN := FALSE;
  v_balance NUMERIC;
  v_is_blocked BOOLEAN := FALSE;
  v_ws JSONB;
  v_rules_txt TEXT;
  v_method_cfg JSONB;
  v_is_enabled BOOLEAN;
  v_min_amt NUMERIC;
  v_max_amt NUMERIC;
  v_available_arr JSONB;
  v_disabled_arr JSONB;
  v_ref_check JSONB;
  v_period_mode TEXT;
  v_custom_days INTEGER;
  v_reset_on_withdraw BOOLEAN;
  v_period_label TEXT;
  v_withdrawal_id UUID;
  v_new_balance NUMERIC;
BEGIN
  -- 1. Authorization: user itself OR verified admin (for Admin Support Mode)
  IF v_caller_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.profiles
       WHERE id = v_caller_id
         AND LOWER(TRIM(COALESCE(role, ''))) = 'admin'
    ) INTO v_is_admin;

    IF v_caller_id <> p_user_id AND NOT v_is_admin THEN
      RETURN jsonb_build_object('ok', false, 'error', 'অননুমোদিত অনুরোধ (Unauthorized)।');
    END IF;
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'সঠিক টাকার পরিমাণ নির্বাচন করুন।');
  END IF;

  -- 2. Lock user profile row
  SELECT wallet_balance, COALESCE(is_blocked, FALSE)
    INTO v_balance, v_is_blocked
    FROM public.profiles
   WHERE id = p_user_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'ইউজার প্রোফাইল পাওয়া যায়নি।');
  END IF;

  IF v_is_blocked AND NOT v_is_admin THEN
    RETURN jsonb_build_object('ok', false, 'error', 'আপনার একাউন্টটি সাসপেন্ড করা হয়েছে।');
  END IF;

  -- 3. Load withdraw_settings from system_settings, fallback to page_rules
  SELECT withdraw_settings INTO v_ws
    FROM public.system_settings
   WHERE id = 1;

  IF v_ws IS NULL THEN
    SELECT rules_text INTO v_rules_txt
      FROM public.page_rules
     WHERE page_type = 'withdraw_settings'
     LIMIT 1;
    IF v_rules_txt IS NOT NULL AND TRIM(v_rules_txt) <> '' THEN
      BEGIN
        v_ws := v_rules_txt::JSONB;
      EXCEPTION WHEN OTHERS THEN
        v_ws := NULL;
      END;
    END IF;
  END IF;

  -- 4. Validate method enabled, min/max, available/disabled amounts
  IF v_ws IS NOT NULL AND (v_ws ? p_method) THEN
    v_method_cfg := v_ws -> p_method;
    v_is_enabled := COALESCE((v_method_cfg->>'enabled')::BOOLEAN, TRUE);
    IF NOT v_is_enabled THEN
      RETURN jsonb_build_object('ok', false, 'error', p_method || ' উইথড্র বর্তমানে সাময়িকভাবে বন্ধ রয়েছে।');
    END IF;

    v_min_amt := COALESCE((v_method_cfg->>'min_amount')::NUMERIC, 50);
    v_max_amt := COALESCE((v_method_cfg->>'max_amount')::NUMERIC, 2000);

    IF p_amount < v_min_amt THEN
      RETURN jsonb_build_object('ok', false, 'error', p_method || '-এ সর্বনিম্ন উইথড্র লিমিট ৳' || v_min_amt || '।');
    END IF;

    IF p_amount > v_max_amt THEN
      RETURN jsonb_build_object('ok', false, 'error', p_method || '-এ সর্বোচ্চ উইথড্র লিমিট ৳' || v_max_amt || '।');
    END IF;

    v_available_arr := v_method_cfg -> 'available_amounts';
    IF v_available_arr IS NOT NULL AND jsonb_typeof(v_available_arr) = 'array' THEN
      IF NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(v_available_arr) AS elem
         WHERE elem::NUMERIC = p_amount
      ) THEN
        RETURN jsonb_build_object('ok', false, 'error', '৳' || p_amount || ' টাকার অপশনটি বর্তমানে ' || p_method || '-এ উপলব্ধ নয়।');
      END IF;
    END IF;

    v_disabled_arr := v_method_cfg -> 'disabled_amounts';
    IF v_disabled_arr IS NOT NULL AND jsonb_typeof(v_disabled_arr) = 'array' THEN
      IF EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(v_disabled_arr) AS elem
         WHERE elem::NUMERIC = p_amount
      ) THEN
        RETURN jsonb_build_object('ok', false, 'error', '৳' || p_amount || ' টাকার অপশনটি বর্তমানে ' || p_method || '-এর জন্য বন্ধ রয়েছে।');
      END IF;
    END IF;
  END IF;

  -- 5. Enforce live dynamic Referral Requirement (Lifetime / Weekly / Monthly / Custom / Per-Withdraw Reset)
  v_ref_check := public.get_withdraw_referral_count(p_user_id);
  IF NOT COALESCE((v_ref_check->>'eligible')::BOOLEAN, TRUE) THEN
    v_period_mode := COALESCE(v_ref_check->>'period_mode', 'lifetime');
    v_custom_days := COALESCE((v_ref_check->>'custom_days')::INTEGER, 7);
    v_reset_on_withdraw := COALESCE((v_ref_check->>'reset_on_withdraw')::BOOLEAN, FALSE);

    IF v_period_mode = 'per_withdraw' THEN
      v_period_label := 'প্রতি উইথড্রতে নতুন';
    ELSIF v_period_mode = 'last_7_days' THEN
      v_period_label := 'গত ৭ দিন';
    ELSIF v_period_mode = 'last_30_days' THEN
      v_period_label := 'গত ৩০ দিন';
    ELSIF v_period_mode = 'custom_days' THEN
      v_period_label := 'গত ' || v_custom_days || ' দিন';
    ELSE
      v_period_label := 'লাইফটাইম';
    END IF;

    IF v_reset_on_withdraw AND v_period_mode <> 'per_withdraw' THEN
      v_period_label := v_period_label || ' + শেষ উইথড্রের পর';
    END IF;

    RETURN jsonb_build_object(
      'ok', false,
      'error',
        'উইথড্র করতে কমপক্ষে ' || COALESCE(v_ref_check->>'required_count', '1') ||
        'টি রেফার প্রয়োজন (' || v_period_label || ')। আপনার বর্তমান গণনাযোগ্য রেফার: ' ||
        COALESCE(v_ref_check->>'qualifying_count', '0') || 'টি।'
    );
  END IF;

  -- 6. Check sufficient balance & atomically deduct + insert Pending withdrawal
  IF COALESCE(v_balance, 0) < p_amount THEN
    RETURN jsonb_build_object('ok', false, 'error', 'আপনার পর্যাপ্ত ব্যালেন্স নেই!');
  END IF;

  v_new_balance := v_balance - p_amount;

  UPDATE public.profiles
     SET wallet_balance = v_new_balance
   WHERE id = p_user_id;

  INSERT INTO public.withdrawals (user_id, amount, payment_method, account_number, status)
  VALUES (p_user_id, p_amount, p_method, TRIM(COALESCE(p_account_number, '')), 'Pending')
  RETURNING id INTO v_withdrawal_id;

  RETURN jsonb_build_object(
    'ok', true,
    'withdrawal_id', v_withdrawal_id,
    'new_balance', v_new_balance
  );
END;
$$;

REVOKE ALL ON FUNCTION public.request_withdrawal_safe(UUID, NUMERIC, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_withdrawal_safe(UUID, NUMERIC, TEXT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
