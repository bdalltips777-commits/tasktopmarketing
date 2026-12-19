-- ====================================================================
-- LUCKY SPIN: FREE DAILY SPIN MODE + PAID CARD MODE SWITCH (SUPABASE SQL)
-- Run this entire script in your Supabase SQL Editor
-- ====================================================================

-- 1. Add is_free column to lucky_spin_logs (safe, preserves existing rows)
ALTER TABLE public.lucky_spin_logs
ADD COLUMN IF NOT EXISTS is_free BOOLEAN DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_lucky_spin_logs_user_free_created
ON public.lucky_spin_logs (user_id, is_free, created_at DESC);

-- 2. Update buy_lucky_spin_tickets to prevent buying paid cards during Free Spin mode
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
    v_mode TEXT := 'paid';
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

        v_mode := LOWER(COALESCE(v_cfg ->> 'mode', 'paid'));
        IF v_mode = 'free' THEN
            RETURN json_build_object('success', false, 'error', 'বর্তমানে ফ্রি স্পিন মোড চালু আছে। এখন স্পিন কার্ড কেনার প্রয়োজন নেই!');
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

-- 3. Update play_lucky_spin to support BOTH Free Daily Spin mode & Paid Card mode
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
    v_mode TEXT := 'paid';
    v_free_limit INTEGER := 1;
    v_used_free_today INTEGER := 0;
    v_bd_date DATE;
    v_day_start TIMESTAMP WITH TIME ZONE;
    v_day_end TIMESTAMP WITH TIME ZONE;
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

    SELECT rules_text INTO v_rules_text
    FROM public.page_rules
    WHERE page_type = 'lucky_spin_config';

    IF v_rules_text IS NOT NULL AND v_rules_text != '' THEN
        v_cfg := v_rules_text::JSONB;
        v_enabled := COALESCE((v_cfg ->> 'enabled')::BOOLEAN, TRUE);
        IF NOT v_enabled THEN
            RETURN json_build_object('success', false, 'error', 'লাকি স্পিন বর্তমানে বন্ধ রয়েছে।');
        END IF;

        v_mode := LOWER(COALESCE(v_cfg ->> 'mode', 'paid'));
        v_free_limit := GREATEST(1, LEAST(100, COALESCE((v_cfg ->> 'free_daily_limit')::INTEGER, 1)));
    END IF;

    -- Lock user profile row to prevent race conditions / double-click exploits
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

    -- =================================================================
    -- BRANCH A: FREE DAILY SPIN MODE (No money deducted, daily BD limit)
    -- =================================================================
    IF v_mode = 'free' THEN
        v_bd_date := (NOW() AT TIME ZONE 'Asia/Dhaka')::DATE;
        v_day_start := v_bd_date::TIMESTAMP AT TIME ZONE 'Asia/Dhaka';
        v_day_end := v_day_start + INTERVAL '1 day';

        SELECT COUNT(*) INTO v_used_free_today
        FROM public.lucky_spin_logs
        WHERE user_id = p_user_id
          AND COALESCE(is_free, FALSE) = TRUE
          AND created_at >= v_day_start
          AND created_at < v_day_end;

        IF v_used_free_today >= v_free_limit THEN
            RETURN json_build_object(
                'success', false,
                'error', format('আজকের ফ্রি স্পিন (%s/%s টি) শেষ হয়ে গেছে। আগামীকাল আবার চেষ্টা করুন!', v_used_free_today, v_free_limit)
            );
        END IF;

        v_segments := v_cfg -> 'free_segments';
        IF v_segments IS NULL OR jsonb_typeof(v_segments) != 'array' OR jsonb_array_length(v_segments) < 2 THEN
            v_segments := '[
              {"id":"free_loss_0a","label":"৳0","reward":0,"weight":30,"color":"#64748b"},
              {"id":"free_1","label":"৳1","reward":1,"weight":25,"color":"#059669"},
              {"id":"free_2","label":"৳2","reward":2,"weight":15,"color":"#0284c7"},
              {"id":"free_05","label":"৳0.5","reward":0.5,"weight":20,"color":"#d97706"},
              {"id":"free_3","label":"৳3","reward":3,"weight":8,"color":"#7c3aed"},
              {"id":"free_loss_0b","label":"৳0","reward":0,"weight":22,"color":"#e11d48"},
              {"id":"free_5","label":"৳5","reward":5,"weight":3,"color":"#ea580c"},
              {"id":"free_1b","label":"৳1","reward":1,"weight":18,"color":"#0d9488"}
            ]'::JSONB;
        END IF;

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
        v_net_change := v_win_amount;
        v_seg_label := COALESCE(v_chosen_seg ->> 'label', format('৳%s', v_win_amount));
        v_seg_id := COALESCE(v_chosen_seg ->> 'id', format('free_seg_%s', v_chosen_idx));

        UPDATE public.profiles
        SET wallet_balance = COALESCE(wallet_balance, 0) + v_win_amount
        WHERE id = p_user_id;

        INSERT INTO public.lucky_spin_logs (
            user_id, tier, spin_cost, win_amount, net_change, segment_label, used_ticket, is_free
        ) VALUES (
            p_user_id, 'free', 0, v_win_amount, v_net_change, v_seg_label, FALSE, TRUE
        );

        RETURN json_build_object(
            'success', true,
            'mode', 'free',
            'is_free', TRUE,
            'tier', 'free',
            'used_ticket', FALSE,
            'used_today', v_used_free_today + 1,
            'free_daily_limit', v_free_limit,
            'remaining_free_spins', GREATEST(0, v_free_limit - v_used_free_today - 1),
            'segment_index', v_chosen_idx,
            'segment_id', v_seg_id,
            'segment_label', v_seg_label,
            'spin_cost', 0,
            'win_amount', v_win_amount,
            'net_change', v_net_change,
            'new_balance', COALESCE(v_current_balance, 0) + v_win_amount
        );
    END IF;

    -- =================================================================
    -- BRANCH B: PAID CARD MODE (Manual spin using pre-bought spin card)
    -- =================================================================
    IF v_tier NOT IN ('low', 'medium', 'high') THEN
        RETURN json_build_object('success', false, 'error', 'সঠিক স্পিন ক্যাটাগরি নির্বাচন করুন।');
    END IF;

    IF NOT COALESCE(p_use_ticket, TRUE) THEN
        RETURN json_build_object('success', false, 'error', 'সরাসরি টাকা দিয়ে স্পিন করা যাবে না। আগে স্পিন কার্ড কিনুন।');
    END IF;

    IF v_cfg IS NOT NULL THEN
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
        user_id, tier, spin_cost, win_amount, net_change, segment_label, used_ticket, is_free
    ) VALUES (
        p_user_id, v_tier, v_spin_price, v_win_amount, v_net_change, v_seg_label, TRUE, FALSE
    );

    RETURN json_build_object(
        'success', true,
        'mode', 'paid',
        'is_free', FALSE,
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
