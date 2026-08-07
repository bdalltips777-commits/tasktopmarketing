-- 1. Fix missing columns in daily_job_submissions and micro_job_submissions
ALTER TABLE public.daily_job_submissions ADD COLUMN IF NOT EXISTS proof_text TEXT DEFAULT '';
ALTER TABLE public.daily_job_submissions ADD COLUMN IF NOT EXISTS proof_image TEXT;

ALTER TABLE public.micro_job_submissions ADD COLUMN IF NOT EXISTS proof_text TEXT DEFAULT '';
ALTER TABLE public.micro_job_submissions ADD COLUMN IF NOT EXISTS proof_image TEXT;

-- 2. Fix the dangerous RLS Policies that allowed anyone to edit micro_jobs and daily_jobs
-- Drop the insecure policies
DROP POLICY IF EXISTS "Enable all access for admins on micro_jobs" ON public.micro_jobs;
DROP POLICY IF EXISTS "Enable all access for admins on daily_jobs" ON public.daily_jobs;

-- Recreate them with proper admin checks
CREATE POLICY "Enable all access for admins on micro_jobs" ON public.micro_jobs FOR ALL USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

CREATE POLICY "Enable all access for admins on daily_jobs" ON public.daily_jobs FOR ALL USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

-- 3. Fix the RLS policies for submissions to prevent users from approving their own submissions
DROP POLICY IF EXISTS "Admins can update micro job submissions" ON public.micro_job_submissions;
CREATE POLICY "Admins can update micro job submissions" ON public.micro_job_submissions FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

DROP POLICY IF EXISTS "Admins can update daily job submissions" ON public.daily_job_submissions;
CREATE POLICY "Admins can update daily job submissions" ON public.daily_job_submissions FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

-- 4. Reload the schema cache to fix PGRST204 errors
NOTIFY pgrst, 'reload schema';
