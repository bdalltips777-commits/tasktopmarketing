import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, Loader2, Send, History, Image as ImageIcon, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { motion } from 'motion/react';
import { sendTelegramMessage } from '../lib/telegram';
import { compressAndConvertToBase64 } from '../lib/imageUtils';

export default function DailyJob() {
  const { user, profile } = useAuth();
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [proofImages, setProofImages] = useState<Record<string, string | null>>({});
  const [submissionFeedback, setSubmissionFeedback] = useState<Record<string, { type: 'success' | 'error', message: string }>>({});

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
      const { data: submittedData } = await supabase
        .from('daily_job_submissions')
        .select('job_id')
        .eq('user_id', activeUserId);

      const submittedJobIds = submittedData?.map(s => s.job_id) || [];

      const { data, error } = await supabase
        .from('daily_jobs')
        .select('*')
        .order('created_at', { ascending: false });

      if (data && !error) {
        const availableJobs = data.filter(job => job.status !== false && !submittedJobIds.includes(job.id));
        setJobs(availableJobs);
      }
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
    }
  };

  const handleImageChange = async (jobId: string, file: File | null) => {
    if (!file) {
      setProofImages(prev => ({ ...prev, [jobId]: null }));
      return;
    }
    try {
      const base64 = await compressAndConvertToBase64(file);
      setProofImages(prev => ({ ...prev, [jobId]: base64 }));
    } catch (err) {
      console.warn('Error compressing image:', err);
      alert('Error loading image file.');
    }
  };

  const handleSubmitProof = async (e: React.FormEvent, job: any) => {
    e.preventDefault();
    const activeUserId = profile?.id || user?.id;
    if (!activeUserId) {
      alert('আপনার ইউজার অ্যাকাউন্ট রিফ্রেশ করে আবার চেষ্টা করুন বা পুনরায় লগইন করুন।');
      return;
    }
    
    const jobId = job.id;
    const form = e.target as HTMLFormElement;
    const proofInput = form.elements.namedItem('proof') as HTMLInputElement;
    const proofText = proofInput?.value || '';
    const proofImage = proofImages[jobId] || null;

    if (!proofText.trim()) {
      alert('অনুগ্রহ করে প্রমাণের বিবরণ (Proof details) বক্সে লিখুন।');
      return;
    }

    if (job.require_screenshot && !proofImage) {
      alert('এডমিন এই কাজের জন্য স্ক্রিনশট চাওয়া বাধ্যতামূলক করেছেন। অনুগ্রহ করে স্ক্রিনশট আপলোড করুন।');
      return;
    }

    setSubmittingId(jobId);
    setSubmissionFeedback(prev => ({ ...prev, [jobId]: { type: 'success', message: '' } }));

    try {
      // Step 1: Ensure user profile exists in profiles table
      try {
        const { data: profileCheck } = await supabase.from('profiles').select('id').eq('id', activeUserId).maybeSingle();
        if (!profileCheck) {
          await supabase.from('profiles').upsert([{
            id: activeUserId,
            email: user?.email || profile?.email || `${activeUserId}@tasktop.app`,
            full_name: profile?.fullName || user?.email?.split('@')[0] || 'User',
            role: 'user',
            wallet_balance: 0,
            referral_code: Math.random().toString(36).substring(2, 8).toUpperCase(),
          }], { onConflict: 'id', ignoreDuplicates: true });
        }
      } catch (pErr) {
        console.warn('Profile sync notice:', pErr);
      }

      // Step 2: Prepare insert data
      let insertData: any = {
        user_id: activeUserId,
        job_id: jobId,
        proof_text: proofText,
        status: 'Pending'
      };

      if (proofImage) {
        insertData.proof_image = proofImage;
      }

      let { error } = await supabase.from('daily_job_submissions').insert(insertData);

      if (error) {
        console.warn('Daily job submission initial insert notice:', error);
        const errStr = (error.message || '').toLowerCase();

        // 1. Check for duplicate submission
        if (errStr.includes('unique') || errStr.includes('duplicate') || error.code === '23505') {
          throw new Error('আপনি ইতিমধ্যেই এই কাজের প্রমাণ জমা দিয়েছেন! (Already submitted proof for this job)');
        }

        // 2. Fallback retry if proof_image column or payload failed
        if (proofImage) {
          const imageTag = proofImage.length < 500000 
            ? `\n\n[Screenshot Data: ${proofImage}]` 
            : `\n\n[Screenshot Attached]`;
          const fallbackData = {
            user_id: activeUserId,
            job_id: jobId,
            proof_text: `${proofText}${imageTag}`,
            status: 'Pending'
          };
          let { error: retryError } = await supabase.from('daily_job_submissions').insert(fallbackData);
          if (retryError) {
            const retryStr = (retryError.message || '').toLowerCase();
            if (retryStr.includes('unique') || retryStr.includes('duplicate') || retryError.code === '23505') {
              throw new Error('আপনি ইতিমধ্যেই এই কাজের প্রমাণ জমা দিয়েছেন! (Already submitted proof for this job)');
            }
            throw retryError;
          }
        } else {
          throw error;
        }
      }
      
      const message = `🚨 <b>New Work Submitted!</b>\n📂 <b>Category:</b> Daily Job\n👤 <b>User:</b> ${user?.email || activeUserId}\n📝 <b>Job Title:</b> ${job.title}\n🔗 <b>Proof:</b> ${proofText}${proofImage ? '\n📸 <b>Screenshot Included!</b>' : ''}`;
      sendTelegramMessage(message, 'work_daily_job');

      setSubmissionFeedback(prev => ({ 
        ...prev, 
        [jobId]: { type: 'success', message: 'প্রমাণ জমা দেওয়া সফল হয়েছে! (Proof submitted successfully!)' } 
      }));
      form.reset();
      setProofImages(prev => ({ ...prev, [jobId]: null }));

      setTimeout(() => {
        fetchJobs(); // refresh list to hide the submitted job
      }, 1500);

    } catch (e: any) {
      console.warn('Daily job submission error:', e?.message || e, JSON.stringify(e));
      let errMsg = e?.message || 'Submission failed';
      if (errMsg.includes('unique constraint') || errMsg.includes('duplicate key') || errMsg.includes('daily_job_submissions_pkey') || errMsg.includes('daily_job_submissions_job_id_user_id_key')) {
        errMsg = 'আপনি ইতিমধ্যেই এই কাজের প্রমাণ জমা দিয়েছেন! (Already submitted proof for this job)';
      } else if (errMsg.includes('relation "public.daily_job_submissions" does not exist') || e?.code === '42P01') {
        errMsg = 'Supabase-এ daily_job_submissions টেবিল পাওয়া যায়নি। অনুগ্রহ করে Supabase SQL Editor এ SUPABASE_DAILY_JOBS.sql ফাইলটির কোড পেস্ট করে Run করুন।';
      } else if (errMsg.includes('schema cache') || e?.code === 'PGRST204') {
        errMsg = 'Database schema cache is stale. Please go to Supabase SQL Editor and run: NOTIFY pgrst, \'reload schema\';';
      } else if (errMsg.includes('row-level security') || errMsg.includes('rls')) {
        errMsg = 'Session expired or permission denied. Please log out and log back in.';
      }
      setSubmissionFeedback(prev => ({ 
        ...prev, 
        [jobId]: { type: 'error', message: errMsg } 
      }));
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-transparent dark:bg-slate-950 font-sans text-slate-900 dark:text-slate-100 pb-20 relative transition-colors duration-200">
      <div className="absolute top-0 left-0 w-full h-64 bg-gradient-to-b from-amber-100/75 via-fuchsia-50/35 to-transparent dark:from-slate-900 dark:via-transparent dark:to-transparent -z-10"></div>
      
      <header className="sticky top-0 z-10 backdrop-blur-md bg-white/85 dark:bg-slate-950/70 border-b border-amber-200/80 dark:border-slate-900">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3.5 sm:py-4 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <Link to="/" className="p-2.5 sm:p-3 bg-amber-50 dark:bg-slate-900 hover:bg-amber-100 dark:hover:bg-slate-800 border border-amber-200 dark:border-slate-800 rounded-2xl shadow-sm transition shrink-0"><ArrowLeft className="w-5 h-5 text-amber-800 dark:text-slate-300" /></Link>
            <h1 className="text-base sm:text-xl font-black text-slate-900 dark:text-white truncate">Daily Jobs (ডেইলি জব)</h1>
          </div>
          <Link 
            to="/history?filter=daily_job" 
            className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 bg-amber-100/80 hover:bg-amber-200/80 dark:bg-amber-500/10 dark:hover:bg-amber-500/20 text-amber-800 dark:text-amber-400 border border-amber-300 dark:border-amber-500/25 rounded-xl text-[11px] sm:text-xs font-bold transition shrink-0 whitespace-nowrap"
          >
            <History className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">হিস্টোরি</span>
            <span className="hidden sm:inline">হিস্টোরি (History)</span>
          </Link>
        </div>
      </header>

      <div className="w-full min-w-0 px-3 sm:px-6 lg:px-8 py-6 max-w-7xl mx-auto">
        {loading ? (
          <div className="flex justify-center p-12">
            <Loader2 className="w-8 h-8 animate-spin text-amber-600 dark:text-amber-500" />
          </div>
        ) : jobs.length === 0 ? (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-xl mx-auto text-center p-8 sm:p-12 bg-gradient-to-br from-amber-50/80 via-white to-fuchsia-50/70 dark:bg-none dark:bg-slate-900 border border-amber-200/90 dark:border-slate-850 rounded-[2rem] shadow-lg dark:shadow-xl"
          >
            <p className="text-slate-700 dark:text-slate-400 font-semibold text-base sm:text-lg break-words">আপাতত ডেইলি জব এর কাজ নেই, সামনে আসছে...</p>
          </motion.div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 sm:gap-6 items-start min-w-0">
          {jobs.map((job, idx) => (
            <motion.div 
              key={job.id} 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className="w-full min-w-0 overflow-hidden bg-gradient-to-br from-amber-50/75 via-white to-fuchsia-50/55 dark:bg-none dark:bg-slate-900 border border-amber-200/90 dark:border-slate-800 rounded-[2rem] p-4 sm:p-6 shadow-lg shadow-amber-900/5 dark:shadow-xl flex flex-col justify-between h-full"
            >
              <div className="flex items-start justify-between gap-3 sm:gap-4 border-b border-slate-200 dark:border-slate-800 pb-4 mb-4 min-w-0">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white break-words [overflow-wrap:anywhere]">{job.title}</h2>
                    {job.require_screenshot && (
                      <span className="px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 max-w-full break-words">
                        📸 স্ক্রিনশট দেওয়া বাধ্যতামূলক
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-400 whitespace-pre-wrap leading-relaxed break-words [overflow-wrap:anywhere]">{job.description}</p>
                </div>
                <div className="bg-amber-500/10 border border-amber-400/40 dark:border-amber-500/20 px-3 sm:px-4 py-2 rounded-xl shrink-0">
                  <p className="text-[10px] text-amber-700 dark:text-amber-400 uppercase font-black tracking-wider mb-0.5 text-center">Reward</p>
                  <p className="text-base sm:text-lg font-bold text-amber-700 dark:text-amber-300 tabular-nums">৳{job.reward_amount}</p>
                </div>
              </div>

              <form onSubmit={(e) => handleSubmitProof(e, job)} className="space-y-4 min-w-0">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-2">
                    Submit Proof Text (প্রমাণ হিসেবে লিংক বা ইউজারনেম দিন)
                  </label>
                  <input 
                    type="text" 
                    name="proof"
                    required
                    placeholder="Enter link or text proof..." 
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-slate-200 outline-none focus:border-amber-500 transition shadow-inner"
                  />
                </div>

                {/* Screenshot Upload Field */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-400">
                      Submit Screenshot / Image (স্ক্রিনশট প্রুফ){' '}
                      {job.require_screenshot ? (
                        <span className="text-rose-600 dark:text-rose-400 font-black">* (বাধ্যতামূলক)</span>
                      ) : (
                        <span className="text-slate-500 font-normal">(ঐচ্ছিক / Optional)</span>
                      )}
                    </label>
                  </div>
                  
                  {proofImages[job.id] ? (
                    <div className="relative min-w-0 rounded-xl overflow-hidden border border-amber-400/50 dark:border-amber-500/40 bg-slate-50 dark:bg-slate-950 p-2 flex items-center gap-3">
                      <img 
                        src={proofImages[job.id]!} 
                        alt="Preview" 
                        className="h-20 w-20 object-cover rounded-lg border border-slate-200 dark:border-slate-800 shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 break-words">
                          <ImageIcon className="w-3.5 h-3.5 shrink-0" /> স্ক্রিনশট সিলেক্ট হয়েছে
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1">জমা দিতে রেডি</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleImageChange(job.id, null)}
                        className="p-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-lg transition shrink-0"
                        title="ছবি মুছে ফেলুন"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center p-4 text-center border-2 border-dashed border-slate-300 dark:border-slate-800 hover:border-amber-500/50 rounded-xl bg-slate-50 dark:bg-slate-950/50 cursor-pointer transition group">
                      <ImageIcon className="w-6 h-6 text-slate-400 dark:text-slate-500 group-hover:text-amber-600 dark:group-hover:text-amber-400 mb-1 transition shrink-0" />
                      <span className="text-xs font-bold text-slate-600 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-slate-200 break-words">
                        গ্যালারি থেকে কাজের প্রুফ স্ক্রিনশট সিলেক্ট করুন {job.require_screenshot ? '(বাধ্যতামূলক)' : '(ঐচ্ছিক)'}
                      </span>
                      <input 
                        type="file" 
                        accept="image/*"
                        onChange={(e) => handleImageChange(job.id, e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {submissionFeedback[job.id] && (
                  <div className={`p-3.5 rounded-xl text-xs font-bold border break-words [overflow-wrap:anywhere] ${
                    submissionFeedback[job.id].type === 'success' 
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' 
                      : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20'
                  }`}>
                    {submissionFeedback[job.id].message}
                  </div>
                )}

                <button 
                  type="submit" 
                  disabled={submittingId === job.id}
                  className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:pointer-events-none text-white font-bold py-3.5 px-4 rounded-xl shadow-lg hover:shadow-amber-500/20 transition flex items-center justify-center gap-2"
                >
                  {submittingId === job.id ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                  Submit Work (জমা দিন)
                </button>
              </form>
            </motion.div>
          ))}
          </div>
        )}
      </div>
    </div>
  );
}
