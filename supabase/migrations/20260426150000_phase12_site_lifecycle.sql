-- Phase 12: Site lifecycle (suspend / soft-delete / hard-purge / export).
--
-- Adds platform-driven suspension and a two-phase delete (soft-delete + grace
-- period, then hard-purge) to public.sites. RLS for visitors, contributors,
-- and memorial admins now treats suspended or soft-deleted sites as
-- not-visible. Platform Owner / Platform Admin retain full visibility so
-- they can manage lifecycle from /platform-admin/sites.
--
-- Hard-purge relies on existing ON DELETE CASCADE foreign keys on every
-- site-scoped table; deleting the sites row removes all dependent rows.
-- Storage objects are removed by the application layer using the service
-- role client (see app/platform-admin/sites/site-lifecycle.mjs).

BEGIN;

-- Allow platform-scoped audit entries (e.g. site_hard_purged) to outlive the
-- site row. activity_logs.site_id was NOT NULL after Phase 3 backfill; we
-- relax that here so platform-level events (especially hard purges) can be
-- recorded without being cascade-deleted alongside the site they describe.
ALTER TABLE IF EXISTS public.activity_logs ALTER COLUMN site_id DROP NOT NULL;

ALTER TABLE public.sites
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS suspension_reason TEXT NULL,
  ADD COLUMN IF NOT EXISTS suspended_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS scheduled_purge_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS deletion_requested_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.sites.suspended_at IS
  'When set, this site is suspended by a Platform Owner / Platform Admin and is not visible to visitors or contributors.';
COMMENT ON COLUMN public.sites.suspension_reason IS
  'Optional human-readable reason recorded when suspended_at is set.';
COMMENT ON COLUMN public.sites.deleted_at IS
  'When set, this site has been soft-deleted (Phase 1 of the two-phase delete).';
COMMENT ON COLUMN public.sites.scheduled_purge_at IS
  'When set, this is the wall-clock time at which the site will be hard-purged. Visible to Memorial Owners during the grace period so they can cancel.';
COMMENT ON COLUMN public.sites.deletion_requested_by IS
  'User id that initiated the soft-delete; used for audit and grace-period cancel UX.';

CREATE INDEX IF NOT EXISTS sites_suspended_idx
  ON public.sites (suspended_at)
  WHERE suspended_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS sites_deleted_idx
  ON public.sites (deleted_at)
  WHERE deleted_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS sites_scheduled_purge_idx
  ON public.sites (scheduled_purge_at)
  WHERE deleted_at IS NOT NULL AND scheduled_purge_at IS NOT NULL;

-- Predicate helper: a site is "publicly available" if it is active, not
-- suspended, and not soft-deleted. Used by RLS to hide site rows + dependent
-- content from visitors/contributors when lifecycle has taken the site down.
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
  );
$$;

REVOKE ALL ON FUNCTION public.site_is_publicly_available(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.site_is_publicly_available(UUID) TO anon, authenticated;

-- Replace the sites SELECT policy: hide suspended/soft-deleted sites from
-- everyone except Platform Owner / Platform Admin and members of the site.
DROP POLICY IF EXISTS p3_sites_select ON public.sites;
CREATE POLICY p3_sites_select
ON public.sites
FOR SELECT
USING (
  (
    is_active = true
    AND suspended_at IS NULL
    AND deleted_at IS NULL
  )
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    id,
    ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
  )
);

-- Refresh visitor-visible policies on dependent tables to use
-- site_is_publicly_available so that suspended/deleted sites don't leak
-- content. Members and platform admins are still allowed via existing
-- has_site_role / has_platform_role branches.

DROP POLICY IF EXISTS p3_timeline_events_select ON public.timeline_events;
CREATE POLICY p3_timeline_events_select
ON public.timeline_events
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

DROP POLICY IF EXISTS p3_site_settings_select ON public.site_settings;
CREATE POLICY p3_site_settings_select
ON public.site_settings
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

DROP POLICY IF EXISTS p3_timeline_event_types_select ON public.timeline_event_types;
CREATE POLICY p3_timeline_event_types_select
ON public.timeline_event_types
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
);

-- Block new visitor inserts (analytics, feedback, hearts) when site is down.
DROP POLICY IF EXISTS p3_site_analytics_insert ON public.site_analytics;
CREATE POLICY p3_site_analytics_insert
ON public.site_analytics
FOR INSERT
WITH CHECK (public.site_is_publicly_available(site_id));

DROP POLICY IF EXISTS p3_feedback_insert ON public.feedback;
CREATE POLICY p3_feedback_insert
ON public.feedback
FOR INSERT
WITH CHECK (public.site_is_publicly_available(site_id));

-- Visitor-visible content (approved + public) is gated on site availability
-- so that suspended/soft-deleted sites stop serving content. Members and
-- platform admins still see content via the role-based branches.
DROP POLICY IF EXISTS p3_media_select ON public.media;
CREATE POLICY p3_media_select
ON public.media
FOR SELECT
USING (
  (
    status = 'approved'
    AND visibility = 'public'
    AND public.site_is_publicly_available(site_id)
  )
  OR auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR (
    status = 'approved'
    AND visibility = 'family_only'
    AND public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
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
    AND public.site_is_publicly_available(site_id)
  )
  OR auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR (
    status = 'approved'
    AND visibility = 'family_only'
    AND public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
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
  (status = 'approved' AND public.site_is_publicly_available(site_id))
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

COMMIT;
