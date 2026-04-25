-- Phase 10: media reporting (now)
-- Privacy-safe aggregate model for per-site/global media reporting.

BEGIN;

CREATE TABLE IF NOT EXISTS public.media_usage_daily (
  site_id UUID NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  usage_date DATE NOT NULL,
  photo_upload_count INTEGER NOT NULL DEFAULT 0 CHECK (photo_upload_count >= 0),
  video_upload_count INTEGER NOT NULL DEFAULT 0 CHECK (video_upload_count >= 0),
  upload_failure_count INTEGER NOT NULL DEFAULT 0 CHECK (upload_failure_count >= 0),
  storage_bytes BIGINT NOT NULL DEFAULT 0 CHECK (storage_bytes >= 0),
  upload_failure_reason_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (site_id, usage_date)
);

CREATE INDEX IF NOT EXISTS idx_media_usage_daily_usage_date
  ON public.media_usage_daily(usage_date DESC);
CREATE INDEX IF NOT EXISTS idx_media_usage_daily_storage
  ON public.media_usage_daily(storage_bytes DESC);
CREATE INDEX IF NOT EXISTS idx_media_usage_daily_failures
  ON public.media_usage_daily(upload_failure_count DESC);

COMMENT ON TABLE public.media_usage_daily IS
  'Daily media reporting aggregates by site. Stores counters only (no raw payload retention).';
COMMENT ON COLUMN public.media_usage_daily.upload_failure_reason_counts IS
  'Aggregated failure reason counters keyed by normalized reason code.';

CREATE OR REPLACE FUNCTION public.extract_storage_object_path(public_url TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  base_path TEXT;
BEGIN
  IF public_url IS NULL OR public_url = '' THEN
    RETURN NULL;
  END IF;

  base_path := split_part(public_url, '?', 1);
  base_path := substring(base_path FROM '/storage/v1/object/public/[^/]+/(.+)$');

  IF base_path IS NULL OR base_path = '' THEN
    RETURN NULL;
  END IF;

  RETURN base_path;
END;
$$;

CREATE OR REPLACE FUNCTION public.storage_object_size_bytes(
  bucket TEXT,
  object_public_url TEXT
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  object_path TEXT;
  resolved_size BIGINT;
BEGIN
  object_path := public.extract_storage_object_path(object_public_url);
  IF object_path IS NULL THEN
    RETURN 0;
  END IF;

  SELECT COALESCE(NULLIF(o.metadata->>'size', '')::bigint, 0)
  INTO resolved_size
  FROM storage.objects o
  WHERE o.bucket_id = bucket
    AND o.name = object_path
  ORDER BY o.created_at DESC
  LIMIT 1;

  RETURN COALESCE(resolved_size, 0);
EXCEPTION
  WHEN OTHERS THEN
    RETURN 0;
END;
$$;

REVOKE ALL ON FUNCTION public.storage_object_size_bytes(TEXT, TEXT) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.normalize_media_failure_reason(details JSONB)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  provided_code TEXT;
  raw_reason TEXT;
  normalized TEXT;
BEGIN
  provided_code := lower(trim(COALESCE(details->>'reason_code', '')));
  IF provided_code <> '' THEN
    normalized := regexp_replace(provided_code, '[^a-z0-9_]+', '_', 'g');
    normalized := regexp_replace(normalized, '_+', '_', 'g');
    normalized := trim(BOTH '_' FROM normalized);
    IF normalized <> '' THEN
      RETURN left(normalized, 64);
    END IF;
  END IF;

  raw_reason := lower(COALESCE(details->>'reason', ''));
  IF raw_reason = '' THEN
    RETURN 'unknown';
  END IF;

  IF raw_reason LIKE '%too large%' OR raw_reason LIKE '%file size%' THEN
    RETURN 'file_too_large';
  ELSIF raw_reason LIKE '%valid image or video%' OR raw_reason LIKE '%mime%' THEN
    RETURN 'invalid_media_type';
  ELSIF raw_reason LIKE '%site context%' THEN
    RETURN 'missing_site_context';
  ELSIF raw_reason LIKE '%row-level security%' OR raw_reason LIKE '%permission denied%' THEN
    RETURN 'authorization_denied';
  ELSIF raw_reason LIKE '%network%' THEN
    RETURN 'network_error';
  ELSIF raw_reason LIKE '%storage%' OR raw_reason LIKE '%upload%' THEN
    RETURN 'storage_upload_error';
  ELSIF raw_reason LIKE '%insert%' OR raw_reason LIKE '%constraint%' THEN
    RETURN 'database_insert_error';
  END IF;

  RETURN 'unknown';
END;
$$;

CREATE OR REPLACE FUNCTION public.bump_media_usage_daily(
  p_site_id UUID,
  p_usage_date DATE,
  p_photo_delta INTEGER,
  p_video_delta INTEGER,
  p_failure_delta INTEGER,
  p_storage_bytes_delta BIGINT,
  p_failure_reason TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  safe_reason TEXT;
BEGIN
  IF p_site_id IS NULL OR p_usage_date IS NULL THEN
    RETURN;
  END IF;

  safe_reason := NULLIF(trim(COALESCE(p_failure_reason, '')), '');

  INSERT INTO public.media_usage_daily (
    site_id,
    usage_date,
    photo_upload_count,
    video_upload_count,
    upload_failure_count,
    storage_bytes,
    upload_failure_reason_counts,
    updated_at
  )
  VALUES (
    p_site_id,
    p_usage_date,
    GREATEST(COALESCE(p_photo_delta, 0), 0),
    GREATEST(COALESCE(p_video_delta, 0), 0),
    GREATEST(COALESCE(p_failure_delta, 0), 0),
    GREATEST(COALESCE(p_storage_bytes_delta, 0), 0),
    CASE
      WHEN safe_reason IS NULL THEN '{}'::jsonb
      ELSE jsonb_build_object(safe_reason, GREATEST(COALESCE(p_failure_delta, 0), 1))
    END,
    now()
  )
  ON CONFLICT (site_id, usage_date)
  DO UPDATE
  SET
    photo_upload_count = media_usage_daily.photo_upload_count + GREATEST(COALESCE(p_photo_delta, 0), 0),
    video_upload_count = media_usage_daily.video_upload_count + GREATEST(COALESCE(p_video_delta, 0), 0),
    upload_failure_count = media_usage_daily.upload_failure_count + GREATEST(COALESCE(p_failure_delta, 0), 0),
    storage_bytes = media_usage_daily.storage_bytes + GREATEST(COALESCE(p_storage_bytes_delta, 0), 0),
    upload_failure_reason_counts = CASE
      WHEN safe_reason IS NULL THEN media_usage_daily.upload_failure_reason_counts
      ELSE jsonb_set(
        COALESCE(media_usage_daily.upload_failure_reason_counts, '{}'::jsonb),
        ARRAY[safe_reason],
        to_jsonb(
          COALESCE((media_usage_daily.upload_failure_reason_counts->>safe_reason)::INTEGER, 0)
          + GREATEST(COALESCE(p_failure_delta, 0), 1)
        ),
        true
      )
    END,
    updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.bump_media_usage_daily(UUID, DATE, INTEGER, INTEGER, INTEGER, BIGINT, TEXT) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.trg_media_usage_from_media()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  object_bytes BIGINT;
  thumbnail_bytes BIGINT;
BEGIN
  object_bytes := public.storage_object_size_bytes('memorial-media', NEW.file_url);
  thumbnail_bytes := public.storage_object_size_bytes('memorial-media', NEW.thumbnail_url);

  PERFORM public.bump_media_usage_daily(
    NEW.site_id,
    (NEW.created_at AT TIME ZONE 'UTC')::date,
    CASE WHEN NEW.media_type = 'photo' THEN 1 ELSE 0 END,
    CASE WHEN NEW.media_type = 'video' THEN 1 ELSE 0 END,
    0,
    COALESCE(object_bytes, 0) + COALESCE(thumbnail_bytes, 0),
    NULL
  );

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_media_usage_from_activity_logs()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  reason_code TEXT;
BEGIN
  IF NEW.action <> 'media_upload_failed' THEN
    RETURN NEW;
  END IF;

  reason_code := public.normalize_media_failure_reason(COALESCE(NEW.details, '{}'::jsonb));

  PERFORM public.bump_media_usage_daily(
    NEW.site_id,
    (NEW.created_at AT TIME ZONE 'UTC')::date,
    0,
    0,
    1,
    0,
    reason_code
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_media_usage_from_media ON public.media;
CREATE TRIGGER trg_media_usage_from_media
AFTER INSERT ON public.media
FOR EACH ROW
EXECUTE FUNCTION public.trg_media_usage_from_media();

DROP TRIGGER IF EXISTS trg_media_usage_from_activity_logs ON public.activity_logs;
CREATE TRIGGER trg_media_usage_from_activity_logs
AFTER INSERT ON public.activity_logs
FOR EACH ROW
WHEN (NEW.action = 'media_upload_failed')
EXECUTE FUNCTION public.trg_media_usage_from_activity_logs();

ALTER TABLE public.media_usage_daily ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p10_media_usage_daily_select ON public.media_usage_daily;

CREATE POLICY p10_media_usage_daily_select
ON public.media_usage_daily
FOR SELECT
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

REVOKE ALL ON TABLE public.media_usage_daily FROM anon, authenticated;
GRANT SELECT ON TABLE public.media_usage_daily TO authenticated;

COMMIT;
