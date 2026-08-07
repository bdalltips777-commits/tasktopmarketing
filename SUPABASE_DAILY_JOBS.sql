-- Complete Supabase SQL Setup for Daily Jobs, Micro Jobs, and Screenshot Proofs

-- Enable UUID extension if not enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Create/Update Micro Jobs Table
CREATE TABLE IF NOT EXISTS public.micro_jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    reward_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    require_screenshot BOOLEAN DEFAULT FALSE,
    status BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.micro_jobs ADD COLUMN IF NOT EXISTS require_screenshot BOOLEAN DEFAULT FALSE;
ALTER TABLE public.micro_jobs ADD COLUMN IF NOT EXISTS status BOOLEAN DEFAULT TRUE;

ALTER TABLE public.micro_jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Enable read access for all users on micro_jobs" ON public.micro_jobs;
CREATE POLICY "Enable read access for all users on micro_jobs" ON public.micro_jobs FOR SELECT USING (true);
DROP POLICY IF EXISTS "Enable all access for admins on micro_jobs" ON public.micro_jobs;
CREATE POLICY "Enable all access for admins on micro_jobs" ON public.micro_jobs FOR ALL USING (true);

-- 2. Create/Update Daily Jobs Table
CREATE TABLE IF NOT EXISTS public.daily_jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    reward_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    require_screenshot BOOLEAN DEFAULT FALSE,
    status BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.daily_jobs ADD COLUMN IF NOT EXISTS require_screenshot BOOLEAN DEFAULT FALSE;
ALTER TABLE public.daily_jobs ADD COLUMN IF NOT EXISTS status BOOLEAN DEFAULT TRUE;

ALTER TABLE public.daily_jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Enable read access for all users on daily_jobs" ON public.daily_jobs;
CREATE POLICY "Enable read access for all users on daily_jobs" ON public.daily_jobs FOR SELECT USING (true);
DROP POLICY IF EXISTS "Enable all access for admins on daily_jobs" ON public.daily_jobs;
CREATE POLICY "Enable all access for admins on daily_jobs" ON public.daily_jobs FOR ALL USING (true);

-- 3. Create/Update Micro Job Submissions Table
CREATE TABLE IF NOT EXISTS public.micro_job_submissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    job_id UUID REFERENCES public.micro_jobs(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    proof_text TEXT NOT NULL,
    proof_image TEXT,
    status TEXT DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(job_id, user_id)
);
ALTER TABLE public.micro_job_submissions ADD COLUMN IF NOT EXISTS proof_image TEXT;

ALTER TABLE public.micro_job_submissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can insert micro job submissions" ON public.micro_job_submissions;
CREATE POLICY "Users can insert micro job submissions" ON public.micro_job_submissions FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Users and admins can view micro job submissions" ON public.micro_job_submissions;
CREATE POLICY "Users and admins can view micro job submissions" ON public.micro_job_submissions FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admins can update micro job submissions" ON public.micro_job_submissions;
CREATE POLICY "Admins can update micro job submissions" ON public.micro_job_submissions FOR UPDATE USING (true);

-- 4. Create/Update Daily Job Submissions Table
CREATE TABLE IF NOT EXISTS public.daily_job_submissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    job_id UUID REFERENCES public.daily_jobs(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    proof_text TEXT NOT NULL,
    proof_image TEXT,
    status TEXT DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(job_id, user_id)
);
ALTER TABLE public.daily_job_submissions ADD COLUMN IF NOT EXISTS proof_image TEXT;

ALTER TABLE public.daily_job_submissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can insert daily job submissions" ON public.daily_job_submissions;
CREATE POLICY "Users can insert daily job submissions" ON public.daily_job_submissions FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Users and admins can view daily job submissions" ON public.daily_job_submissions;
CREATE POLICY "Users and admins can view daily job submissions" ON public.daily_job_submissions FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admins can update daily job submissions" ON public.daily_job_submissions;
CREATE POLICY "Admins can update daily job submissions" ON public.daily_job_submissions FOR UPDATE USING (true);



