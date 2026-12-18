-- ============================================================================
-- TaskTopMarketing - Hybrid Telegram Mini App & Browser Auth Schema (Supabase)
-- Run this entire script in your Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- Enable UUID generation extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. USERS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_type TEXT NOT NULL CHECK (auth_type IN ('telegram', 'email')),
  telegram_id TEXT UNIQUE,
  name TEXT NOT NULL,
  username TEXT,
  email TEXT UNIQUE,
  balance NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  today_earning NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (today_earning >= 0),
  total_earned NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_earned >= 0),
  referral_code TEXT UNIQUE NOT NULL,
  referral_count INTEGER NOT NULL DEFAULT 0 CHECK (referral_count >= 0),
  referred_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_no_self_referral CHECK (referred_by IS NULL OR referred_by <> referral_code),
  CONSTRAINT users_identity_check CHECK (
    (auth_type = 'telegram' AND telegram_id IS NOT NULL)
    OR (auth_type = 'email' AND email IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_users_telegram_id ON public.users (telegram_id);
CREATE INDEX IF NOT EXISTS idx_users_referral_code ON public.users (referral_code);
CREATE INDEX IF NOT EXISTS idx_users_referred_by ON public.users (referred_by);

-- ============================================================================
-- 2. MICRO-JOB TASKS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  instructions TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Social', 'Video', 'Website', 'App')),
  reward NUMERIC(10, 2) NOT NULL CHECK (reward > 0),
  action_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_active_category ON public.tasks (is_active, category);

-- ============================================================================
-- 3. TASK SUBMISSIONS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.task_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  task_id UUID NOT NULL REFERENCES public.tasks (id) ON DELETE CASCADE,
  proof_text TEXT NOT NULL,
  proof_link TEXT,
  reward NUMERIC(10, 2) NOT NULL CHECK (reward > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_task_submissions_user_id ON public.task_submissions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_submissions_task_id ON public.task_submissions (task_id);

-- ============================================================================
-- 4. WITHDRAWALS TABLE (bKash & Nagad)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.withdrawals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method IN ('bKash', 'Nagad')),
  account_number TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 50),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_withdrawals_user_id ON public.withdrawals (user_id, created_at DESC);

-- ============================================================================
-- 5. NOTICES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 6. ATOMIC RPC FUNCTIONS
-- ============================================================================

-- Safely increment referrer's referral_count while blocking self-referral
CREATE OR REPLACE FUNCTION public.increment_referral_count(
  p_referrer_code TEXT,
  p_new_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated INTEGER;
BEGIN
  IF p_referrer_code IS NULL OR length(trim(p_referrer_code)) = 0 THEN
    RETURN FALSE;
  END IF;

  UPDATE public.users
  SET referral_count = referral_count + 1
  WHERE referral_code = upper(trim(p_referrer_code))
    AND id <> p_new_user_id;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;
$$;

-- Atomically validate balance, deduct amount, and insert withdrawal request
CREATE OR REPLACE FUNCTION public.submit_withdrawal_request(
  p_user_id UUID,
  p_method TEXT,
  p_account_number TEXT,
  p_amount NUMERIC
)
RETURNS public.withdrawals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance NUMERIC(12, 2);
  v_withdrawal public.withdrawals;
BEGIN
  IF p_method NOT IN ('bKash', 'Nagad') THEN
    RAISE EXCEPTION 'Invalid payment method. Choose bKash or Nagad.';
  END IF;

  IF p_amount IS NULL OR p_amount < 50 THEN
    RAISE EXCEPTION 'Minimum withdrawal amount is 50 BDT.';
  END IF;

  IF p_account_number IS NULL OR p_account_number !~ '^01[3-9][0-9]{8}$' THEN
    RAISE EXCEPTION 'Please enter a valid 11-digit Bangladeshi mobile number.';
  END IF;

  SELECT balance INTO v_balance
  FROM public.users
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User account not found.';
  END IF;

  IF v_balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient balance for this withdrawal.';
  END IF;

  UPDATE public.users
  SET balance = balance - p_amount,
      last_active = NOW()
  WHERE id = p_user_id;

  INSERT INTO public.withdrawals (user_id, method, account_number, amount, status)
  VALUES (p_user_id, p_method, p_account_number, p_amount, 'pending')
  RETURNING * INTO v_withdrawal;

  RETURN v_withdrawal;
END;
$$;

-- ============================================================================
-- 7. ROW LEVEL SECURITY (RLS) POLICIES
-- Supports both Supabase Auth (Email users) and Telegram Mini App users
-- ============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notices ENABLE ROW LEVEL SECURITY;

-- Users policies
DROP POLICY IF EXISTS "users_select_all" ON public.users;
CREATE POLICY "users_select_all"
  ON public.users FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "users_insert_hybrid" ON public.users;
CREATE POLICY "users_insert_hybrid"
  ON public.users FOR INSERT
  WITH CHECK (
    (auth_type = 'email' AND auth.uid() = id)
    OR (auth_type = 'telegram' AND telegram_id IS NOT NULL)
  );

DROP POLICY IF EXISTS "users_update_hybrid" ON public.users;
CREATE POLICY "users_update_hybrid"
  ON public.users FOR UPDATE
  USING (
    (auth_type = 'email' AND auth.uid() = id)
    OR (auth_type = 'telegram')
  )
  WITH CHECK (
    (auth_type = 'email' AND auth.uid() = id)
    OR (auth_type = 'telegram')
  );

-- Tasks policies (read active tasks)
DROP POLICY IF EXISTS "tasks_select_active" ON public.tasks;
CREATE POLICY "tasks_select_active"
  ON public.tasks FOR SELECT
  USING (is_active = true);

-- Task submissions policies
DROP POLICY IF EXISTS "task_submissions_select_all" ON public.task_submissions;
CREATE POLICY "task_submissions_select_all"
  ON public.task_submissions FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "task_submissions_insert_all" ON public.task_submissions;
CREATE POLICY "task_submissions_insert_all"
  ON public.task_submissions FOR INSERT
  WITH CHECK (true);

-- Withdrawals policies
DROP POLICY IF EXISTS "withdrawals_select_all" ON public.withdrawals;
CREATE POLICY "withdrawals_select_all"
  ON public.withdrawals FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "withdrawals_insert_all" ON public.withdrawals;
CREATE POLICY "withdrawals_insert_all"
  ON public.withdrawals FOR INSERT
  WITH CHECK (true);

-- Notices policies
DROP POLICY IF EXISTS "notices_select_active" ON public.notices;
CREATE POLICY "notices_select_active"
  ON public.notices FOR SELECT
  USING (is_active = true);

-- Grant RPC execution permissions to anon & authenticated roles
GRANT EXECUTE ON FUNCTION public.increment_referral_count(TEXT, UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_withdrawal_request(UUID, TEXT, TEXT, NUMERIC) TO anon, authenticated;

-- ============================================================================
-- 8. STARTER SEED DATA (Safe to re-run)
-- ============================================================================
INSERT INTO public.tasks (id, title, description, instructions, category, reward, action_url, is_active)
VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'অফিশিয়াল টেলিগ্রাম চ্যানেল জয়েন করুন',
    'TaskTopMarketing এর অফিশিয়াল আপডেট চ্যানেলে জয়েন হয়ে নোটিফিকেশন চালু রাখুন।',
    '১. নিচের লিংকে ক্লিক করে টেলিগ্রাম চ্যানেলে জয়েন করুন।\n২. চ্যানেলে জয়েন হওয়ার পর আপনার টেলিগ্রাম ইউজারনেম প্রুফ বক্সে জমা দিন।',
    'Social',
    12.00,
    'https://t.me/TaskTopMarketingBot',
    TRUE
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'প্রোমোশনাল ভিডিও ২ মিনিট দেখুন ও লাইক দিন',
    'নির্ধারিত মার্কেটিং গাইড ভিডিওটি সম্পূর্ণ দেখুন এবং লাইক ও গঠনমূলক কমেন্ট করুন।',
    '১. লিংকে প্রবেশ করে ভিডিওটি অন্তত ২ মিনিট দেখুন।\n২. লাইক ও একটি সুন্দর কমেন্ট করে আপনার চ্যানেলের নাম প্রুফ হিসেবে দিন।',
    'Video',
    18.00,
    'https://tasktopmarketing.onrender.com',
    TRUE
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'ব্লগ আর্টিকেল ভিজিট ও রিভিউ সাবমিট',
    'ডিজিটাল মার্কেটিং আর্টিকেলটি ১ মিনিট পড়ুন এবং মূল পয়েন্টটি সংক্ষেপে লিখুন।',
    '১. ওয়েবসাইট লিংক ওপেন করে অন্তত ৬০ সেকেন্ড পেজটি ব্রাউজ করুন।\n২. আর্টিকেলের শিরোনাম বা মূল সারাংশ প্রুফ বক্সে লিখে সাবমিট করুন।',
    'Website',
    15.00,
    'https://tasktopmarketing.onrender.com',
    TRUE
  ),
  (
    '11111111-1111-4111-8111-111111111104',
    'পার্টনার অ্যাপ রিভিউ ও রেটিং টাস্ক',
    'অ্যাপটি ভিজিট করে ফিচারগুলো দেখুন এবং অভিজ্ঞতা শেয়ার করুন।',
    '১. নিচের লিংকে গিয়ে অ্যাপের বিস্তারিত দেখুন।\n২. আপনার ব্যবহৃত ডিভাইসের নাম ও রিভিউর প্রথম লাইন প্রুফ হিসেবে সাবমিট করুন।',
    'App',
    25.00,
    'https://tasktopmarketing.onrender.com',
    TRUE
  ),
  (
    '11111111-1111-4111-8111-111111111105',
    'সোশ্যাল পেজ ফলো ও পোস্ট শেয়ার',
    'পার্টনার ডিজিটাল মার্কেটিং পেজ ফলো করুন এবং সর্বশেষ পোস্টটি শেয়ার করুন।',
    '১. পেজে ফলো দিয়ে সাম্প্রতিক পোস্টে লাইক দিন।\n২. আপনার প্রোফাইল নাম বা শেয়ার লিংক প্রুফ বক্সে দিন।',
    'Social',
    14.00,
    'https://tasktopmarketing.onrender.com',
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.notices (id, title, body, is_active)
VALUES (
  '22222222-2222-4222-8222-222222222201',
  'স্বাগতম TaskTopMarketing-এ',
  'প্রতিদিনের মাইক্রো-জব নিয়ম মেনে সম্পন্ন করুন। সর্বনিম্ন ৳৫০ হলেই বিকাশ বা নগদে সরাসরি উইথড্র রিকোয়েস্ট করতে পারবেন।',
  TRUE
)
ON CONFLICT (id) DO NOTHING;
