import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Clock, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { formatDateTime } from '../lib/dateUtils';

export default function ActivityLog() {
  const { profile } = useAuth();
  const [activities, setActivities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile) return;

    const fetchActivities = async () => {
      setLoading(true);
      try {
        const [
          { data: submissions },
          { data: microJobs },
          { data: dailyJobs },
          { data: withdrawals }
        ] = await Promise.all([
          supabase.from('submissions').select('id, type, status, created_at, itemCategory: type').eq('user_id', profile.id).order('created_at', { ascending: false }).limit(5),
          supabase.from('micro_job_submissions').select('id, micro_jobs(title), status, created_at').eq('user_id', profile.id).order('created_at', { ascending: false }).limit(5),
          supabase.from('daily_job_submissions').select('id, daily_jobs(title), status, created_at').eq('user_id', profile.id).order('created_at', { ascending: false }).limit(5),
          supabase.from('withdrawals').select('*').eq('user_id', profile.id).order('created_at', { ascending: false }).limit(5)
        ]);

        let combined = [
          ...(submissions || []).map(s => ({
            id: s.id,
            type: s.itemCategory === 'gmail' ? 'Gmail Job' : s.itemCategory === 'facebook' ? 'Facebook Job' : s.itemCategory === 'instagram' ? 'Instagram Job' : 'Gift Code Job',
            title: `Submitted ${s.itemCategory} account`,
            status: s.status || 'pending',
            date: s.created_at,
            category: 'job'
          })),
          ...(microJobs || []).map(m => {
            const mj: any = m.micro_jobs;
            const title = (Array.isArray(mj) ? mj[0]?.title : mj?.title) || 'Micro Job';
            return {
              id: m.id,
              type: 'Micro Job',
              title: title,
              status: m.status || 'pending',
              date: m.created_at,
              category: 'job'
            };
          }),
          ...(dailyJobs || []).map(d => {
            const dj: any = d.daily_jobs;
            const title = (Array.isArray(dj) ? dj[0]?.title : dj?.title) || 'Daily Job';
            return {
              id: d.id,
              type: 'Daily Job',
              title: title,
              status: d.status || 'pending',
              date: d.created_at,
              category: 'job'
            };
          }),
          ...(withdrawals || []).map((w: any) => ({
            id: w.id,
            type: 'Withdrawal',
            title: `Withdraw via ${w.payment_method ?? w.method ?? w.gateway ?? 'Payment'}`,
            status: w.status || 'pending',
            date: w.created_at,
            category: 'withdrawal'
          }))
        ];

        // Also add the account status if they are blocked
        if (profile.isBlocked) {
            combined.push({
                id: 'status',
                type: 'Account Status',
                title: 'Account has been suspended/blocked',
                status: 'Rejected',
                date: new Date().toISOString(),
                category: 'status'
            });
        }

        combined.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        setActivities(combined.slice(0, 10));

      } catch (err) {
        console.error('Error fetching activities:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchActivities();
  }, [profile]);

  if (loading) {
    return (
      <div className="flex justify-center p-8">
        <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (activities.length === 0) {
    return (
      <div className="text-center p-8 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl">
        <p className="text-slate-500 dark:text-slate-400 text-xs">কোনো অ্যাক্টিভিটি পাওয়া যায়নি।</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {activities.map((act, index) => {
        const normalizedStatus = String(act.status || '').trim().toLowerCase();
        const isApproved = ['approved', 'paid', 'completed', 'success'].includes(normalizedStatus);
        const isRejected = normalizedStatus === 'rejected' || normalizedStatus === 'cancelled' || normalizedStatus === 'failed';

        let Icon = Clock;
        let statusColor = 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20';
        let statusTextColor = 'text-amber-600 dark:text-amber-400';
        let statusLabel = 'PENDING';

        if (isApproved) {
          Icon = CheckCircle2;
          statusColor = 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
          statusTextColor = 'text-emerald-600 dark:text-emerald-400';
          statusLabel = normalizedStatus === 'paid' ? 'PAID' : 'APPROVED';
        } else if (isRejected) {
          Icon = XCircle;
          statusColor = 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20';
          statusTextColor = 'text-rose-600 dark:text-rose-400';
          statusLabel = 'REJECTED';
        }

        if (act.category === 'status') {
          Icon = AlertTriangle;
          statusColor = 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20';
        }

        return (
          <div key={`${act.id}-${index}`} className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 rounded-[1.5rem] shadow-sm flex items-start gap-4">
            <div className={`p-2 rounded-xl border ${statusColor}`}>
              <Icon className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="flex justify-between items-start mb-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">{act.type}</span>
                <span className="text-[10px] text-slate-500 font-mono font-medium">{formatDateTime(act.date)}</span>
              </div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{act.title}</p>
              {act.category !== 'status' && (
                <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                  STATUS: <span className={statusTextColor}>{statusLabel}</span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
