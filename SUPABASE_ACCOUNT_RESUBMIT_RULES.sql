-- ============================================================================
-- Task Top Marketing — Gmail / Facebook / Instagram Duplicate & Resubmit Rules
-- Run this script in Supabase Dashboard -> SQL Editor -> New Query
--
-- Exact Rules enforced globally across ALL users (and protected against race conditions):
-- 1. If an account (gmail / facebook / instagram) is APPROVED once ->
--    NEVER allowed to submit again!
--    Error: 'আপনি ইতিমধ্যে এই কাজটি সাবমিট করেছেন'
-- 2. If an account is currently PENDING ->
--    Cannot submit duplicate while under review!
--    Error: 'আপনি ইতিমধ্যে এই কাজটি সাবমিট করেছেন'
-- 3. If an account is REJECTED:
--    - 1st rejection -> Allowed to resubmit ONE more time (2nd & final chance).
--    - 2nd rejection (rejected_count >= 2) -> NEVER allowed to submit again!
--      Error: 'এই একাউন্টটি ইতিমধ্যে ২ বার রিজেক্ট হয়েছে, তাই আর সাবমিট করা যাবে না।'
-- ============================================================================

-- 1. Normalize raw identifier for Gmail, Facebook, and Instagram
CREATE OR REPLACE FUNCTION public.normalize_sell_identifier(
  p_type TEXT,
  p_raw TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_type TEXT := LOWER(TRIM(COALESCE(p_type, '')));
  v_val TEXT := LOWER(REGEXP_REPLACE(TRIM(COALESCE(p_raw, '')), '\s+', '', 'g'));
  v_local TEXT;
  v_domain TEXT;
  v_at_pos INTEGER;
  v_plus_pos INTEGER;
  v_fb_id TEXT;
BEGIN
  IF v_val = '' THEN
    RETURN '';
  END IF;

  IF v_type = 'gmail' THEN
    -- Fix very common domain typos on the DB side too (gamil/gmai/gmial/gnail/googlemail)
    v_at_pos := POSITION('@' IN v_val);
    IF v_at_pos > 1 THEN
      v_local := SUBSTRING(v_val FROM 1 FOR v_at_pos - 1);
      v_domain := SUBSTRING(v_val FROM v_at_pos + 1);
      v_domain := REGEXP_REPLACE(v_domain, '\.{2,}', '.', 'g');
      v_domain := REGEXP_REPLACE(v_domain, '\.+$', '');

      IF v_domain IN ('googlemail.com', 'gamil.com', 'gmial.com', 'gmai.com', 'gmil.com', 'gmal.com', 'gnail.com', 'gmail.con', 'gmail.co', 'gmail.cm', 'gmail.om', 'gmailcom') THEN
        v_domain := 'gmail.com';
      END IF;

      IF v_domain = 'gmail.com' THEN
        -- Strip +alias and ignore dots before @gmail.com (same Google inbox)
        v_plus_pos := POSITION('+' IN v_local);
        IF v_plus_pos > 1 THEN
          v_local := SUBSTRING(v_local FROM 1 FOR v_plus_pos - 1);
        END IF;
        v_local := REPLACE(v_local, '.', '');
      END IF;

      RETURN v_local || '@' || v_domain;
    END IF;
    RETURN v_val;
  END IF;

  IF v_type = 'facebook' THEN
    v_fb_id := SUBSTRING(v_val FROM '[?&]id=([^&]+)');
    IF v_fb_id IS NOT NULL AND v_fb_id <> '' THEN
      RETURN v_fb_id;
    END IF;
    RETURN v_val;
  END IF;

  IF v_type = 'instagram' THEN
    v_val := REGEXP_REPLACE(v_val, '^https?://(www\.)?instagram\.com/', '');
    v_val := SPLIT_PART(SPLIT_PART(v_val, '?', 1), '/', 1);
    v_val := REGEXP_REPLACE(v_val, '^@+', '');
    RETURN v_val;
  END IF;

  RETURN v_val;
END;
$$;

-- 2. Extract and normalize identifier from submissions.credentials_json
CREATE OR REPLACE FUNCTION public.extract_submission_identifier(
  p_type TEXT,
  p_credentials JSONB
)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_type TEXT := LOWER(TRIM(COALESCE(p_type, '')));
  v_raw TEXT := '';
BEGIN
  IF p_credentials IS NULL OR jsonb_typeof(p_credentials) <> 'object' THEN
    RETURN '';
  END IF;

  IF v_type = 'gmail' THEN
    v_raw := COALESCE(
      NULLIF(TRIM(p_credentials->>'email'), ''),
      NULLIF(TRIM(p_credentials->>'emailPhone'), ''),
      NULLIF(TRIM(p_credentials->>'identifier'), ''),
      ''
    );
  ELSIF v_type = 'facebook' THEN
    v_raw := COALESCE(
      NULLIF(TRIM(p_credentials->>'fbUid'), ''),
      NULLIF(TRIM(p_credentials->>'identifier'), ''),
      NULLIF(TRIM(p_credentials->>'emailPhone'), ''),
      ''
    );
  ELSIF v_type = 'instagram' THEN
    v_raw := COALESCE(
      NULLIF(TRIM(p_credentials->>'identifier'), ''),
      NULLIF(TRIM(p_credentials->>'igUid'), ''),
      NULLIF(TRIM(p_credentials->>'username'), ''),
      ''
    );
  END IF;

  RETURN public.normalize_sell_identifier(v_type, v_raw);
END;
$$;

-- 3. Global RPC for the frontend to check eligibility (does NOT expose any other user's private info)
CREATE OR REPLACE FUNCTION public.check_account_submission_eligibility(
  p_type TEXT,
  p_identifier TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_type TEXT := LOWER(TRIM(COALESCE(p_type, '')));
  v_norm_id TEXT;
  v_approved INTEGER := 0;
  v_pending INTEGER := 0;
  v_rejected INTEGER := 0;
BEGIN
  IF v_type NOT IN ('gmail', 'facebook', 'instagram') THEN
    RETURN jsonb_build_object(
      'allowed', true,
      'reason', 'ok',
      'rejected_count', 0,
      'message', ''
    );
  END IF;

  v_norm_id := public.normalize_sell_identifier(v_type, p_identifier);
  IF v_norm_id = '' THEN
    RETURN jsonb_build_object(
      'allowed', true,
      'reason', 'ok',
      'rejected_count', 0,
      'message', ''
    );
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(status, ''))) IN ('approved', 'paid', 'completed')),
    COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(status, ''))) = 'pending'),
    COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(status, ''))) = 'rejected')
  INTO v_approved, v_pending, v_rejected
  FROM public.submissions
  WHERE LOWER(TRIM(COALESCE(type, ''))) = v_type
    AND public.extract_submission_identifier(type, credentials_json) = v_norm_id;

  IF v_approved > 0 THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'already_approved',
      'rejected_count', v_rejected,
      'message', 'আপনি ইতিমধ্যে এই কাজটি সাবমিট করেছেন'
    );
  END IF;

  IF v_pending > 0 THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'already_pending',
      'rejected_count', v_rejected,
      'message', 'আপনি ইতিমধ্যে এই কাজটি সাবমিট করেছেন'
    );
  END IF;

  IF v_rejected >= 2 THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'max_rejected',
      'rejected_count', v_rejected,
      'message', 'এই একাউন্টটি ইতিমধ্যে ২ বার রিজেক্ট হয়েছে, তাই আর সাবমিট করা যাবে না।'
    );
  END IF;

  IF v_rejected = 1 THEN
    RETURN jsonb_build_object(
      'allowed', true,
      'reason', 'resubmit_allowed',
      'rejected_count', 1,
      'message', 'এই একাউন্টটি আগে ১ বার রিজেক্ট হয়েছিল—এটি আপনার দ্বিতীয় ও শেষ সুযোগ হিসেবে সাবমিট হয়েছে।'
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'reason', 'ok',
    'rejected_count', 0,
    'message', ''
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_account_submission_eligibility(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_account_submission_eligibility(TEXT, TEXT) TO authenticated;

-- 4. Server-side BEFORE INSERT trigger enforcing the exact same rule (prevents bypass & double-clicks)
CREATE OR REPLACE FUNCTION public.enforce_account_resubmit_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_type TEXT := LOWER(TRIM(COALESCE(NEW.type, '')));
  v_norm_id TEXT;
  v_approved INTEGER := 0;
  v_pending INTEGER := 0;
  v_rejected INTEGER := 0;
BEGIN
  IF v_type NOT IN ('gmail', 'facebook', 'instagram') THEN
    RETURN NEW;
  END IF;

  v_norm_id := public.extract_submission_identifier(v_type, NEW.credentials_json);
  IF v_norm_id = '' THEN
    RETURN NEW;
  END IF;

  -- Serialize concurrent inserts for the same account identifier
  PERFORM pg_advisory_xact_lock(hashtext('sub_resubmit:' || v_type || ':' || v_norm_id));

  SELECT
    COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(status, ''))) IN ('approved', 'paid', 'completed')),
    COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(status, ''))) = 'pending'),
    COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(status, ''))) = 'rejected')
  INTO v_approved, v_pending, v_rejected
  FROM public.submissions
  WHERE LOWER(TRIM(COALESCE(type, ''))) = v_type
    AND public.extract_submission_identifier(type, credentials_json) = v_norm_id;

  IF v_approved > 0 OR v_pending > 0 THEN
    RAISE EXCEPTION 'আপনি ইতিমধ্যে এই কাজটি সাবমিট করেছেন';
  END IF;

  IF v_rejected >= 2 THEN
    RAISE EXCEPTION 'এই একাউন্টটি ইতিমধ্যে ২ বার রিজেক্ট হয়েছে, তাই আর সাবমিট করা যাবে না।';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_account_resubmit_rules ON public.submissions;
CREATE TRIGGER trg_enforce_account_resubmit_rules
  BEFORE INSERT ON public.submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_account_resubmit_rules();

NOTIFY pgrst, 'reload schema';
