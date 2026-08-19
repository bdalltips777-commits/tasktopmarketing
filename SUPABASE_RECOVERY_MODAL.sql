-- Run this script in the Supabase SQL Editor

-- 1. Add the show_recovery_modal column if it doesn't exist yet
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS show_recovery_modal BOOLEAN DEFAULT FALSE;

-- Note on Negative Balance: 
-- In PostgreSQL (Supabase), NUMERIC columns support negative values by default. 
-- Unless you have explicitly added a CHECK constraint (e.g., CHECK (wallet_balance >= 0)), 
-- the negative balance (-20) will be saved and handled naturally without any additional schema changes.
-- 
-- If you DO have a CHECK constraint that prevents negative balances, you would need to drop it.
-- Example (only if needed): 
-- ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS your_check_constraint_name;
