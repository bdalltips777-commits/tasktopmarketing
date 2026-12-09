-- ====================================================================
-- DEPOSIT SYSTEM (bKash / Nagad) - SUPABASE SQL
-- Run this entire script in your Supabase SQL Editor
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Seed default Deposit settings in page_rules (if missing)
INSERT INTO public.page_rules (page_type, rules_text)
VALUES (
    'deposit_settings',
    '{
      "bKash": {
        "enabled": true,
        "number": "",
        "account_type": "Personal",
        "min_amount": 10,
        "max_amount": 25000,
        "instruction": "উপরের বিকাশ নাম্বারে টাকা পাঠিয়ে আপনার সেন্টার নাম্বার, ট্রানজ্যাকশন আইডি (TrxID) এবং অ্যামাউন্ট বসিয়ে সাবমিট করুন। অ্যাডমিন অ্যাপ্রুভ করলেই টাকা আপনার অ্যাকাউন্টে যোগ হয়ে যাবে।"
      },
      "Nagad": {
        "enabled": true,
        "number": "",
        "account_type": "Personal",
        "min_amount": 10,
        "max_amount": 25000,
        "instruction": "উপরের নগদ নাম্বারে টাকা পাঠিয়ে আপনার সেন্টার নাম্বার, ট্রানজ্যাকশন আইডি (TrxID) এবং অ্যামাউন্ট বসিয়ে সাবমিট করুন। অ্যাডমিন অ্যাপ্রুভ করলেই টাকা আপনার অ্যাকাউন্টে যোগ হয়ে যাবে।"
      }
    }'
)
ON CONFLICT (page_type) DO NOTHING;

-- 2. Deposits Table
CREATE TABLE IF NOT EXISTS public.deposits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
    payment_method TEXT NOT NULL CHECK (payment_method IN ('bKash', 'Nagad')),
    amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
    sender_number TEXT NOT NULL,
    transaction_id TEXT NOT NULL,
    status TEXT DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
    admin_note TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    processed_at TIMESTAMP WITH TIME ZONE
);

ALTER TABLE public.deposits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own deposits or admin all" ON public.deposits;
CREATE POLICY "Users can view own deposits or admin all"
ON public.deposits FOR SELECT
USING (
    auth.uid() = user_id OR EXISTS (
        SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

DROP POLICY IF EXISTS "Users can insert own pending deposit" ON public.deposits;
CREATE POLICY "Users can insert own pending deposit"
ON public.deposits FOR INSERT
WITH CHECK (
    auth.uid() = user_id AND status = 'Pending'
);

DROP POLICY IF EXISTS "Admins can update deposits" ON public.deposits;
CREATE POLICY "Admins can update deposits"
ON public.deposits FOR UPDATE
USING (
    EXISTS (
        SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

-- 3. Atomic RPC: Approve Deposit & Credit User Wallet
DROP FUNCTION IF EXISTS public.approve_deposit(UUID);

CREATE OR REPLACE FUNCTION public.approve_deposit(p_deposit_id UUID)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_user_id UUID;
    v_amount NUMERIC(10,2);
    v_status TEXT;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
    ) THEN
        RETURN json_build_object('success', false, 'error', 'অননুমোদিত অনুরোধ!');
    END IF;

    SELECT user_id, amount, status
    INTO v_user_id, v_amount, v_status
    FROM public.deposits
    WHERE id = p_deposit_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN json_build_object('success', false, 'error', 'ডিপোজিট রিকোয়েস্ট পাওয়া যায়নি।');
    END IF;

    IF v_status != 'Pending' THEN
        RETURN json_build_object('success', false, 'error', 'এই ডিপোজিটটি ইতিমধ্যে প্রসেস করা হয়েছে।');
    END IF;

    UPDATE public.deposits
    SET status = 'Approved',
        processed_at = NOW()
    WHERE id = p_deposit_id;

    UPDATE public.profiles
    SET wallet_balance = COALESCE(wallet_balance, 0) + v_amount
    WHERE id = v_user_id;

    RETURN json_build_object(
        'success', true,
        'deposit_id', p_deposit_id,
        'user_id', v_user_id,
        'amount', v_amount
    );
END;
$$;

-- 4. Atomic RPC: Reject Deposit
DROP FUNCTION IF EXISTS public.reject_deposit(UUID, TEXT);

CREATE OR REPLACE FUNCTION public.reject_deposit(
    p_deposit_id UUID,
    p_note TEXT DEFAULT ''
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_status TEXT;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
    ) THEN
        RETURN json_build_object('success', false, 'error', 'অননুমোদিত অনুরোধ!');
    END IF;

    SELECT status
    INTO v_status
    FROM public.deposits
    WHERE id = p_deposit_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN json_build_object('success', false, 'error', 'ডিপোজিট রিকোয়েস্ট পাওয়া যায়নি।');
    END IF;

    IF v_status != 'Pending' THEN
        RETURN json_build_object('success', false, 'error', 'এই ডিপোজিটটি ইতিমধ্যে প্রসেস করা হয়েছে।');
    END IF;

    UPDATE public.deposits
    SET status = 'Rejected',
        admin_note = COALESCE(p_note, ''),
        processed_at = NOW()
    WHERE id = p_deposit_id;

    RETURN json_build_object(
        'success', true,
        'deposit_id', p_deposit_id
    );
END;
$$;

NOTIFY pgrst, 'reload schema';
