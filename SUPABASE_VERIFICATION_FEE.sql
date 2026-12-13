-- ====================================================================
-- ACCOUNT VERIFICATION FEE ("ADD FEE" / এড ফি) - SUPABASE SQL
-- Run this entire script in your Supabase SQL Editor
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Add permanent verification flag on profiles (once verified, never asked again)
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT false;

-- 2. Seed default Verification Fee settings in page_rules (OFF by default)
INSERT INTO public.page_rules (page_type, rules_text)
VALUES (
    'verification_fee_settings',
    '{
      "enabled": false,
      "amount": 0,
      "bKash": {
        "enabled": true,
        "number": "",
        "account_type": "Personal",
        "instruction": "উপরের বিকাশ নাম্বারে নির্দিষ্ট ভেরিফিকেশন ফি সেন্ড মানি করে আপনার সেন্টার নাম্বার ও ট্রানজ্যাকশন আইডি (TrxID) সাবমিট করুন। অ্যাডমিন অ্যাপ্রুভ করলেই আপনার একাউন্ট স্থায়ীভাবে ভেরিফাই হয়ে যাবে।"
      },
      "Nagad": {
        "enabled": true,
        "number": "",
        "account_type": "Personal",
        "instruction": "উপরের নগদ নাম্বারে নির্দিষ্ট ভেরিফিকেশন ফি সেন্ড মানি করে আপনার সেন্টার নাম্বার ও ট্রানজ্যাকশন আইডি (TrxID) সাবমিট করুন। অ্যাডমিন অ্যাপ্রুভ করলেই আপনার একাউন্ট স্থায়ীভাবে ভেরিফাই হয়ে যাবে।"
      }
    }'
)
ON CONFLICT (page_type) DO NOTHING;

-- 3. Verification Fee Requests Table
CREATE TABLE IF NOT EXISTS public.verification_fees (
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

ALTER TABLE public.verification_fees ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own verification fees or admin all" ON public.verification_fees;
CREATE POLICY "Users can view own verification fees or admin all"
ON public.verification_fees FOR SELECT
USING (
    auth.uid() = user_id OR EXISTS (
        SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

DROP POLICY IF EXISTS "Users can insert own pending verification fee" ON public.verification_fees;
CREATE POLICY "Users can insert own pending verification fee"
ON public.verification_fees FOR INSERT
WITH CHECK (
    auth.uid() = user_id AND status = 'Pending'
);

DROP POLICY IF EXISTS "Admins can update verification fees" ON public.verification_fees;
CREATE POLICY "Admins can update verification fees"
ON public.verification_fees FOR UPDATE
USING (
    EXISTS (
        SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
    )
);

-- 4. Atomic RPC: Approve Verification Fee & Permanently Verify User Account
DROP FUNCTION IF EXISTS public.approve_verification_fee(UUID);

CREATE OR REPLACE FUNCTION public.approve_verification_fee(p_fee_id UUID)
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
    FROM public.verification_fees
    WHERE id = p_fee_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN json_build_object('success', false, 'error', 'ভেরিফিকেশন রিকোয়েস্ট পাওয়া যায়নি।');
    END IF;

    IF v_status != 'Pending' THEN
        RETURN json_build_object('success', false, 'error', 'এই রিকোয়েস্টটি ইতিমধ্যে প্রসেস করা হয়েছে।');
    END IF;

    UPDATE public.verification_fees
    SET status = 'Approved',
        processed_at = NOW()
    WHERE id = p_fee_id;

    UPDATE public.profiles
    SET is_verified = true
    WHERE id = v_user_id;

    RETURN json_build_object(
        'success', true,
        'fee_id', p_fee_id,
        'user_id', v_user_id,
        'amount', v_amount
    );
END;
$$;

-- 5. Atomic RPC: Reject Verification Fee
DROP FUNCTION IF EXISTS public.reject_verification_fee(UUID, TEXT);

CREATE OR REPLACE FUNCTION public.reject_verification_fee(
    p_fee_id UUID,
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
    FROM public.verification_fees
    WHERE id = p_fee_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN json_build_object('success', false, 'error', 'ভেরিফিকেশন রিকোয়েস্ট পাওয়া যায়নি।');
    END IF;

    IF v_status != 'Pending' THEN
        RETURN json_build_object('success', false, 'error', 'এই রিকোয়েস্টটি ইতিমধ্যে প্রসেস করা হয়েছে।');
    END IF;

    UPDATE public.verification_fees
    SET status = 'Rejected',
        admin_note = COALESCE(p_note, ''),
        processed_at = NOW()
    WHERE id = p_fee_id;

    RETURN json_build_object(
        'success', true,
        'fee_id', p_fee_id
    );
END;
$$;

NOTIFY pgrst, 'reload schema';
