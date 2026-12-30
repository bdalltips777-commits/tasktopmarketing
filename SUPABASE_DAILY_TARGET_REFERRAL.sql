-- =====================================================================
-- SUPABASE_DAILY_TARGET_REFERRAL.sql
-- Adds support for task_type = 'referral' in claim_daily_target_bonus()
-- Safe to run multiple times (idempotent).
-- =====================================================================

CREATE OR REPLACE FUNCTION public.claim_daily_target_bonus(
    p_user_id UUID,
    p_target_id TEXT
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_rules_text TEXT;
    v_targets_json JSONB;
    v_target_cfg JSONB;
    v_task_type TEXT;
    v_title TEXT;
    v_req INTEGER;
    v_bonus NUMERIC(10,2);
    v_active BOOLEAN;
    v_bd_date DATE;
    v_day_start TIMESTAMP WITH TIME ZONE;
    v_day_end TIMESTAMP WITH TIME ZONE;
    v_approved_count INTEGER := 0;
    v_sub_count INTEGER := 0;
    v_micro_count INTEGER := 0;
    v_daily_count INTEGER := 0;
    v_current_balance NUMERIC(10,2);
    v_is_blocked BOOLEAN;
BEGIN
    IF auth.uid() IS NULL OR (auth.uid() != p_user_id AND NOT EXISTS (
        SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
    )) THEN
        RETURN json_build_object('success', false, 'error', 'অননুমোদিত অনুরোধ!');
    END IF;

    SELECT rules_text INTO v_rules_text
    FROM public.page_rules
    WHERE page_type = 'daily_targets_config';

    IF v_rules_text IS NULL OR v_rules_text = '' THEN
        RETURN json_build_object('success', false, 'error', 'ডেইলি টার্গেট সেটিংস পাওয়া যায়নি।');
    END IF;

    v_targets_json := v_rules_text::JSONB;

    SELECT t.elem INTO v_target_cfg
    FROM jsonb_array_elements(v_targets_json) AS t(elem)
    WHERE t.elem ->> 'id' = p_target_id
    LIMIT 1;

    IF v_target_cfg IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'এই ডেইলি টার্গেটটি আর সক্রিয় নেই।');
    END IF;

    v_active := COALESCE((v_target_cfg ->> 'active')::BOOLEAN, TRUE);
    IF NOT v_active THEN
        RETURN json_build_object('success', false, 'error', 'এই ডেইলি টার্গেটটি বর্তমানে বন্ধ রয়েছে।');
    END IF;

    v_task_type := v_target_cfg ->> 'task_type';
    v_title := COALESCE(v_target_cfg ->> 'title', '');
    v_req := GREATEST(1, COALESCE((v_target_cfg ->> 'required_count')::INTEGER, 1));
    v_bonus := GREATEST(0, COALESCE((v_target_cfg ->> 'bonus_amount')::NUMERIC, 0));

    -- Current BD calendar date & UTC bounds
    v_bd_date := (NOW() AT TIME ZONE 'Asia/Dhaka')::DATE;
    v_day_start := v_bd_date::TIMESTAMP AT TIME ZONE 'Asia/Dhaka';
    v_day_end := v_day_start + INTERVAL '1 day';

    -- Count today's approved tasks / active referrals (Asia/Dhaka)
    IF v_task_type IN ('gmail', 'facebook', 'instagram') THEN
        SELECT COUNT(*) INTO v_approved_count
        FROM public.submissions
        WHERE user_id = p_user_id
          AND type = v_task_type
          AND status = 'Approved'
          AND created_at >= v_day_start
          AND created_at < v_day_end;
    ELSIF v_task_type = 'microjob' THEN
        SELECT COUNT(*) INTO v_approved_count
        FROM public.micro_job_submissions
        WHERE user_id = p_user_id
          AND status = 'Approved'
          AND created_at >= v_day_start
          AND created_at < v_day_end;
    ELSIF v_task_type = 'dailyjob' THEN
        SELECT COUNT(*) INTO v_approved_count
        FROM public.daily_job_submissions
        WHERE user_id = p_user_id
          AND status = 'Approved'
          AND created_at >= v_day_start
          AND created_at < v_day_end;
    ELSIF v_task_type = 'all_jobs' THEN
        SELECT COUNT(*) INTO v_micro_count
        FROM public.micro_job_submissions
        WHERE user_id = p_user_id
          AND status = 'Approved'
          AND created_at >= v_day_start
          AND created_at < v_day_end;

        SELECT COUNT(*) INTO v_daily_count
        FROM public.daily_job_submissions
        WHERE user_id = p_user_id
          AND status = 'Approved'
          AND created_at >= v_day_start
          AND created_at < v_day_end;

        v_approved_count := v_micro_count + v_daily_count;
    ELSIF v_task_type = 'referral' THEN
        SELECT COUNT(DISTINCT referred_user_id) INTO v_approved_count
        FROM public.referrals
        WHERE referrer_id = p_user_id
          AND referred_user_id IS NOT NULL
          AND LOWER(TRIM(COALESCE(status, ''))) IN ('completed', 'approved', 'active')
          AND COALESCE(updated_at, created_at) >= v_day_start
          AND COALESCE(updated_at, created_at) < v_day_end;
    ELSE
        SELECT COUNT(*) INTO v_sub_count
        FROM public.submissions
        WHERE user_id = p_user_id
          AND type IN ('gmail', 'facebook', 'instagram')
          AND status = 'Approved'
          AND created_at >= v_day_start
          AND created_at < v_day_end;

        SELECT COUNT(*) INTO v_micro_count
        FROM public.micro_job_submissions
        WHERE user_id = p_user_id
          AND status = 'Approved'
          AND created_at >= v_day_start
          AND created_at < v_day_end;

        SELECT COUNT(*) INTO v_daily_count
        FROM public.daily_job_submissions
        WHERE user_id = p_user_id
          AND status = 'Approved'
          AND created_at >= v_day_start
          AND created_at < v_day_end;

        v_approved_count := v_sub_count + v_micro_count + v_daily_count;
    END IF;

    IF v_approved_count < v_req THEN
        RETURN json_build_object(
            'success', false,
            'error', CASE
                WHEN v_task_type = 'referral' THEN format('রেফার টার্গেট এখনো পূরণ হয়নি (%s/%s টি অ্যাক্টিভ হয়েছে)।', v_approved_count, v_req)
                ELSE format('টার্গেট এখনো পূরণ হয়নি (%s/%s টি অ্যাপ্রুভ হয়েছে)।', v_approved_count, v_req)
            END
        );
    END IF;

    SELECT wallet_balance, COALESCE(is_blocked, FALSE)
    INTO v_current_balance, v_is_blocked
    FROM public.profiles
    WHERE id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN json_build_object('success', false, 'error', 'ইউজার প্রোফাইল পাওয়া যায়নি।');
    END IF;

    IF v_is_blocked THEN
        RETURN json_build_object('success', false, 'error', 'আপনার একাউন্ট সাসপেন্ড রয়েছে।');
    END IF;

    BEGIN
        INSERT INTO public.daily_target_claims (
            user_id, target_id, target_title, claim_date, task_type, required_count, bonus_amount
        ) VALUES (
            p_user_id, p_target_id, v_title, v_bd_date, v_task_type, v_req, v_bonus
        );
    EXCEPTION WHEN unique_violation THEN
        RETURN json_build_object('success', false, 'error', 'আপনি আজকের এই বোনাস ইতিমধ্যে ক্লেইম করেছেন!');
    END;

    UPDATE public.profiles
    SET wallet_balance = COALESCE(wallet_balance, 0) + v_bonus
    WHERE id = p_user_id;

    RETURN json_build_object(
        'success', true,
        'bonus_amount', v_bonus,
        'new_balance', COALESCE(v_current_balance, 0) + v_bonus
    );
END;
$$;
