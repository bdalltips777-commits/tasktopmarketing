DROP POLICY IF EXISTS "Users can insert daily job submissions" ON public.daily_job_submissions;
CREATE POLICY "Users can insert daily job submissions" ON public.daily_job_submissions FOR INSERT WITH CHECK (true);
