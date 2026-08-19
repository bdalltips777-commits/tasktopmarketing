-- Run this script in the Supabase SQL Editor if you get a "new row violates check constraint" error

-- 1. Identify and remove any non-negative constraint on the wallet_balance column
-- This allows the balance to go into negative numbers (e.g., -10, -20)
DO $$
DECLARE
    constraint_name text;
BEGIN
    FOR constraint_name IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'public.profiles'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%wallet_balance%'
    LOOP
        EXECUTE 'ALTER TABLE public.profiles DROP CONSTRAINT ' || quote_ident(constraint_name);
    END LOOP;
END;
$$;
