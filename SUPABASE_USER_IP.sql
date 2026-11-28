-- Run this script in your Supabase SQL Editor to store and display users' IP addresses

-- 1. Add last_ip column to profiles table
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS last_ip TEXT;

-- 2. Refresh PostgREST schema cache so the API recognizes the new column immediately
NOTIFY pgrst, 'reload schema';
