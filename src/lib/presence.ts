import { supabase } from './supabase';

// Online if seen within the last 2 minutes (heartbeat runs every 60s)
export const ONLINE_THRESHOLD_MS = 2 * 60 * 1000;

// Recent activity window: show minutes offline up to 1 hour, then hide
export const RECENT_ACTIVITY_WINDOW_MS = 60 * 60 * 1000;

export const PRESENCE_HEARTBEAT_INTERVAL_MS = 60 * 1000;
const MIN_HEARTBEAT_GAP_MS = 15 * 1000;

export type PresenceStatus = 'online' | 'recent' | 'offline';

export interface UserPresenceInfo {
  status: PresenceStatus;
  label: string | null;
  diffMs: number;
}

export function getUserPresence(
  lastSeenAt: string | null | undefined,
  nowMs: number = Date.now()
): UserPresenceInfo {
  if (!lastSeenAt) {
    return { status: 'offline', label: null, diffMs: Number.POSITIVE_INFINITY };
  }

  const seenMs = new Date(lastSeenAt).getTime();
  if (!Number.isFinite(seenMs)) {
    return { status: 'offline', label: null, diffMs: Number.POSITIVE_INFINITY };
  }

  const diffMs = Math.max(0, nowMs - seenMs);

  if (diffMs <= ONLINE_THRESHOLD_MS) {
    return { status: 'online', label: null, diffMs };
  }

  if (diffMs <= RECENT_ACTIVITY_WINDOW_MS) {
    const mins = Math.max(1, Math.min(59, Math.floor(diffMs / 60000)));
    return { status: 'recent', label: `${mins}m`, diffMs };
  }

  return { status: 'offline', label: null, diffMs };
}

let columnMissingDetected = false;
let rpcMissingDetected = false;
let lastPingAtMs = 0;

export async function sendPresenceHeartbeat(userId: string, force = false): Promise<void> {
  if (!userId || columnMissingDetected) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const now = Date.now();
  if (!force && now - lastPingAtMs < MIN_HEARTBEAT_GAP_MS) {
    return;
  }
  lastPingAtMs = now;

  // Prefer the RLS-safe SECURITY DEFINER RPC when available
  if (!rpcMissingDetected) {
    try {
      const { error: rpcErr } = await supabase.rpc('update_my_last_seen');
      if (!rpcErr) {
        return;
      }
      const msg = String(rpcErr.message || '').toLowerCase();
      if (
        rpcErr.code === 'PGRST202' ||
        rpcErr.code === '42883' ||
        msg.includes('update_my_last_seen')
      ) {
        rpcMissingDetected = true;
      }
    } catch {
      rpcMissingDetected = true;
    }
  }

  // Fallback to direct update on public.profiles
  try {
    const { error } = await supabase
      .from('profiles')
      .update({ last_seen_at: new Date().toISOString() })
      .eq('id', userId);

    if (error) {
      const msg = String(error.message || '').toLowerCase();
      if (
        error.code === '42703' ||
        error.code === 'PGRST204' ||
        msg.includes('last_seen_at')
      ) {
        columnMissingDetected = true;
      }
    }
  } catch {
    // Non-fatal background heartbeat
  }
}
