ALTER TABLE public.daily_job_submissions ADD COLUMN IF NOT EXISTS proof_text TEXT NOT NULL DEFAULT '';
-- Reload schema cache in Supabase by running this query:
NOTIFY pgrst, 'reload schema';
