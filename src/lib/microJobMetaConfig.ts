import { supabase } from './supabase';

export interface MicroJobMeta {
  instructions: string;
  region: string;
  duration: string;
  max_workers: number;
  poster_id?: string;
  poster_name?: string;
  total_budget?: number;
}

export const DEFAULT_MICRO_JOB_META: MicroJobMeta = {
  instructions: '',
  region: 'International',
  duration: '1 day',
  max_workers: 1000,
};

const PAGE_TYPE_KEY = 'micro_job_meta_map';
const EMBED_MARKER = '[JOB_META:';

export function normalizeMicroJobMeta(raw: any): MicroJobMeta {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_MICRO_JOB_META };
  }

  const parsedMax = Math.floor(Number(raw.max_workers));
  const safeMax =
    !isNaN(parsedMax) && parsedMax >= 1 && parsedMax <= 1000000
      ? parsedMax
      : DEFAULT_MICRO_JOB_META.max_workers;

  const region =
    typeof raw.region === 'string' && raw.region.trim()
      ? raw.region.trim()
      : DEFAULT_MICRO_JOB_META.region;

  const duration =
    typeof raw.duration === 'string' && raw.duration.trim()
      ? raw.duration.trim()
      : DEFAULT_MICRO_JOB_META.duration;

  const instructions =
    typeof raw.instructions === 'string' ? raw.instructions.trim() : '';

  const result: MicroJobMeta = {
    instructions,
    region,
    duration,
    max_workers: safeMax,
  };

  if (typeof raw.poster_id === 'string' && raw.poster_id.trim()) {
    result.poster_id = raw.poster_id.trim();
  }
  if (typeof raw.poster_name === 'string' && raw.poster_name.trim()) {
    result.poster_name = raw.poster_name.trim();
  }
  const budget = Number(raw.total_budget);
  if (!isNaN(budget) && budget > 0) {
    result.total_budget = Number(budget.toFixed(2));
  }

  return result;
}

export function parseEmbeddedJobMeta(rawDescription: string): {
  cleanDescription: string;
  embeddedMeta: Partial<MicroJobMeta> | null;
} {
  if (!rawDescription || typeof rawDescription !== 'string') {
    return { cleanDescription: '', embeddedMeta: null };
  }

  const markerIdx = rawDescription.lastIndexOf(EMBED_MARKER);
  if (markerIdx === -1) {
    return { cleanDescription: rawDescription, embeddedMeta: null };
  }

  const jsonStart = markerIdx + EMBED_MARKER.length;
  const closingBracket = rawDescription.lastIndexOf(']');
  if (closingBracket <= jsonStart) {
    return { cleanDescription: rawDescription, embeddedMeta: null };
  }

  const jsonCandidate = rawDescription.slice(jsonStart, closingBracket).trim();
  try {
    const parsed = JSON.parse(jsonCandidate);
    const cleanDescription = rawDescription.slice(0, markerIdx).trimEnd();
    return {
      cleanDescription,
      embeddedMeta: parsed && typeof parsed === 'object' ? parsed : null,
    };
  } catch {
    return { cleanDescription: rawDescription, embeddedMeta: null };
  }
}

export function encodeDescriptionWithMeta(
  cleanDescription: string,
  meta: Partial<MicroJobMeta>
): string {
  const stripped = parseEmbeddedJobMeta(cleanDescription).cleanDescription.trim();
  const compactMeta: Record<string, any> = {};
  if (meta.max_workers) compactMeta.max_workers = Math.max(1, Math.floor(Number(meta.max_workers)));
  if (meta.instructions?.trim()) compactMeta.instructions = meta.instructions.trim();
  if (meta.region?.trim()) compactMeta.region = meta.region.trim();
  if (meta.duration?.trim()) compactMeta.duration = meta.duration.trim();
  if (meta.poster_id?.trim()) compactMeta.poster_id = meta.poster_id.trim();
  if (meta.poster_name?.trim()) compactMeta.poster_name = meta.poster_name.trim();
  if (meta.total_budget && Number(meta.total_budget) > 0) {
    compactMeta.total_budget = Number(Number(meta.total_budget).toFixed(2));
  }

  return `${stripped}\n\n${EMBED_MARKER}${JSON.stringify(compactMeta)}]`;
}

export function resolveJobDetails(
  job: any,
  metaMap?: Record<string, MicroJobMeta>
): { cleanDescription: string; meta: MicroJobMeta } {
  const { cleanDescription, embeddedMeta } = parseEmbeddedJobMeta(job?.description || '');
  const stored = metaMap?.[job?.id];

  const merged = normalizeMicroJobMeta({
    ...DEFAULT_MICRO_JOB_META,
    ...(embeddedMeta || {}),
    ...(stored || {}),
    ...(job?.instructions ? { instructions: job.instructions } : {}),
    ...(job?.region ? { region: job.region } : {}),
    ...(job?.duration ? { duration: job.duration } : {}),
    ...(Number(job?.max_workers) > 0 ? { max_workers: Number(job.max_workers) } : {}),
    ...(job?.poster_id ? { poster_id: job.poster_id } : {}),
    ...(job?.poster_name ? { poster_name: job.poster_name } : {}),
  });

  return {
    cleanDescription,
    meta: merged,
  };
}

export async function loadMicroJobMetaMap(): Promise<Record<string, MicroJobMeta>> {
  try {
    const { data, error } = await supabase
      .from('page_rules')
      .select('rules_text')
      .eq('page_type', PAGE_TYPE_KEY)
      .maybeSingle();

    if (!error && data?.rules_text) {
      const parsed = JSON.parse(data.rules_text);
      if (parsed && typeof parsed === 'object') {
        const result: Record<string, MicroJobMeta> = {};
        Object.entries(parsed).forEach(([jobId, meta]) => {
          result[jobId] = normalizeMicroJobMeta(meta);
        });
        return result;
      }
    }
  } catch (e) {
    console.warn('Could not load micro job meta map:', e);
  }
  return {};
}

export async function saveMicroJobMeta(
  jobId: string,
  meta: Partial<MicroJobMeta>,
  existingMap?: Record<string, MicroJobMeta>
): Promise<{ success: boolean; map: Record<string, MicroJobMeta>; error?: string }> {
  const currentMap = existingMap ? { ...existingMap } : await loadMicroJobMetaMap();
  const nextMeta = normalizeMicroJobMeta({
    ...(currentMap[jobId] || DEFAULT_MICRO_JOB_META),
    ...meta,
  });
  currentMap[jobId] = nextMeta;

  try {
    const { error } = await supabase.from('page_rules').upsert(
      {
        page_type: PAGE_TYPE_KEY,
        rules_text: JSON.stringify(currentMap),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'page_type' }
    );
    if (error) {
      return { success: false, map: currentMap, error: error.message };
    }
    return { success: true, map: currentMap };
  } catch (e: any) {
    return { success: false, map: currentMap, error: e?.message || 'Unknown error' };
  }
}

export async function deleteMicroJobMeta(
  jobId: string,
  existingMap?: Record<string, MicroJobMeta>
): Promise<Record<string, MicroJobMeta>> {
  const currentMap = existingMap ? { ...existingMap } : await loadMicroJobMetaMap();
  if (!(jobId in currentMap)) return currentMap;
  delete currentMap[jobId];

  try {
    await supabase.from('page_rules').upsert(
      {
        page_type: PAGE_TYPE_KEY,
        rules_text: JSON.stringify(currentMap),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'page_type' }
    );
  } catch (e) {
    console.warn('Failed to cleanup micro job meta:', e);
  }
  return currentMap;
}
