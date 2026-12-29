-- ============================================================================
-- Task Top Marketing — Admin Support Mode RLS Policies (SQL)
-- Run this script in Supabase Dashboard -> SQL Editor -> New Query
--
-- Purpose:
-- Allows verified admin accounts (`profiles.role = 'admin'`) to read AND manage
-- any user's data while operating inside Admin Support Mode (impersonation),
-- and ensures Admin Panel can view every user's Earning History & Withdraw History.
-- Uses a SECURITY DEFINER helper to avoid infinite recursion in RLS policies.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.profiles
     WHERE id = auth.uid()
       AND LOWER(TRIM(COALESCE(role, ''))) = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_current_user_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated;

-- 1. profiles (Admin can view and update any user's profile)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin support full access on profiles" ON public.profiles;
CREATE POLICY "Admin support full access on profiles"
  ON public.profiles
  FOR ALL
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- 2. submissions (Gmail / Facebook / Instagram / Gift Code)
DO $$
BEGIN
  IF to_regclass('public.submissions') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Admin support full access on submissions" ON public.submissions';
    EXECUTE 'CREATE POLICY "Admin support full access on submissions" ON public.submissions FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin())';
  END IF;
END $$;

-- 3. withdrawals
DO $$
BEGIN
  IF to_regclass('public.withdrawals') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.withdrawals ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Admin support full access on withdrawals" ON public.withdrawals';
    EXECUTE 'CREATE POLICY "Admin support full access on withdrawals" ON public.withdrawals FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin())';
  END IF;
END $$;

-- 4. deposits
DO $$
BEGIN
  IF to_regclass('public.deposits') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.deposits ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Admin support full access on deposits" ON public.deposits';
    EXECUTE 'CREATE POLICY "Admin support full access on deposits" ON public.deposits FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin())';
  END IF;
END $$;

-- 5. micro_job_submissions
DO $$
BEGIN
  IF to_regclass('public.micro_job_submissions') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.micro_job_submissions ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Admin support full access on micro_job_submissions" ON public.micro_job_submissions';
    EXECUTE 'CREATE POLICY "Admin support full access on micro_job_submissions" ON public.micro_job_submissions FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin())';
  END IF;
END $$;

-- 6. daily_job_submissions
DO $$
BEGIN
  IF to_regclass('public.daily_job_submissions') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.daily_job_submissions ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Admin support full access on daily_job_submissions" ON public.daily_job_submissions';
    EXECUTE 'CREATE POLICY "Admin support full access on daily_job_submissions" ON public.daily_job_submissions FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin())';
  END IF;
END $$;

-- 7. referrals
DO $$
BEGIN
  IF to_regclass('public.referrals') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Admin support full access on referrals" ON public.referrals';
    EXECUTE 'CREATE POLICY "Admin support full access on referrals" ON public.referrals FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin())';
  END IF;
END $$;

-- 8. lucky_spin_logs
DO $$
BEGIN
  IF to_regclass('public.lucky_spin_logs') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.lucky_spin_logs ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Admin support full access on lucky_spin_logs" ON public.lucky_spin_logs';
    EXECUTE 'CREATE POLICY "Admin support full access on lucky_spin_logs" ON public.lucky_spin_logs FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin())';
  END IF;
END $$;

-- 9. lucky_spin_tickets
DO $$
BEGIN
  IF to_regclass('public.lucky_spin_tickets') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.lucky_spin_tickets ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Admin support full access on lucky_spin_tickets" ON public.lucky_spin_tickets';
    EXECUTE 'CREATE POLICY "Admin support full access on lucky_spin_tickets" ON public.lucky_spin_tickets FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin())';
  END IF;
END $$;

-- 10. daily_target_claims
DO $$
BEGIN
  IF to_regclass('public.daily_target_claims') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.daily_target_claims ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Admin support full access on daily_target_claims" ON public.daily_target_claims';
    EXECUTE 'CREATE POLICY "Admin support full access on daily_target_claims" ON public.daily_target_claims FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin())';
  END IF;
END $$;

-- 11. gift_code_claims
DO $$
BEGIN
  IF to_regclass('public.gift_code_claims') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.gift_code_claims ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Admin support full access on gift_code_claims" ON public.gift_code_claims';
    EXECUTE 'CREATE POLICY "Admin support full access on gift_code_claims" ON public.gift_code_claims FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin())';
  END IF;
END $$;

-- 12. verification_fees
DO $$
BEGIN
  IF to_regclass('public.verification_fees') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.verification_fees ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Admin support full access on verification_fees" ON public.verification_fees';
    EXECUTE 'CREATE POLICY "Admin support full access on verification_fees" ON public.verification_fees FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin())';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
