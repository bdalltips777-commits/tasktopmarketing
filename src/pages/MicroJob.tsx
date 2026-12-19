import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  ArrowLeft,
  Loader2,
  Send,
  History,
  Image as ImageIcon,
  X,
  Globe,
  Clock,
  ChevronRight,
  FileText,
  ListChecks,
  Camera,
  Search,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { motion } from 'motion/react';
import { sendTelegramMessage } from '../lib/telegram';
import { compressAndConvertToBase64 } from '../lib/imageUtils';
import {
  DEFAULT_MICRO_JOB_META,
  loadMicroJobMetaMap,
  MicroJobMeta,
} from '../lib/microJobMetaConfig';
import ThemeToggleButton from '../components/ThemeToggleButton';

export default function MicroJob() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [jobs, setJobs] = useState<any[]>([]);
  const [metaMap, setMetaMap] = useState<Record<string, MicroJobMeta>>({});
  const [doneCounts, setDoneCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [proofTexts, setProofTexts] = useState<Record<string, string>>({});
  const [proofImages, setProofImages] = useState<Record<string, string | null>>({});
  const [submissionFeedback, setSubmissionFeedback] = useState<
    Record<string, { type: 'success' | 'error'; message: string }>
  >({});

  useEffect(() => {
    if (profile || user) {
      fetchJobs();
    }
  }, [profile, user]);

  const fetchJobs = async () => {
    const activeUserId = profile?.id || user?.id;
    if (!activeUserId) {
      setLoading(false);
      return;
    }

    try {
      const [subsRes, jobsRes, loadedMeta] = await Promise.all([
        supabase.from('micro_job_submissions').select('job_id, user_id'),
        supabase
          .from('micro_jobs')
          .select('*')
          .order('created_at', { ascending: false }),
        loadMicroJobMetaMap(),
      ]);

      setMetaMap(loadedMeta);

      const submittedJobIds: string[] = [];
      const countsMap: Record<string, number> = {};

      if (subsRes.data && Array.isArray(subsRes.data)) {
        subsRes.data.forEach((row: any) => {
          if (row.job_id) {
            countsMap[row.job_id] = (countsMap[row.job_id] || 0) + 1;
          }
          if (row.user_id === activeUserId && row.job_id) {
            submittedJobIds.push(row.job_id);
          }
        });
      }
      setDoneCounts(countsMap);

      if (jobsRes.data && !jobsRes.error) {
        const availableJobs = jobsRes.data.filter(
          (job) => job.status !== false && !submittedJobIds.includes(job.id)
        );
        setJobs(availableJobs);
      }
    } catch (e) {
      console.warn('Error loading micro jobs:', e);
    } finally {
      setLoading(false);
    }
  };

  const getJobMeta = (job: any): MicroJobMeta => {
    const stored = metaMap[job.id];
    return {
      region: job.region || stored?.region || DEFAULT_MICRO_JOB_META.region,
      duration: job.duration || stored?.duration || DEFAULT_MICRO_JOB_META.duration,
      max_workers:
        Number(job.max_workers) > 0
          ? Number(job.max_workers)
          : stored?.max_workers || DEFAULT_MICRO_JOB_META.max_workers,
      instructions:
        job.instructions || stored?.instructions || DEFAULT_MICRO_JOB_META.instructions,
    };
  };

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter((job) => {
      const title = (job.title || '').toLowerCase();
      const desc = (job.description || '').toLowerCase();
      return title.includes(q) || desc.includes(q);
    });
  }, [jobs, searchQuery]);

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) || null,
    [jobs, selectedJobId]
  );

  const handleOpenJob = (jobId: string) => {
    setSelectedJobId(jobId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackNavigation = () => {
    if (selectedJobId) {
      setSelectedJobId(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      navigate('/');
    }
  };

  const handleImageChange = async (jobId: string, file: File | null) => {
    if (!file) {
      setProofImages((prev) => ({ ...prev, [jobId]: null }));
      return;
    }
    try {
      const base64 = await compressAndConvertToBase64(file);
      setProofImages((prev) => ({ ...prev, [jobId]: base64 }));
      setSubmissionFeedback((prev) => {
        if (!prev[jobId] || prev[jobId].type !== 'error') return prev;
        const next = { ...prev };
        delete next[jobId];
        return next;
      });
    } catch (err) {
      console.warn('Error compressing image:', err);
      setSubmissionFeedback((prev) => ({
        ...prev,
        [jobId]: {
          type: 'error',
          message: 'ছবি লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে অন্য একটি ছবি সিলেক্ট করুন।',
        },
      }));
    }
  };

  const handleSubmitProof = async (e: React.FormEvent, job: any) => {
    e.preventDefault();
    const jobId = job.id;
    const activeUserId = profile?.id || user?.id;

    if (!activeUserId) {
      setSubmissionFeedback((prev) => ({
        ...prev,
        [jobId]: {
          type: 'error',
          message: 'আপনার ইউজার অ্যাকাউন্ট রিফ্রেশ করে আবার চেষ্টা করুন বা পুনরায় লগইন করুন।',
        },
      }));
      return;
    }

    const proofText = (proofTexts[jobId] || '').trim();
    const proofImage = proofImages[jobId] || null;

    if (!proofText) {
      setSubmissionFeedback((prev) => ({
        ...prev,
        [jobId]: {
          type: 'error',
          message: 'অনুগ্রহ করে প্রমাণের বিবরণ (Proof details) বক্সে লিখুন।',
        },
      }));
      return;
    }

    if (job.require_screenshot && !proofImage) {
      setSubmissionFeedback((prev) => ({
        ...prev,
        [jobId]: {
          type: 'error',
          message:
            'এডমিন এই কাজের জন্য স্ক্রিনশট দেওয়া বাধ্যতামূলক করেছেন। অনুগ্রহ করে স্ক্রিনশট আপলোড করুন।',
        },
      }));
      return;
    }

    setSubmittingId(jobId);
    setSubmissionFeedback((prev) => {
      const next = { ...prev };
      delete next[jobId];
      return next;
    });

    try {
      // Step 1: Ensure user profile exists in profiles table
      try {
        const { data: profileCheck } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', activeUserId)
          .maybeSingle();

        if (!profileCheck) {
          await supabase.from('profiles').upsert(
            [
              {
                id: activeUserId,
                email: user?.email || profile?.email || `${activeUserId}@tasktop.app`,
                full_name: profile?.fullName || user?.email?.split('@')[0] || 'User',
                role: 'user',
                wallet_balance: 0,
                referral_code: Math.random().toString(36).substring(2, 8).toUpperCase(),
              },
            ],
            { onConflict: 'id', ignoreDuplicates: true }
          );
        }
      } catch (pErr) {
        console.warn('Profile sync notice:', pErr);
      }

      // Step 2: Prepare insert data
      const insertData: any = {
        user_id: activeUserId,
        job_id: jobId,
        proof_text: proofText,
      };

      if (proofImage) {
        insertData.proof_image = proofImage;
      }

      const { error } = await supabase.from('micro_job_submissions').insert(insertData);

      if (error) {
        console.warn('Micro job submission initial insert notice:', error);
        const errStr = (error.message || '').toLowerCase();

        if (errStr.includes('unique') || errStr.includes('duplicate') || error.code === '23505') {
          throw new Error(
            'আপনি ইতিমধ্যেই এই কাজের প্রমাণ জমা দিয়েছেন! (Already submitted proof for this job)'
          );
        }

        if (proofImage) {
          const imageTag =
            proofImage.length < 500000
              ? `\n\n[Screenshot Data: ${proofImage}]`
              : `\n\n[Screenshot Attached]`;
          const fallbackData = {
            user_id: activeUserId,
            job_id: jobId,
            proof_text: `${proofText}${imageTag}`,
          };
          const { error: retryError } = await supabase
            .from('micro_job_submissions')
            .insert(fallbackData);
          if (retryError) {
            const retryStr = (retryError.message || '').toLowerCase();
            if (
              retryStr.includes('unique') ||
              retryStr.includes('duplicate') ||
              retryError.code === '23505'
            ) {
              throw new Error(
                'আপনি ইতিমধ্যেই এই কাজের প্রমাণ জমা দিয়েছেন! (Already submitted proof for this job)'
              );
            }
            throw retryError;
          }
        } else {
          throw error;
        }
      }

      const message = `🚨 <b>New Work Submitted!</b>\n📂 <b>Category:</b> Micro Job\n👤 <b>User:</b> ${
        user?.email || activeUserId
      }\n📝 <b>Job Title:</b> ${job.title}\n🔗 <b>Proof:</b> ${proofText}${
        proofImage ? '\n📸 <b>Screenshot Included!</b>' : ''
      }`;
      sendTelegramMessage(message, 'work_micro_job');

      setSubmissionFeedback((prev) => ({
        ...prev,
        [jobId]: {
          type: 'success',
          message: 'প্রমাণ জমা দেওয়া সফল হয়েছে! (Proof submitted successfully!)',
        },
      }));
      setProofTexts((prev) => ({ ...prev, [jobId]: '' }));
      setProofImages((prev) => ({ ...prev, [jobId]: null }));

      setTimeout(() => {
        setSelectedJobId(null);
        fetchJobs();
      }, 1400);
    } catch (e: any) {
      console.warn('Micro job submission error:', e?.message || e, JSON.stringify(e));
      let errMsg = e?.message || 'Submission failed';
      if (
        errMsg.includes('unique constraint') ||
        errMsg.includes('duplicate key') ||
        errMsg.includes('micro_job_submissions_pkey') ||
        errMsg.includes('micro_job_submissions_job_id_user_id_key')
      ) {
        errMsg =
          'আপনি ইতিমধ্যেই এই কাজের প্রমাণ জমা দিয়েছেন! (Already submitted proof for this job)';
      } else if (
        errMsg.includes('relation "public.micro_job_submissions" does not exist') ||
        e?.code === '42P01'
      ) {
        errMsg =
          'Supabase-এ micro_job_submissions টেবিল পাওয়া যায়নি। অনুগ্রহ করে Supabase SQL Editor এ SUPABASE_DAILY_JOBS.sql ফাইলটির কোড পেস্ট করে Run করুন।';
      } else if (errMsg.includes('schema cache') || e?.code === 'PGRST204') {
        errMsg =
          "Database schema cache is stale. Please go to Supabase SQL Editor and run: NOTIFY pgrst, 'reload schema';";
      } else if (errMsg.includes('row-level security') || errMsg.includes('rls')) {
        errMsg = 'Session expired or permission denied. Please log out and log back in.';
      }
      setSubmissionFeedback((prev) => ({
        ...prev,
        [jobId]: { type: 'error', message: errMsg },
      }));
    } finally {
      setSubmittingId(null);
    }
  };

  const formatReward = (amount: any) => {
    const num = Number(amount || 0);
    if (isNaN(num)) return `৳${amount}`;
    return `৳${num % 1 === 0 ? num.toFixed(0) : num.toFixed(2).replace(/\.?0+$/, '')}`;
  };

  const renderInstructionLines = (instructionsText: string, requireScreenshot: boolean) => {
    if (instructionsText && instructionsText.trim()) {
      const lines = instructionsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      return (
        <div className="space-y-2.5">
          {lines.map((line, index) => (
            <div key={index} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              <span className="mt-0.5 w-5 h-5 rounded-md bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                {index + 1}
              </span>
              <p className="flex-1 whitespace-pre-wrap">{line.replace(/^\d+[.)]\s*/, '')}</p>
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 w-5 h-5 rounded-md bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0">
            1
          </span>
          <p>উপরের কাজের বিবরণ (Description) ভালোভাবে পড়ে প্রতিটি ধাপ সঠিকভাবে সম্পন্ন করুন।</p>
        </div>
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 w-5 h-5 rounded-md bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0">
            2
          </span>
          <p>
            নিচের প্রমাণ বক্সে আপনার কাজ সম্পন্নের সঠিক তথ্য, ইউজারনেম বা লিংক লিখে দিন
            {requireScreenshot ? ' এবং অবশ্যই কাজের স্ক্রিনশট আপলোড করুন।' : ' এবং প্রয়োজন হলে স্ক্রিনশট যুক্ত করুন।'}
          </p>
        </div>
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 w-5 h-5 rounded-md bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0">
            3
          </span>
          <p>ভুল বা অসম্পূর্ণ প্রমাণ জমা দিলে কাজ রিজেক্ট হতে পারে এবং অ্যাকাউন্ট রেটিং কমে যেতে পারে।</p>
        </div>
      </div>
    );
  };

  const lightCardAccents = [
    'bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/70 border-emerald-200/90 hover:border-emerald-400',
    'bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/70 border-indigo-200/90 hover:border-indigo-400',
    'bg-gradient-to-br from-amber-50/80 via-white to-orange-50/65 border-amber-200/90 hover:border-amber-400',
    'bg-gradient-to-br from-rose-50/80 via-white to-pink-50/65 border-rose-200/90 hover:border-rose-400',
  ];

  return (
    <div className="min-h-screen bg-transparent dark:bg-slate-950 font-sans text-slate-900 dark:text-slate-100 pb-20 relative transition-colors duration-200">
      <div className="absolute top-0 left-0 w-full h-56 bg-gradient-to-b from-emerald-100/60 via-sky-50/30 to-transparent dark:from-slate-900 dark:via-slate-950 dark:to-transparent -z-10" />

      <header className="sticky top-0 z-20 backdrop-blur-md bg-white/85 dark:bg-slate-950/85 border-b border-indigo-100 dark:border-slate-900">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleBackNavigation}
              className="p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center bg-indigo-50 hover:bg-indigo-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-indigo-200/80 dark:border-slate-800 rounded-xl transition cursor-pointer shrink-0"
              aria-label={selectedJob ? 'কাজের তালিকায় ফিরে যান' : 'হোমে ফিরে যান'}
            >
              <ArrowLeft className="w-5 h-5 text-indigo-700 dark:text-slate-300" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                {selectedJob ? 'কাজের বিস্তারিত ও সাবমিট' : 'Micro Jobs (মাইক্রো জব)'}
              </h1>
              {!selectedJob && !loading && (
                <p className="text-xs text-slate-600 dark:text-slate-400 font-semibold tabular-nums">
                  {jobs.length}টি কাজ পাওয়া যাচ্ছে
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggleButton variant="header" />
            <Link
              to="/history?filter=micro_job"
              className="flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/20 rounded-xl text-xs font-bold transition shrink-0"
            >
              <History className="w-4 h-4" />
              <span>হিস্টোরি</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="px-4 sm:px-6 py-5 max-w-4xl mx-auto">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((skeleton) => (
              <div
                key={skeleton}
                className="bg-white/90 dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 rounded-2xl p-4 sm:p-5 animate-pulse space-y-3"
              >
                <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
                <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
                <div className="flex items-center justify-between gap-4 pt-1">
                  <div className="flex-1 space-y-2">
                    <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-28 mx-auto" />
                    <div className="h-2 bg-slate-200 dark:bg-slate-800 rounded-full w-full" />
                  </div>
                  <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-16" />
                </div>
              </div>
            ))}
          </div>
        ) : selectedJob ? (
          (() => {
            const meta = getJobMeta(selectedJob);
            const doneCount = doneCounts[selectedJob.id] || 0;
            const maxWorkers = Math.max(1, meta.max_workers || 1000);
            const progressPct = Math.min(
              100,
              Math.max(doneCount > 0 ? 3 : 0, (doneCount / maxWorkers) * 100)
            );
            const feedback = submissionFeedback[selectedJob.id];

            return (
              <motion.div
                key={selectedJob.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-5"
              >
                <button
                  type="button"
                  onClick={() => setSelectedJobId(null)}
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-indigo-700 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition py-1 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>সকল মাইক্রো জব তালিকায় ফিরে যান</span>
                </button>

                {/* Job Summary Header */}
                <section className="bg-gradient-to-br from-emerald-50/85 via-white to-sky-50/80 dark:bg-none dark:bg-slate-900 border border-emerald-200/90 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-2 min-w-0 flex-1">
                      <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-snug">
                        {selectedJob.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>{meta.region}</span>
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>{meta.duration}</span>
                        </span>
                        {selectedJob.require_screenshot && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-semibold">
                              <Camera className="w-4 h-4 shrink-0" />
                              <span>স্ক্রিনশট বাধ্যতামূলক</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="sm:text-right shrink-0 flex sm:flex-col items-baseline sm:items-end justify-between border-t sm:border-t-0 border-emerald-100 dark:border-slate-800 pt-3 sm:pt-0">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        কাজের রিওয়ার্ড
                      </span>
                      <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatReward(selectedJob.reward_amount)}
                      </span>
                    </div>
                  </div>

                  {/* Worker Progress */}
                  <div className="pt-2 border-t border-emerald-100 dark:border-slate-800/80">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 tabular-nums">
                      <span>কাজের অগ্রগতি</span>
                      <span>
                        {doneCount} done of {maxWorkers}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-emerald-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                </section>

                {/* Description */}
                <section className="bg-gradient-to-br from-indigo-50/60 via-white to-white dark:bg-none dark:bg-slate-900 border border-indigo-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-3 shadow-sm">
                  <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-base">
                    <FileText className="w-4 h-4 text-indigo-600 dark:text-emerald-400 shrink-0" />
                    <h3>কাজের বিবরণ (Description)</h3>
                  </div>
                  <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {selectedJob.description}
                  </p>
                </section>

                {/* Instructions */}
                <section className="bg-gradient-to-br from-amber-50/60 via-white to-white dark:bg-none dark:bg-slate-900 border border-amber-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-3.5 shadow-sm">
                  <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-base">
                    <ListChecks className="w-4 h-4 text-amber-600 dark:text-emerald-400 shrink-0" />
                    <h3>কাজের নির্দেশনা (Instructions)</h3>
                  </div>
                  {renderInstructionLines(meta.instructions, Boolean(selectedJob.require_screenshot))}
                </section>

                {/* Proof Submission Form */}
                <section className="bg-white/95 dark:bg-slate-900 border border-emerald-200/90 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    কাজের প্রমাণ জমা দিন (Submit Proof)
                  </h3>

                  <form
                    onSubmit={(e) => handleSubmitProof(e, selectedJob)}
                    className="space-y-5"
                  >
                    <div>
                      <label
                        htmlFor={`proof-text-${selectedJob.id}`}
                        className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-2"
                      >
                        প্রমাণের বিবরণ / লিংক লিখুন (Proof Details){' '}
                        <span className="text-rose-500 dark:text-rose-400">*</span>
                      </label>
                      <textarea
                        id={`proof-text-${selectedJob.id}`}
                        name="proof"
                        rows={4}
                        required
                        value={proofTexts[selectedJob.id] || ''}
                        onChange={(e) =>
                          setProofTexts((prev) => ({
                            ...prev,
                            [selectedJob.id]: e.target.value,
                          }))
                        }
                        placeholder="কাজ করার পর প্রয়োজনীয় লিংক, ইউজারনেম, ইমেইল বা প্রমাণের বিস্তারিত এখানে লিখুন..."
                        className="w-full bg-slate-50/80 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-950 transition resize-y min-h-[112px]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                          স্ক্রিনশট আপলোড করুন (Screenshot Proof){' '}
                          {selectedJob.require_screenshot ? (
                            <span className="text-rose-600 dark:text-rose-400 font-bold">* (বাধ্যতামূলক)</span>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400 font-normal">(ঐচ্ছিক / Optional)</span>
                          )}
                        </label>
                      </div>

                      {proofImages[selectedJob.id] ? (
                        <div className="relative rounded-xl overflow-hidden border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/60 dark:bg-slate-950 p-3 flex items-center gap-3.5">
                          <img
                            src={proofImages[selectedJob.id]!}
                            alt="Screenshot Preview"
                            className="h-20 w-20 object-cover rounded-lg border border-emerald-200 dark:border-slate-800 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                              <ImageIcon className="w-4 h-4 shrink-0" />
                              <span>স্ক্রিনশট সিলেক্ট হয়েছে</span>
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                              কাজের প্রমাণ হিসেবে জমা দিতে প্রস্তুত
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleImageChange(selectedJob.id, null)}
                            className="p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center bg-rose-100 hover:bg-rose-200 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl transition cursor-pointer shrink-0"
                            title="ছবি মুছে ফেলুন"
                            aria-label="ছবি মুছে ফেলুন"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-emerald-300/80 dark:border-slate-800 hover:border-emerald-500 rounded-xl bg-emerald-50/40 dark:bg-slate-950/60 cursor-pointer transition group min-h-[120px]">
                          <ImageIcon className="w-7 h-7 text-emerald-600 dark:text-slate-400 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 mb-2 transition" />
                          <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 group-hover:text-emerald-800 dark:group-hover:text-white text-center">
                            গ্যালারি থেকে স্ক্রিনশট সিলেক্ট করুন{' '}
                            {selectedJob.require_screenshot ? '(বাধ্যতামূলক)' : '(ঐচ্ছিক)'}
                          </span>
                          <span className="text-[11px] text-slate-500 mt-1">
                            PNG, JPG বা WEBP ছবি সাপোর্টেড
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) =>
                              handleImageChange(selectedJob.id, e.target.files?.[0] || null)
                            }
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>

                    {feedback && (
                      <div
                        className={`p-3.5 rounded-xl text-xs sm:text-sm font-semibold border flex items-start gap-2.5 ${
                          feedback.type === 'success'
                            ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                            : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30'
                        }`}
                      >
                        {feedback.type === 'success' ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        )}
                        <span>{feedback.message}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submittingId === selectedJob.id}
                      className="w-full min-h-[48px] bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 disabled:pointer-events-none text-white font-bold py-3.5 px-5 rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-600/20"
                    >
                      {submittingId === selectedJob.id ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>Submit Work (কাজ জমা দিন)</span>
                    </button>
                  </form>
                </section>
              </motion.div>
            );
          })()
        ) : jobs.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-xl mx-auto text-center p-10 bg-white/95 dark:bg-slate-900 border border-indigo-200/80 dark:border-slate-800 rounded-2xl shadow-sm"
          >
            <p className="text-slate-800 dark:text-slate-300 font-semibold text-base sm:text-lg">
              আপাতত মাইক্রো জব এর কাজ নেই, সামনে আসছে...
            </p>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2">
              নতুন কাজ যোগ হলে এখানে দেখতে পাবেন।
            </p>
          </motion.div>
        ) : (
          <div className="space-y-4">
            {jobs.length > 3 && (
              <div className="relative">
                <Search className="w-4 h-4 text-indigo-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="কাজের নাম দিয়ে খুঁজুন..."
                  className="w-full bg-white/95 dark:bg-slate-900 border border-indigo-200/90 dark:border-slate-800 rounded-xl pl-10 pr-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-emerald-500 transition shadow-sm"
                />
              </div>
            )}

            {filteredJobs.length === 0 ? (
              <div className="bg-white/95 dark:bg-slate-900 border border-indigo-200/80 dark:border-slate-800 rounded-2xl p-8 text-center text-slate-500 dark:text-slate-400 text-sm">
                &quot;{searchQuery}&quot; নামে কোনো মাইক্রো জব পাওয়া যায়নি।
              </div>
            ) : (
              <div className="space-y-3">
                {filteredJobs.map((job, idx) => {
                  const meta = getJobMeta(job);
                  const doneCount = doneCounts[job.id] || 0;
                  const maxWorkers = Math.max(1, meta.max_workers || 1000);
                  const progressPct = Math.min(
                    100,
                    Math.max(doneCount > 0 ? 3 : 0, (doneCount / maxWorkers) * 100)
                  );
                  const accent = lightCardAccents[idx % lightCardAccents.length];

                  return (
                    <motion.button
                      key={job.id}
                      type="button"
                      onClick={() => handleOpenJob(job.id)}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(idx * 0.03, 0.25) }}
                      className={`w-full text-left ${accent} dark:bg-none dark:bg-slate-900 dark:hover:bg-slate-900/80 border dark:border-slate-800 dark:hover:border-emerald-500/40 rounded-2xl p-4 sm:p-5 transition cursor-pointer group block min-h-[44px] shadow-sm hover:shadow-md`}
                    >
                      {/* Title */}
                      <div className="flex items-start justify-between gap-3">
                        <h2 className="text-[15px] sm:text-base font-bold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors leading-snug">
                          {job.title}
                        </h2>
                        <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition shrink-0 mt-1" />
                      </div>

                      {/* Metadata row (unboxed inline) */}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400 font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>{meta.region}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>{meta.duration}</span>
                        </span>
                      </div>

                      {/* Progress + Reward row */}
                      <div className="mt-3.5 flex items-end justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 text-center mb-1.5 tabular-nums">
                            {doneCount} done of {maxWorkers}
                          </p>
                          <div className="h-1.5 w-full rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>

                        <div className="shrink-0 pl-2">
                          <span className="text-base sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {formatReward(job.reward_amount)}
                          </span>
                        </div>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
