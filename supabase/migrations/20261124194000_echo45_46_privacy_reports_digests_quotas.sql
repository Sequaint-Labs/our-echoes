-- ECHO-45 & ECHO-46: Memorial privacy modes, dispute hold, backup steward,
-- soft storage quotas, first-party platform reports/feedback queue, and
-- notification digest queue.

BEGIN;

-- 1. Extend public.sites with privacy modes, archive mode, dispute hold,
--    backup steward contact, and per-site soft media storage quota (5 GiB default).
ALTER TABLE public.sites
  ADD COLUMN IF NOT EXISTS access_mode TEXT NOT NULL DEFAULT 'public',
  ADD COLUMN IF NOT EXISTS access_passcode_hash TEXT NULL,
  ADD COLUMN IF NOT EXISTS contributions_closed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS dispute_hold_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS dispute_hold_reason TEXT NULL,
  ADD COLUMN IF NOT EXISTS dispute_hold_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS backup_steward_email TEXT NULL,
  ADD COLUMN IF NOT EXISTS storage_quota_bytes BIGINT NOT NULL DEFAULT 5368709120;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'sites_access_mode_check'
      AND conrelid = 'public.sites'::regclass
  ) THEN
    ALTER TABLE public.sites
      ADD CONSTRAINT sites_access_mode_check
      CHECK (access_mode IN ('public', 'unlisted', 'passcode', 'members_only'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'sites_storage_quota_bytes_check'
      AND conrelid = 'public.sites'::regclass
  ) THEN
    ALTER TABLE public.sites
      ADD CONSTRAINT sites_storage_quota_bytes_check
      CHECK (storage_quota_bytes > 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS sites_access_mode_idx
  ON public.sites (access_mode);

ALTER TABLE public.comments
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT NULL;

CREATE INDEX IF NOT EXISTS sites_dispute_hold_idx
  ON public.sites (dispute_hold_at)
  WHERE dispute_hold_at IS NOT NULL;

-- Tighten site_is_publicly_available so members_only sites never expose
-- visitor rows via direct anon PostgREST reads, while public, unlisted,
-- and cookie-gated passcode sites continue to resolve once allowed by layout.
CREATE OR REPLACE FUNCTION public.site_is_publicly_available(target_site_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.sites s
    WHERE s.id = target_site_id
      AND COALESCE(s.is_active, true) = true
      AND s.suspended_at IS NULL
      AND s.deleted_at IS NULL
      AND s.published_at IS NOT NULL
      AND COALESCE(s.access_mode, 'public') <> 'members_only'
  );
$$;

REVOKE ALL ON FUNCTION public.site_is_publicly_available(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.site_is_publicly_available(UUID) TO anon, authenticated;

-- Allow active, non-suspended invited site members (including `contributor`s)
-- to read approved public content on published `members_only` sites without
-- weakening `family_only` restrictions (`can_view_family_content`) or exposing
-- content to unauthenticated anon callers.
CREATE OR REPLACE FUNCTION public.can_view_site_public_content(target_site_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.site_is_publicly_available(target_site_id)
    OR (
      auth.uid() IS NOT NULL
      AND NOT public.is_profile_suspended(auth.uid())
      AND NOT public.is_site_member_suspended(auth.uid(), target_site_id)
      AND EXISTS (
        SELECT 1
        FROM public.sites s
        WHERE s.id = target_site_id
          AND COALESCE(s.is_active, true) = true
          AND s.suspended_at IS NULL
          AND s.deleted_at IS NULL
          AND s.published_at IS NOT NULL
      )
      AND public.has_site_role(
        auth.uid(),
        target_site_id,
        ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
      )
    );
$$;

REVOKE ALL ON FUNCTION public.can_view_site_public_content(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_site_public_content(UUID) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS p3_media_select ON public.media;
CREATE POLICY p3_media_select
ON public.media
FOR SELECT
USING (
  (
    status = 'approved'
    AND visibility = 'public'
    AND public.can_view_site_public_content(site_id)
  )
  OR auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR (
    status = 'approved'
    AND visibility = 'family_only'
    AND public.can_view_family_content(auth.uid(), site_id)
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

DROP POLICY IF EXISTS p3_messages_select ON public.messages;
CREATE POLICY p3_messages_select
ON public.messages
FOR SELECT
USING (
  (
    status = 'approved'
    AND visibility = 'public'
    AND public.can_view_site_public_content(site_id)
  )
  OR auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR (
    status = 'approved'
    AND visibility = 'family_only'
    AND public.can_view_family_content(auth.uid(), site_id)
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

DROP POLICY IF EXISTS p3_comments_select ON public.comments;
CREATE POLICY p3_comments_select
ON public.comments
FOR SELECT
USING (
  (
    status = 'approved'
    AND public.can_view_site_public_content(site_id)
  )
  OR auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

-- Ensure site members can still read hearts on members_only sites.
DROP POLICY IF EXISTS p3_hearts_select ON public.hearts;
CREATE POLICY p3_hearts_select
ON public.hearts
FOR SELECT
USING (
  public.site_is_publicly_available(site_id)
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
  )
);

-- 2. First-party abuse report & product feedback intake queue.
CREATE TABLE IF NOT EXISTS public.platform_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL CHECK (kind IN ('abuse_report', 'feedback')),
  category TEXT NOT NULL DEFAULT 'other',
  site_id UUID NULL REFERENCES public.sites(id) ON DELETE SET NULL,
  content_type TEXT NULL,
  content_id TEXT NULL,
  reporter_user_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  reporter_email TEXT NULL,
  message TEXT NOT NULL,
  page_url TEXT NULL,
  is_urgent BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'dismissed')),
  resolution_note TEXT NULL,
  resolved_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_platform_reports_status_created
  ON public.platform_reports (status, is_urgent DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_platform_reports_site_created
  ON public.platform_reports (site_id, created_at DESC)
  WHERE site_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_platform_reports_kind
  ON public.platform_reports (kind, created_at DESC);

ALTER TABLE public.platform_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_reports_insert_any ON public.platform_reports;
CREATE POLICY platform_reports_insert_any
ON public.platform_reports
FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS platform_reports_select_platform_admin ON public.platform_reports;
CREATE POLICY platform_reports_select_platform_admin
ON public.platform_reports
FOR SELECT
TO authenticated
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

DROP POLICY IF EXISTS platform_reports_update_platform_admin ON public.platform_reports;
CREATE POLICY platform_reports_update_platform_admin
ON public.platform_reports
FOR UPDATE
TO authenticated
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

REVOKE ALL ON TABLE public.platform_reports FROM anon, authenticated;
GRANT INSERT ON TABLE public.platform_reports TO anon, authenticated;
GRANT SELECT, UPDATE ON TABLE public.platform_reports TO authenticated;
GRANT ALL ON TABLE public.platform_reports TO service_role;

-- 3. Notification digest queue (hearts, comments, pending moderation).
CREATE TABLE IF NOT EXISTS public.notification_digest_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id UUID NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  site_id UUID NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('new_heart', 'new_comment', 'pending_moderation')),
  content_type TEXT NULL,
  content_id TEXT NULL,
  actor_name TEXT NULL,
  excerpt TEXT NULL,
  processed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notification_digest_unprocessed
  ON public.notification_digest_queue (created_at ASC)
  WHERE processed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_notification_digest_recipient
  ON public.notification_digest_queue (recipient_email, processed_at);

CREATE INDEX IF NOT EXISTS idx_notification_digest_site
  ON public.notification_digest_queue (site_id)
  WHERE site_id IS NOT NULL;

ALTER TABLE public.notification_digest_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notification_digest_queue_platform_admin_all ON public.notification_digest_queue;
CREATE POLICY notification_digest_queue_platform_admin_all
ON public.notification_digest_queue
FOR ALL
TO authenticated
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

REVOKE ALL ON TABLE public.notification_digest_queue FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.notification_digest_queue TO authenticated;
GRANT ALL ON TABLE public.notification_digest_queue TO service_role;

COMMIT;
