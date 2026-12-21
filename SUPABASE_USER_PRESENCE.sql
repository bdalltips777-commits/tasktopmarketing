-- ====================================================================
-- USER ONLINE PRESENCE & RECENT ACTIVITY TRACKING (SUPABASE SQL)
-- Run this entire script in your Supabase SQL Editor
-- ====================================================================

-- 1. Add last_seen_at column to public.profiles
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMP WITH TIME ZONE;

-- 2. Index for fast Active & Recent Activity (last 1 hour) lookups
CREATE INDEX IF NOT EXISTS idx_profiles_last_seen_at
ON public.profiles (last_seen_at DESC NULLS LAST);

-- 3. Secure RPC allowing any authenticated user to update ONLY their own last_seen_at
CREATE OR REPLACE FUNCTION public.update_my_last_seen()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN;
    END IF;

    UPDATE public.profiles
    SET last_seen_at = NOW()
    WHERE id = auth.uid();
END;
$$;

REVOKE ALL ON FUNCTION public.update_my_last_seen() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_my_last_seen() TO authenticated;

NOTIFY pgrst, 'reload schema';
