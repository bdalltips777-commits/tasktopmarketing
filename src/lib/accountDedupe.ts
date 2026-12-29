import { normalizeGmailAddress } from './emailUtils';
import { supabase } from './supabase';

export type SellAccountType = 'gmail' | 'facebook' | 'instagram';

export interface AccountEligibilityResult {
  allowed: boolean;
  reason: 'ok' | 'resubmit_allowed' | 'already_approved' | 'already_pending' | 'max_rejected';
  rejectedCount: number;
  message: string;
}

export const DUPLICATE_SUBMITTED_MESSAGE = 'আপনি ইতিমধ্যে এই কাজটি সাবমিট করেছেন';
export const MAX_REJECTED_MESSAGE = 'এই একাউন্টটি ইতিমধ্যে ২ বার রিজেক্ট হয়েছে, তাই আর সাবমিট করা যাবে না।';
export const FINAL_CHANCE_NOTICE = 'এই একাউন্টটি আগে ১ বার রিজেক্ট হয়েছিল—এটি আপনার দ্বিতীয় ও শেষ সুযোগ হিসেবে সাবমিট হয়েছে।';

/**
 * Produces a canonical identifier for duplicate/resubmit checks across Gmail, Facebook, and Instagram.
 * Must stay aligned with public.normalize_submission_identifier() in SUPABASE_ACCOUNT_RESUBMIT_RULES.sql.
 */
export function normalizeSellAccountIdentifier(type: SellAccountType, raw: string): string {
  const value = String(raw || '').trim();
  if (!value) return '';

  if (type === 'gmail') {
    const fixed = normalizeGmailAddress(value).toLowerCase().replace(/\s+/g, '');
    const atIndex = fixed.indexOf('@');
    if (atIndex === -1) return fixed;

    let local = fixed.slice(0, atIndex);
    let domain = fixed.slice(atIndex + 1);
    if (domain === 'googlemail.com') domain = 'gmail.com';
    if (domain === 'gmail.com') {
      const plusIdx = local.indexOf('+');
      if (plusIdx !== -1) local = local.slice(0, plusIdx);
      local = local.replace(/\./g, '');
    }
    return `${local}@${domain}`;
  }

  if (type === 'facebook') {
    const compact = value.replace(/\s+/g, '').toLowerCase();
    const idMatch = compact.match(/[?&]id=([^&]+)/);
    if (idMatch && idMatch[1]) {
      return idMatch[1].trim();
    }
    return compact;
  }

  // Instagram
  let ig = value.replace(/\s+/g, '').toLowerCase();
  ig = ig.replace(/^https?:\/\/(www\.)?instagram\.com\//, '');
  ig = ig.split('?')[0].split('/')[0];
  ig = ig.replace(/^@+/, '');
  return ig;
}

export function extractIdentifierFromCredentials(type: SellAccountType, credentialsJson: any): string {
  let creds: any = credentialsJson;
  if (typeof creds === 'string') {
    try {
      creds = JSON.parse(creds);
    } catch {
      creds = {};
    }
  }
  if (!creds || typeof creds !== 'object') return '';

  let raw = '';
  if (type === 'gmail') {
    raw = creds.email || creds.emailPhone || creds.identifier || '';
  } else if (type === 'facebook') {
    raw = creds.fbUid || creds.identifier || creds.emailPhone || '';
  } else {
    raw = creds.identifier || creds.igUid || creds.username || '';
  }
  return normalizeSellAccountIdentifier(type, String(raw || ''));
}

export function evaluateAccountCounts(
  approvedCount: number,
  pendingCount: number,
  rejectedCount: number
): AccountEligibilityResult {
  if (approvedCount > 0) {
    return {
      allowed: false,
      reason: 'already_approved',
      rejectedCount,
      message: DUPLICATE_SUBMITTED_MESSAGE,
    };
  }
  if (pendingCount > 0) {
    return {
      allowed: false,
      reason: 'already_pending',
      rejectedCount,
      message: DUPLICATE_SUBMITTED_MESSAGE,
    };
  }
  if (rejectedCount >= 2) {
    return {
      allowed: false,
      reason: 'max_rejected',
      rejectedCount,
      message: MAX_REJECTED_MESSAGE,
    };
  }
  if (rejectedCount === 1) {
    return {
      allowed: true,
      reason: 'resubmit_allowed',
      rejectedCount: 1,
      message: FINAL_CHANCE_NOTICE,
    };
  }
  return {
    allowed: true,
    reason: 'ok',
    rejectedCount: 0,
    message: '',
  };
}

/**
 * Checks global eligibility via Supabase SECURITY DEFINER RPC first (sees across all users).
 * Falls back to checking the current user's own submissions if the RPC is not yet installed.
 */
export async function checkAccountSubmissionEligibility(
  type: SellAccountType,
  rawIdentifier: string,
  userId?: string
): Promise<AccountEligibilityResult> {
  const normalizedTarget = normalizeSellAccountIdentifier(type, rawIdentifier);
  if (!normalizedTarget) {
    return { allowed: true, reason: 'ok', rejectedCount: 0, message: '' };
  }

  try {
    const { data, error } = await supabase.rpc('check_account_submission_eligibility', {
      p_type: type,
      p_identifier: rawIdentifier,
    });

    if (!error && data && typeof data === 'object' && 'allowed' in data) {
      const rejectedCount = Number((data as any).rejected_count || 0);
      const reason = String((data as any).reason || 'ok') as AccountEligibilityResult['reason'];
      return {
        allowed: Boolean((data as any).allowed),
        reason,
        rejectedCount,
        message: String((data as any).message || ''),
      };
    }
  } catch {
    // Graceful fallback below if RPC isn't installed yet
  }

  if (!userId) {
    return { allowed: true, reason: 'ok', rejectedCount: 0, message: '' };
  }

  const { data: ownRows, error: fetchError } = await supabase
    .from('submissions')
    .select('type, status, credentials_json')
    .eq('user_id', userId)
    .eq('type', type);

  if (fetchError || !ownRows) {
    return { allowed: true, reason: 'ok', rejectedCount: 0, message: '' };
  }

  let approvedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;

  for (const row of ownRows) {
    const rowId = extractIdentifierFromCredentials(type, row.credentials_json);
    if (!rowId || rowId !== normalizedTarget) continue;

    const status = String(row.status || '').trim().toLowerCase();
    if (status === 'approved' || status === 'paid' || status === 'completed') {
      approvedCount += 1;
    } else if (status === 'pending') {
      pendingCount += 1;
    } else if (status === 'rejected') {
      rejectedCount += 1;
    }
  }

  return evaluateAccountCounts(approvedCount, pendingCount, rejectedCount);
}
