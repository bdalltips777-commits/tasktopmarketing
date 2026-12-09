-- ====================================================================
-- WITHDRAW METHOD & LIMIT CONTROLS (bKash / Nagad) - SUPABASE SQL
-- Run this script in your Supabase SQL Editor
-- ====================================================================

-- 1. Add withdraw_settings JSONB column to system_settings
ALTER TABLE public.system_settings
ADD COLUMN IF NOT EXISTS withdraw_settings JSONB DEFAULT NULL;

-- 2. Reload PostgREST schema cache so the new column is immediately visible
NOTIFY pgrst, 'reload config';

-- 3. Upgrade create_withdrawal RPC to enforce bKash/Nagad on/off status,
--    per-method min/max limits, and individually disabled (-) amount tiers
CREATE OR REPLACE FUNCTION public.create_withdrawal(
    target_user_id UUID,
    withdraw_amount NUMERIC,
    method TEXT,
    account TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    current_balance NUMERIC;
    ws_json JSONB;
    method_cfg JSONB;
    is_enabled BOOLEAN;
    min_amt NUMERIC;
    max_amt NUMERIC;
    disabled_arr JSONB;
    available_arr JSONB;
    rules_txt TEXT;
BEGIN
    -- Load withdraw_settings from system_settings, fallback to page_rules if null
    SELECT withdraw_settings INTO ws_json FROM public.system_settings WHERE id = 1;
    IF ws_json IS NULL THEN
        SELECT rules_text INTO rules_txt FROM public.page_rules WHERE page_type = 'withdraw_settings';
        IF rules_txt IS NOT NULL AND rules_txt <> '' THEN
            BEGIN
                ws_json := rules_txt::JSONB;
            EXCEPTION WHEN OTHERS THEN
                ws_json := NULL;
            END;
        END IF;
    END IF;

    IF ws_json IS NOT NULL AND (ws_json ? method) THEN
        method_cfg := ws_json -> method;
        is_enabled := COALESCE((method_cfg ->> 'enabled')::BOOLEAN, TRUE);
        IF NOT is_enabled THEN
            RAISE EXCEPTION 'WITHDRAW_BLOCKED: % উইথড্র বর্তমানে সাময়িকভাবে বন্ধ রয়েছে।', method;
        END IF;

        min_amt := COALESCE((method_cfg ->> 'min_amount')::NUMERIC, 50);
        max_amt := COALESCE((method_cfg ->> 'max_amount')::NUMERIC, 2000);

        IF withdraw_amount < min_amt THEN
            RAISE EXCEPTION 'WITHDRAW_BLOCKED: %-এ সর্বনিম্ন উইথড্র লিমিট ৳%।', method, min_amt;
        END IF;

        IF withdraw_amount > max_amt THEN
            RAISE EXCEPTION 'WITHDRAW_BLOCKED: %-এ সর্বোচ্চ উইথড্র লিমিট ৳%।', method, max_amt;
        END IF;

        available_arr := method_cfg -> 'available_amounts';
        IF available_arr IS NOT NULL AND jsonb_typeof(available_arr) = 'array' THEN
            IF NOT EXISTS (
                SELECT 1
                FROM jsonb_array_elements_text(available_arr) AS elem
                WHERE elem::NUMERIC = withdraw_amount
            ) THEN
                RAISE EXCEPTION 'WITHDRAW_BLOCKED: ৳% টাকার উইথড্র অপশনটি বর্তমানে %-এ উপলব্ধ নয়।', withdraw_amount, method;
            END IF;
        END IF;

        disabled_arr := method_cfg -> 'disabled_amounts';
        IF disabled_arr IS NOT NULL AND jsonb_typeof(disabled_arr) = 'array' THEN
            IF EXISTS (
                SELECT 1
                FROM jsonb_array_elements_text(disabled_arr) AS elem
                WHERE elem::NUMERIC = withdraw_amount
            ) THEN
                RAISE EXCEPTION 'WITHDRAW_BLOCKED: ৳% টাকার উইথড্র অপশনটি বর্তমানে %-এর জন্য বন্ধ রয়েছে।', withdraw_amount, method;
            END IF;
        END IF;
    END IF;

    SELECT wallet_balance INTO current_balance
    FROM public.profiles
    WHERE id = target_user_id
    FOR UPDATE;

    IF current_balance >= withdraw_amount THEN
        UPDATE public.profiles
        SET wallet_balance = wallet_balance - withdraw_amount
        WHERE id = target_user_id;

        INSERT INTO public.withdrawals (user_id, amount, payment_method, account_number, status)
        VALUES (target_user_id, withdraw_amount, method, account, 'Pending');

        RETURN TRUE;
    ELSE
        RETURN FALSE;
    END IF;
END;
$$;
