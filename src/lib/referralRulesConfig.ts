import { supabase } from './supabase';

export type ReferralTaskType = 'gmail' | 'facebook' | 'instagram' | 'micro_job' | 'daily_job';

export interface ReferralRulesConfig {
  activation_condition_enabled: boolean;
  required_approved_count: number;
  allowed_activation_tasks: ReferralTaskType[];
  expire_condition_enabled: boolean;
  max_rejected_count: number;
  allowed_expire_tasks: ReferralTaskType[];
  // Legacy compatibility fields synced on save
  required_gmail_count: number;
  gmail_only: boolean;
}

export interface ReferralTaskOption {
  key: ReferralTaskType;
  label: string;
  shortLabel: string;
}

export const REFERRAL_TASK_OPTIONS: ReferralTaskOption[] = [
  { key: 'gmail', label: 'Gmail (জিমেইল)', shortLabel: 'Gmail' },
  { key: 'facebook', label: 'Facebook (ফেসবুক)', shortLabel: 'FB' },
  { key: 'instagram', label: 'Instagram (ইনস্টাগ্রাম)', shortLabel: 'IG' },
  { key: 'micro_job', label: 'Micro Job (মাইক্রো জব)', shortLabel: 'Micro' },
  { key: 'daily_job', label: 'Daily Job (ডেইলি জব)', shortLabel: 'Daily' },
];

const VALID_TASK_SET = new Set<ReferralTaskType>([
  'gmail',
  'facebook',
  'instagram',
  'micro_job',
  'daily_job',
]);

export const DEFAULT_REFERRAL_RULES_CONFIG: ReferralRulesConfig = {
  activation_condition_enabled: true,
  required_approved_count: 1,
  allowed_activation_tasks: ['gmail'],
  expire_condition_enabled: false,
  max_rejected_count: 3,
  allowed_expire_tasks: ['gmail'],
  required_gmail_count: 1,
  gmail_only: true,
};

function sanitizeTaskList(rawList: unknown, fallback: ReferralTaskType[]): ReferralTaskType[] {
  if (!Array.isArray(rawList)) return [...fallback];
  const unique = new Set<ReferralTaskType>();
  for (const item of rawList) {
    const normalized = String(item || '').trim().toLowerCase() as ReferralTaskType;
    if (VALID_TASK_SET.has(normalized)) {
      unique.add(normalized);
    }
  }
  return unique.size > 0 ? Array.from(unique) : [...fallback];
}

export function normalizeReferralRulesConfig(raw: any): ReferralRulesConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_REFERRAL_RULES_CONFIG };
  }

  const reqApproved = Math.max(
    1,
    Math.floor(Number(raw.required_approved_count ?? raw.required_gmail_count ?? 1) || 1)
  );
  const maxRejected = Math.max(
    1,
    Math.floor(Number(raw.max_rejected_count ?? 3) || 3)
  );

  const activationTasks = sanitizeTaskList(
    raw.allowed_activation_tasks,
    raw.gmail_only === false
      ? ['gmail', 'facebook', 'instagram', 'micro_job', 'daily_job']
      : ['gmail']
  );

  const expireTasks = sanitizeTaskList(raw.allowed_expire_tasks, ['gmail']);

  return {
    activation_condition_enabled: raw.activation_condition_enabled !== false,
    required_approved_count: reqApproved,
    allowed_activation_tasks: activationTasks,
    expire_condition_enabled: Boolean(raw.expire_condition_enabled),
    max_rejected_count: maxRejected,
    allowed_expire_tasks: expireTasks,
    required_gmail_count: reqApproved,
    gmail_only: activationTasks.length === 1 && activationTasks[0] === 'gmail',
  };
}

export function resolveSubmissionReferralTaskType(
  tableSource?: string | null,
  rawType?: string | null
): ReferralTaskType | null {
  const tbl = String(tableSource || '').trim().toLowerCase();
  if (tbl === 'micro_job_submissions') return 'micro_job';
  if (tbl === 'daily_job_submissions') return 'daily_job';

  const t = String(rawType || '').trim().toLowerCase();
  if (t === 'gmail') return 'gmail';
  if (t === 'facebook' || t === 'fb') return 'facebook';
  if (t === 'instagram' || t === 'ig') return 'instagram';
  if (t === 'micro_job' || t === 'microjob' || t === 'micro') return 'micro_job';
  if (t === 'daily_job' || t === 'dailyjob' || t === 'daily') return 'daily_job';
  return null;
}

export async function loadReferralRulesConfig(): Promise<ReferralRulesConfig> {
  try {
    const [{ data: ruleRow }, { data: sysRow }] = await Promise.all([
      supabase
        .from('page_rules')
        .select('rules_text')
        .eq('page_type', 'referral_settings')
        .maybeSingle(),
      supabase
        .from('system_settings')
        .select('referral_required_gmail_count')
        .eq('id', 1)
        .maybeSingle(),
    ]);

    if (ruleRow?.rules_text) {
      const parsed = JSON.parse(ruleRow.rules_text);
      return normalizeReferralRulesConfig(parsed);
    }

    if (sysRow?.referral_required_gmail_count) {
      return normalizeReferralRulesConfig({
        required_approved_count: Number(sysRow.referral_required_gmail_count),
      });
    }
  } catch {
    // Fall back safely to default rules
  }

  return { ...DEFAULT_REFERRAL_RULES_CONFIG };
}

export async function saveReferralRulesConfig(
  cfg: ReferralRulesConfig
): Promise<{ success: boolean; error?: string; normalized: ReferralRulesConfig }> {
  const normalized = normalizeReferralRulesConfig(cfg);
  try {
    const { error } = await supabase.from('page_rules').upsert(
      {
        page_type: 'referral_settings',
        rules_text: JSON.stringify(normalized),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'page_type' }
    );

    if (error) {
      return { success: false, error: error.message, normalized };
    }

    // Best-effort sync of legacy system_settings column (ignore if column missing)
    try {
      await supabase
        .from('system_settings')
        .update({ referral_required_gmail_count: normalized.required_approved_count })
        .eq('id', 1);
    } catch {
      // Ignore legacy sync failure
    }

    return { success: true, normalized };
  } catch (e: any) {
    return { success: false, error: e?.message || 'Failed to save referral rules', normalized };
  }
}

export async function countUserQualifyingSubmissions(
  userId: string,
  allowedTasks: ReferralTaskType[],
  status: 'approved' | 'rejected'
): Promise<number> {
  if (!userId || !allowedTasks || allowedTasks.length === 0) return 0;

  const taskSet = new Set(allowedTasks);
  const subTypes: string[] = [];
  if (taskSet.has('gmail')) subTypes.push('gmail');
  if (taskSet.has('facebook')) subTypes.push('facebook');
  if (taskSet.has('instagram')) subTypes.push('instagram');

  const queries: Array<PromiseLike<number>> = [];

  if (subTypes.length > 0) {
    queries.push(
      supabase
        .from('submissions')
        .select('type', { count: 'exact' })
        .eq('user_id', userId)
        .ilike('status', status)
        .then(({ data, error }) => {
          if (error || !data) return 0;
          return data.filter((row: any) => {
            const t = resolveSubmissionReferralTaskType('submissions', row.type);
            return Boolean(t && taskSet.has(t));
          }).length;
        })
    );
  }

  if (taskSet.has('micro_job')) {
    queries.push(
      supabase
        .from('micro_job_submissions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .ilike('status', status)
        .then(({ count, error }) => (error ? 0 : Number(count || 0)))
    );
  }

  if (taskSet.has('daily_job')) {
    queries.push(
      supabase
        .from('daily_job_submissions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .ilike('status', status)
        .then(({ count, error }) => (error ? 0 : Number(count || 0)))
    );
  }

  const results = await Promise.all(queries);
  return results.reduce((sum, n) => sum + Number(n || 0), 0);
}
