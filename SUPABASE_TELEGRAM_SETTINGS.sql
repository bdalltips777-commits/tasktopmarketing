-- ====================================================================
-- TELEGRAM MESSAGE ON/OFF CONTROL & FREE SPIN NOTIFICATION (SUPABASE SQL)
-- Run this entire script in your Supabase SQL Editor
-- ====================================================================

-- 1. Ensure lucky_spin_logs has is_free column for Free Spin alerts
ALTER TABLE public.lucky_spin_logs
ADD COLUMN IF NOT EXISTS is_free BOOLEAN DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_lucky_spin_logs_user_free_created
ON public.lucky_spin_logs (user_id, is_free, created_at DESC);

-- 2. Admin-only table to store Telegram notification ON/OFF switches
CREATE TABLE IF NOT EXISTS public.telegram_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    config JSONB NOT NULL DEFAULT '{}'::JSONB,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.telegram_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read telegram settings" ON public.telegram_settings;
CREATE POLICY "Admins can read telegram settings"
ON public.telegram_settings FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM public.profiles
        WHERE profiles.id = auth.uid() AND LOWER(profiles.role) = 'admin'
    )
);

DROP POLICY IF EXISTS "Admins can insert telegram settings" ON public.telegram_settings;
CREATE POLICY "Admins can insert telegram settings"
ON public.telegram_settings FOR INSERT
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.profiles
        WHERE profiles.id = auth.uid() AND LOWER(profiles.role) = 'admin'
    )
);

DROP POLICY IF EXISTS "Admins can update telegram settings" ON public.telegram_settings;
CREATE POLICY "Admins can update telegram settings"
ON public.telegram_settings FOR UPDATE
USING (
    EXISTS (
        SELECT 1 FROM public.profiles
        WHERE profiles.id = auth.uid() AND LOWER(profiles.role) = 'admin'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.profiles
        WHERE profiles.id = auth.uid() AND LOWER(profiles.role) = 'admin'
    )
);

DROP POLICY IF EXISTS "Admins can delete telegram settings" ON public.telegram_settings;
CREATE POLICY "Admins can delete telegram settings"
ON public.telegram_settings FOR DELETE
USING (
    EXISTS (
        SELECT 1 FROM public.profiles
        WHERE profiles.id = auth.uid() AND LOWER(profiles.role) = 'admin'
    )
);

-- 3. Seed default config (preserves existing row if already configured)
INSERT INTO public.telegram_settings (id, config, updated_at)
VALUES (
    1,
    '{
      "enabled": true,
      "events": {
        "auth_login": true,
        "auth_login_blocked": true,
        "auth_signup": true,
        "work_account_sell": true,
        "work_daily_job": true,
        "work_micro_job": true,
        "withdraw_request": true,
        "deposit_request": true,
        "deposit_approved": true,
        "deposit_rejected": true,
        "verification_fee_submit": true,
        "verification_fee_approved": true,
        "verification_fee_rejected": true,
        "account_suspended": true,
        "account_recovered": true,
        "spin_paid": true,
        "spin_free": true,
        "user_submission_pending": true,
        "user_submission_approved": true,
        "user_submission_rejected": true,
        "user_gift_code": true,
        "user_daily_target": true,
        "user_spin_paid": true,
        "user_spin_free": true,
        "user_referral_pending": true,
        "user_referral_completed": true,
        "user_withdraw_pending": true,
        "user_withdraw_paid": true,
        "user_withdraw_rejected": true
      }
    }'::JSONB,
    NOW()
)
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
