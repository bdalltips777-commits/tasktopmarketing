import { supabase } from './supabase';

export interface AutoBanConfig {
  enabled: boolean;
  min_success_rate: number;
  min_reviewed_count: number;
}

export const DEFAULT_AUTO_BAN_CONFIG: AutoBanConfig = {
  enabled: true,
  min_success_rate: 33.33,
  min_reviewed_count: 5,
};

export interface UserSuccessStats {
  approvedCount: number;
  rejectedCount: number;
  pendingCount: number;
  totalReviewed: number;
  totalSubmissions: number;
  successRate: number | null;
  ratingOutOfFive: number | null;
}

export function normalizeAutoBanConfig(raw: any): AutoBanConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AUTO_BAN_CONFIG };
  }

  const rawRate = Number(raw.min_success_rate);
  const safeRate =
    !isNaN(rawRate) && rawRate >= 1 && rawRate <= 99
      ? Number(rawRate.toFixed(2))
      : DEFAULT_AUTO_BAN_CONFIG.min_success_rate;

  const rawMinReviewed = Math.floor(Number(raw.min_reviewed_count));
  const safeMinReviewed =
    !isNaN(rawMinReviewed) && rawMinReviewed >= 1 && rawMinReviewed <= 500
      ? rawMinReviewed
      : DEFAULT_AUTO_BAN_CONFIG.min_reviewed_count;

  return {
    enabled: raw.enabled !== false,
    min_success_rate: safeRate,
    min_reviewed_count: safeMinReviewed,
  };
}

export async function loadAutoBanConfig(): Promise<AutoBanConfig> {
  try {
    const { data, error } = await supabase
      .from('page_rules')
      .select('rules_text')
      .eq('page_type', 'auto_ban_settings')
      .single();

    if (!error && data?.rules_text) {
      const parsed = JSON.parse(data.rules_text);
      return normalizeAutoBanConfig(parsed);
    }
  } catch (e) {
    console.warn('Could not load auto-ban settings, using defaults:', e);
  }
  return { ...DEFAULT_AUTO_BAN_CONFIG };
}

export async function saveAutoBanConfig(
  cfg: AutoBanConfig
): Promise<{ success: boolean; error?: string }> {
  const normalized = normalizeAutoBanConfig(cfg);
  try {
    const { error } = await supabase.from('page_rules').upsert(
      {
        page_type: 'auto_ban_settings',
        rules_text: JSON.stringify(normalized),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'page_type' }
    );
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e?.message || 'Unknown error' };
  }
}

export async function fetchUserSuccessStats(userId: string): Promise<UserSuccessStats> {
  const empty: UserSuccessStats = {
    approvedCount: 0,
    rejectedCount: 0,
    pendingCount: 0,
    totalReviewed: 0,
    totalSubmissions: 0,
    successRate: null,
    ratingOutOfFive: null,
  };

  if (!userId) return empty;

  try {
    const getStatuses = async (table: string) => {
      const { data, error } = await supabase
        .from(table)
        .select('status')
        .eq('user_id', userId);
      if (error || !Array.isArray(data)) return [];
      return data;
    };

    const [s1, s2, s3] = await Promise.all([
      getStatuses('submissions'),
      getStatuses('micro_job_submissions'),
      getStatuses('daily_job_submissions'),
    ]);

    const allSubs = [...s1, ...s2, ...s3];
    const approvedCount = allSubs.filter((s) => s.status === 'Approved').length;
    const rejectedCount = allSubs.filter((s) => s.status === 'Rejected').length;
    const pendingCount = allSubs.filter((s) => s.status === 'Pending' || !s.status).length;
    const totalReviewed = approvedCount + rejectedCount;
    const totalSubmissions = allSubs.length;

    const successRate =
      totalReviewed > 0 ? Number(((approvedCount / totalReviewed) * 100).toFixed(1)) : null;
    const ratingOutOfFive =
      successRate !== null ? Number(((successRate / 100) * 5).toFixed(1)) : null;

    return {
      approvedCount,
      rejectedCount,
      pendingCount,
      totalReviewed,
      totalSubmissions,
      successRate,
      ratingOutOfFive,
    };
  } catch (err) {
    console.error('Error fetching user success stats:', err);
    return empty;
  }
}
