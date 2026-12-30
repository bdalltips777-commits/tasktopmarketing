-- ====================================================================
-- LUCKY SPIN (3-TIER PAID + PRE-BUY TICKETS) & DAILY TARGET SYSTEM - SUPABASE SQL
-- Run this entire script in your Supabase SQL Editor
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Seed default Daily Targets & 3-Tier Lucky Spin config in page_rules (if missing)
INSERT INTO public.page_rules (page_type, rules_text)
VALUES (
    'daily_targets_config',
    '[
      {"id":"target_gmail_1","title":"আজকে ১টি জিমেইলের কাজ সম্পন্ন","task_type":"gmail","required_count":1,"bonus_amount":5,"active":true},
      {"id":"target_gmail_3","title":"আজকে ৩টি জিমেইলের কাজ সম্পন্ন","task_type":"gmail","required_count":3,"bonus_amount":15,"active":true},
      {"id":"target_jobs_3","title":"আজকে ৩টি জব সম্পন্ন","task_type":"all_jobs","required_count":3,"bonus_amount":10,"active":true}
    ]'
)
ON CONFLICT (page_type) DO NOTHING;

INSERT INTO public.page_rules (page_type, rules_text)
VALUES (
    'lucky_spin_config',
    '{
      "enabled": true,
      "spin_price": 10,
      "notice": "",
      "segments": [
        {"id":"seg_loss_0a","label":"৳0","reward":0,"weight":25,"color":"#e11d48"},
        {"id":"seg_5","label":"৳5","reward":5,"weight":22,"color":"#ea580c"},
        {"id":"seg_10","label":"৳10","reward":10,"weight":20,"color":"#4f46e5"},
        {"id":"seg_2","label":"৳2","reward":2,"weight":15,"color":"#475569"},
        {"id":"seg_15","label":"৳15","reward":15,"weight":10,"color":"#059669"},
        {"id":"seg_loss_0b","label":"৳0","reward":0,"weight":15,"color":"#be123c"},
        {"id":"seg_25","label":"৳25","reward":25,"weight":5,"color":"#7c3aed"},
        {"id":"seg_12","label":"৳12","reward":12,"weight":10,"color":"#d97706"}
      ],
      "tiers": {
        "low": {
          "key": "low",
          "name": "Starter",
          "subtitle": "স্টার্টার",
          "enabled": true,
          "spin_price": 5,
          "segments": [
            {"id":"low_loss_0a","label":"৳0","reward":0,"weight":25,"color":"#e11d48"},
            {"id":"low_3","label":"৳3","reward":3,"weight":22,"color":"#ea580c"},
            {"id":"low_5","label":"৳5","reward":5,"weight":20,"color":"#4f46e5"},
            {"id":"low_1","label":"৳1","reward":1,"weight":15,"color":"#475569"},
            {"id":"low_7","label":"৳7","reward":7,"weight":10,"color":"#059669"},
            {"id":"low_loss_0b","label":"৳0","reward":0,"weight":15,"color":"#be123c"},
            {"id":"low_13","label":"৳13","reward":13,"weight":5,"color":"#7c3aed"},
            {"id":"low_6","label":"৳6","reward":6,"weight":10,"color":"#d97706"}
          ]
        },
        "medium": {
          "key": "medium",
          "name": "Classic",
          "subtitle": "ক্লাসিক",
          "enabled": true,
          "spin_price": 10,
          "segments": [
            {"id":"seg_loss_0a","label":"৳0","reward":0,"weight":25,"color":"#e11d48"},
            {"id":"seg_5","label":"৳5","reward":5,"weight":22,"color":"#ea580c"},
            {"id":"seg_10","label":"৳10","reward":10,"weight":20,"color":"#4f46e5"},
            {"id":"seg_2","label":"৳2","reward":2,"weight":15,"color":"#475569"},
            {"id":"seg_15","label":"৳15","reward":15,"weight":10,"color":"#059669"},
            {"id":"seg_loss_0b","label":"৳0","reward":0,"weight":15,"color":"#be123c"},
            {"id":"seg_25","label":"৳25","reward":25,"weight":5,"color":"#7c3aed"},
            {"id":"seg_12","label":"৳12","reward":12,"weight":10,"color":"#d97706"}
          ]
        },
        "high": {
          "key": "high",
          "name": "Premium",
          "subtitle": "প্রিমিয়াম",
          "enabled": true,
          "spin_price": 100,
          "segments": [
            {"id":"high_loss_0a","label":"৳0","reward":0,"weight":25,"color":"#e11d48"},
            {"id":"high_50","label":"৳50","reward":50,"weight":22,"color":"#ea580c"},
            {"id":"high_100","label":"৳100","reward":100,"weight":20,"color":"#4f46e5"},
            {"id":"high_20","label":"৳20","reward":20,"weight":15,"color":"#475569"},
            {"id":"high_150","label":"৳150","reward":150,"weight":10,"color":"#059669"},
            {"id":"high_loss_0b","label":"৳0","reward":0,"weight":15,"color":"#be123c"},
            {"id":"high_250","label":"৳250","reward":250,"weight":5,"color":"#7c3aed"},
            {"id":"high_120","label":"৳120","reward":120,"weight":10,"color":"#d97706"}
          ]
        }
      }
    }'
)
ON CONFLICT (page_type) DO NOTHING;

-- 2. Daily Target Claims Table (One claim per target per BD day per user)
CREATE TABLE IF NOT EXISTS public.daily_target_claims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
    target_id TEXT NOT NULL,
    target_title TEXT DEFAULT '',
    claim_date DATE NOT NULL,
    task_type TEXT NOT NULL,
    required_count INTEGER NOT NULL,
    bonus_amount NUMERIC(10,2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, target_id, claim_date)
);

ALTER TABLE public.daily_target_claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own daily target claims" ON public.daily_target_claims;
CREATE POLICY "Users can read own daily target claims"
ON public.daily_target_claims FOR SELECT
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can manage all daily target claims" ON public.daily_target_claims;
CREATE POLICY "Admins can manage all daily target claims"
ON public.daily_target_claims FOR ALL
USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

-- 3. Lucky Spin Logs Table
CREATE TABLE IF NOT EXISTS public.lucky_spin_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
    tier TEXT DEFAULT 'medium',
    spin_cost NUMERIC(10,2) NOT NULL,
    win_amount NUMERIC(10,2) NOT NULL,
    net_change NUMERIC(10,2) NOT NULL,
    segment_label TEXT NOT NULL,
    used_ticket BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.lucky_spin_logs ADD COLUMN IF NOT EXISTS tier TEXT DEFAULT 'medium';
ALTER TABLE public.lucky_spin_logs ADD COLUMN IF NOT EXISTS used_ticket BOOLEAN DEFAULT FALSE;

ALTER TABLE public.lucky_spin_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own spin logs" ON public.lucky_spin_logs;
CREATE POLICY "Users can read own spin logs"
ON public.lucky_spin_logs FOR SELECT
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can manage all spin logs" ON public.lucky_spin_logs;
CREATE POLICY "Admins can manage all spin logs"
ON public.lucky_spin_logs FOR ALL
USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

-- 4. Lucky Spin Pre-Bought Tickets Table (Per User, Per Tier)
CREATE TABLE IF NOT EXISTS public.lucky_spin_tickets (
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
    tier TEXT NOT NULL CHECK (tier IN ('low', 'medium', 'high')),
    quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    PRIMARY KEY (user_id, tier)
);

ALTER TABLE public.lucky_spin_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own spin tickets" ON public.lucky_spin_tickets;
CREATE POLICY "Users can read own spin tickets"
ON public.lucky_spin_tickets FOR SELECT
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can manage all spin tickets" ON public.lucky_spin_tickets;
CREATE POLICY "Admins can manage all spin tickets"
ON public.lucky_spin_tickets FOR ALL
USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

-- 5. Atomic RPC: Claim Daily Target Bonus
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

    -- Count Approved submissions submitted today (Asia/Dhaka)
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

-- 6. Helper RPC: Resolve tier price & segments cleanly (inline inside RPCs)
-- 7. Atomic RPC: Buy Spin Tickets in Advance (Per Tier)
DROP FUNCTION IF EXISTS public.buy_lucky_spin_tickets(UUID, TEXT, INTEGER);

CREATE OR REPLACE FUNCTION public.buy_lucky_spin_tickets(
    p_user_id UUID,
    p_tier TEXT DEFAULT 'medium',
    p_quantity INTEGER DEFAULT 1
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_tier TEXT := LOWER(COALESCE(p_tier, 'medium'));
    v_qty INTEGER := GREATEST(1, LEAST(100, COALESCE(p_quantity, 1)));
    v_rules_text TEXT;
    v_cfg JSONB;
    v_tier_cfg JSONB;
    v_enabled BOOLEAN;
    v_tier_enabled BOOLEAN;
    v_spin_price NUMERIC(10,2);
    v_total_cost NUMERIC(10,2);
    v_current_balance NUMERIC(10,2);
    v_is_blocked BOOLEAN;
    v_new_ticket_qty INTEGER;
BEGIN
    IF auth.uid() IS NULL OR (auth.uid() != p_user_id AND NOT EXISTS (
        SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
    )) THEN
        RETURN json_build_object('success', false, 'error', 'অননুমোদিত অনুরোধ!');
    END IF;

    IF v_tier NOT IN ('low', 'medium', 'high') THEN
        RETURN json_build_object('success', false, 'error', 'সঠিক স্পিন ক্যাটাগরি নির্বাচন করুন।');
    END IF;

    SELECT rules_text INTO v_rules_text
    FROM public.page_rules
    WHERE page_type = 'lucky_spin_config';

    IF v_rules_text IS NOT NULL AND v_rules_text != '' THEN
        v_cfg := v_rules_text::JSONB;
        v_enabled := COALESCE((v_cfg ->> 'enabled')::BOOLEAN, TRUE);
        IF NOT v_enabled THEN
            RETURN json_build_object('success', false, 'error', 'লাকি স্পিন বর্তমানে বন্ধ রয়েছে।');
        END IF;

        v_tier_cfg := v_cfg -> 'tiers' -> v_tier;
        IF v_tier_cfg IS NULL AND v_tier = 'medium' THEN
            v_tier_cfg := v_cfg;
        END IF;
    END IF;

    IF v_tier_cfg IS NOT NULL THEN
        v_tier_enabled := COALESCE((v_tier_cfg ->> 'enabled')::BOOLEAN, TRUE);
        IF NOT v_tier_enabled THEN
            RETURN json_build_object('success', false, 'error', 'এই স্পিন ক্যাটাগরিটি বর্তমানে বন্ধ রয়েছে।');
        END IF;
        v_spin_price := GREATEST(
            1,
            COALESCE(
                (v_tier_cfg ->> 'spin_price')::NUMERIC,
                CASE WHEN v_tier = 'low' THEN 5 WHEN v_tier = 'high' THEN 100 ELSE 10 END
            )
        );
    ELSE
        v_spin_price := CASE WHEN v_tier = 'low' THEN 5 WHEN v_tier = 'high' THEN 100 ELSE 10 END;
    END IF;

    v_total_cost := v_spin_price * v_qty;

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

    IF COALESCE(v_current_balance, 0) < v_total_cost THEN
        RETURN json_build_object(
            'success', false,
            'error', format('%sটি স্পিন কার্ড কিনতে ৳%s ব্যালেন্স প্রয়োজন।', v_qty, v_total_cost)
        );
    END IF;

    UPDATE public.profiles
    SET wallet_balance = COALESCE(wallet_balance, 0) - v_total_cost
    WHERE id = p_user_id;

    INSERT INTO public.lucky_spin_tickets (user_id, tier, quantity, updated_at)
    VALUES (p_user_id, v_tier, v_qty, NOW())
    ON CONFLICT (user_id, tier)
    DO UPDATE SET
        quantity = public.lucky_spin_tickets.quantity + v_qty,
        updated_at = NOW()
    RETURNING quantity INTO v_new_ticket_qty;

    RETURN json_build_object(
        'success', true,
        'tier', v_tier,
        'purchased_qty', v_qty,
        'unit_price', v_spin_price,
        'total_cost', v_total_cost,
        'ticket_balance', v_new_ticket_qty,
        'new_balance', COALESCE(v_current_balance, 0) - v_total_cost
    );
END;
$$;

-- 8. Atomic RPC: Play Paid Lucky Spin (Requires Purchased Spin Card - No direct wallet spin)
DROP FUNCTION IF EXISTS public.play_lucky_spin(UUID);
DROP FUNCTION IF EXISTS public.play_lucky_spin(UUID, TEXT, BOOLEAN);

CREATE OR REPLACE FUNCTION public.play_lucky_spin(
    p_user_id UUID,
    p_tier TEXT DEFAULT 'medium',
    p_use_ticket BOOLEAN DEFAULT TRUE
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_tier TEXT := LOWER(COALESCE(p_tier, 'medium'));
    v_rules_text TEXT;
    v_cfg JSONB;
    v_tier_cfg JSONB;
    v_enabled BOOLEAN;
    v_tier_enabled BOOLEAN;
    v_spin_price NUMERIC(10,2);
    v_segments JSONB;
    v_current_balance NUMERIC(10,2);
    v_is_blocked BOOLEAN;
    v_ticket_qty INTEGER := 0;
    v_total_weight NUMERIC := 0;
    v_roll NUMERIC;
    v_running NUMERIC := 0;
    v_chosen_idx INTEGER := 0;
    v_chosen_seg JSONB;
    v_win_amount NUMERIC(10,2) := 0;
    v_net_change NUMERIC(10,2) := 0;
    v_seg_label TEXT := '';
    v_seg_id TEXT := '';
    rec RECORD;
BEGIN
    IF auth.uid() IS NULL OR (auth.uid() != p_user_id AND NOT EXISTS (
        SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
    )) THEN
        RETURN json_build_object('success', false, 'error', 'অননুমোদিত অনুরোধ!');
    END IF;

    IF v_tier NOT IN ('low', 'medium', 'high') THEN
        RETURN json_build_object('success', false, 'error', 'সঠিক স্পিন ক্যাটাগরি নির্বাচন করুন।');
    END IF;

    IF NOT COALESCE(p_use_ticket, TRUE) THEN
        RETURN json_build_object('success', false, 'error', 'সরাসরি টাকা দিয়ে স্পিন করা যাবে না। আগে স্পিন কার্ড কিনুন।');
    END IF;

    SELECT rules_text INTO v_rules_text
    FROM public.page_rules
    WHERE page_type = 'lucky_spin_config';

    IF v_rules_text IS NOT NULL AND v_rules_text != '' THEN
        v_cfg := v_rules_text::JSONB;
        v_enabled := COALESCE((v_cfg ->> 'enabled')::BOOLEAN, TRUE);
        IF NOT v_enabled THEN
            RETURN json_build_object('success', false, 'error', 'লাকি স্পিন বর্তমানে বন্ধ রয়েছে।');
        END IF;

        v_tier_cfg := v_cfg -> 'tiers' -> v_tier;
        IF v_tier_cfg IS NULL AND v_tier = 'medium' THEN
            v_tier_cfg := v_cfg;
        END IF;
    END IF;

    IF v_tier_cfg IS NOT NULL THEN
        v_tier_enabled := COALESCE((v_tier_cfg ->> 'enabled')::BOOLEAN, TRUE);
        IF NOT v_tier_enabled THEN
            RETURN json_build_object('success', false, 'error', 'এই স্পিন অপশনটি বর্তমানে বন্ধ রয়েছে।');
        END IF;

        v_spin_price := GREATEST(
            1,
            COALESCE(
                (v_tier_cfg ->> 'spin_price')::NUMERIC,
                CASE WHEN v_tier = 'low' THEN 5 WHEN v_tier = 'high' THEN 100 ELSE 10 END
            )
        );
        v_segments := v_tier_cfg -> 'segments';
    ELSE
        IF v_tier = 'low' THEN
            v_spin_price := 5;
            v_segments := '[
              {"id":"low_loss_0a","label":"৳0","reward":0,"weight":25,"color":"#e11d48"},
              {"id":"low_3","label":"৳3","reward":3,"weight":22,"color":"#ea580c"},
              {"id":"low_5","label":"৳5","reward":5,"weight":20,"color":"#4f46e5"},
              {"id":"low_1","label":"৳1","reward":1,"weight":15,"color":"#475569"},
              {"id":"low_7","label":"৳7","reward":7,"weight":10,"color":"#059669"},
              {"id":"low_loss_0b","label":"৳0","reward":0,"weight":15,"color":"#be123c"},
              {"id":"low_13","label":"৳13","reward":13,"weight":5,"color":"#7c3aed"},
              {"id":"low_6","label":"৳6","reward":6,"weight":10,"color":"#d97706"}
            ]'::JSONB;
        ELSIF v_tier = 'high' THEN
            v_spin_price := 100;
            v_segments := '[
              {"id":"high_loss_0a","label":"৳0","reward":0,"weight":25,"color":"#e11d48"},
              {"id":"high_50","label":"৳50","reward":50,"weight":22,"color":"#ea580c"},
              {"id":"high_100","label":"৳100","reward":100,"weight":20,"color":"#4f46e5"},
              {"id":"high_20","label":"৳20","reward":20,"weight":15,"color":"#475569"},
              {"id":"high_150","label":"৳150","reward":150,"weight":10,"color":"#059669"},
              {"id":"high_loss_0b","label":"৳0","reward":0,"weight":15,"color":"#be123c"},
              {"id":"high_250","label":"৳250","reward":250,"weight":5,"color":"#7c3aed"},
              {"id":"high_120","label":"৳120","reward":120,"weight":10,"color":"#d97706"}
            ]'::JSONB;
        ELSE
            v_spin_price := 10;
            v_segments := '[
              {"id":"seg_loss_0a","label":"৳0","reward":0,"weight":25,"color":"#e11d48"},
              {"id":"seg_5","label":"৳5","reward":5,"weight":22,"color":"#ea580c"},
              {"id":"seg_10","label":"৳10","reward":10,"weight":20,"color":"#4f46e5"},
              {"id":"seg_2","label":"৳2","reward":2,"weight":15,"color":"#475569"},
              {"id":"seg_15","label":"৳15","reward":15,"weight":10,"color":"#059669"},
              {"id":"seg_loss_0b","label":"৳0","reward":0,"weight":15,"color":"#be123c"},
              {"id":"seg_25","label":"৳25","reward":25,"weight":5,"color":"#7c3aed"},
              {"id":"seg_12","label":"৳12","reward":12,"weight":10,"color":"#d97706"}
            ]'::JSONB;
        END IF;
    END IF;

    IF v_segments IS NULL OR jsonb_typeof(v_segments) != 'array' OR jsonb_array_length(v_segments) < 2 THEN
        RETURN json_build_object('success', false, 'error', 'স্পিন সেগমেন্ট সঠিকভাবে সেট করা নেই।');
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

    -- Strictly consume 1 purchased Spin Card
    SELECT quantity INTO v_ticket_qty
    FROM public.lucky_spin_tickets
    WHERE user_id = p_user_id AND tier = v_tier
    FOR UPDATE;

    IF NOT FOUND OR COALESCE(v_ticket_qty, 0) < 1 THEN
        RETURN json_build_object(
            'success', false,
            'error', 'আপনার কোনো স্পিন কার্ড নেই। আগে স্পিন কার্ড কিনে তারপর স্পিন করুন।'
        );
    END IF;

    UPDATE public.lucky_spin_tickets
    SET quantity = quantity - 1,
        updated_at = NOW()
    WHERE user_id = p_user_id AND tier = v_tier
    RETURNING quantity INTO v_ticket_qty;

    SELECT COALESCE(SUM(GREATEST(1, COALESCE((t.elem ->> 'weight')::NUMERIC, 1))), 0)
    INTO v_total_weight
    FROM jsonb_array_elements(v_segments) AS t(elem);

    v_roll := RANDOM() * v_total_weight;

    FOR rec IN
        SELECT (t.ord - 1)::INTEGER AS idx, t.elem AS seg
        FROM jsonb_array_elements(v_segments) WITH ORDINALITY AS t(elem, ord)
    LOOP
        v_running := v_running + GREATEST(1, COALESCE((rec.seg ->> 'weight')::NUMERIC, 1));
        IF v_roll <= v_running THEN
            v_chosen_idx := rec.idx;
            v_chosen_seg := rec.seg;
            EXIT;
        END IF;
    END LOOP;

    IF v_chosen_seg IS NULL THEN
        v_chosen_idx := 0;
        v_chosen_seg := v_segments -> 0;
    END IF;

    v_win_amount := GREATEST(0, COALESCE((v_chosen_seg ->> 'reward')::NUMERIC, 0));
    v_net_change := v_win_amount - v_spin_price;
    v_seg_label := COALESCE(v_chosen_seg ->> 'label', format('৳%s', v_win_amount));
    v_seg_id := COALESCE(v_chosen_seg ->> 'id', format('seg_%s', v_chosen_idx));

    UPDATE public.profiles
    SET wallet_balance = COALESCE(wallet_balance, 0) + v_win_amount
    WHERE id = p_user_id;

    INSERT INTO public.lucky_spin_logs (
        user_id, tier, spin_cost, win_amount, net_change, segment_label, used_ticket
    ) VALUES (
        p_user_id, v_tier, v_spin_price, v_win_amount, v_net_change, v_seg_label, TRUE
    );

    RETURN json_build_object(
        'success', true,
        'tier', v_tier,
        'used_ticket', TRUE,
        'remaining_tickets', COALESCE(v_ticket_qty, 0),
        'segment_index', v_chosen_idx,
        'segment_id', v_seg_id,
        'segment_label', v_seg_label,
        'spin_cost', v_spin_price,
        'win_amount', v_win_amount,
        'net_change', v_net_change,
        'new_balance', COALESCE(v_current_balance, 0) + v_win_amount
    );
END;
$$;

NOTIFY pgrst, 'reload schema';
