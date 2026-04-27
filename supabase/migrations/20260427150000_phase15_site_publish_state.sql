-- Phase 15: Memorial publish / unpublish state.
--
-- Adds `published_at TIMESTAMPTZ NULL` to public.sites:
--   - NULL  => draft / unpublished (only admins can see the memorial).
--   - !NULL => published (visible to visitors); also doubles as
--              "first published at" timestamp.
--
-- Lifecycle precedence remains deterministic and is now:
--   deleted > suspended > unpublished > active
--
-- Visibility is enforced at the database boundary by extending the
-- existing SECURITY DEFINER helper `public.site_is_publicly_available`
-- to also require `published_at IS NOT NULL`. All visitor SELECT
-- policies (media, messages, comments, hearts, timeline_events,
-- timeline_event_types, site_settings) gate on that helper, so they
-- automatically pick up the new restriction. The visitor branch on
-- public.sites' SELECT policy is also tightened to require
-- published_at IS NOT NULL.
--
-- Existing rows are backfilled to `created_at` so we don't accidentally
-- hide live memorials. New sites created via `app/create/...` set
-- published_at = now() explicitly to preserve current behavior.

BEGIN;

ALTER TABLE public.sites
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ NULL;

COMMENT ON COLUMN public.sites.published_at IS
  'When set, the site is publicly visible. NULL means draft / unpublished (admin-only). Doubles as first published timestamp.';

UPDATE public.sites
SET published_at = COALESCE(created_at, now())
WHERE published_at IS NULL;

CREATE INDEX IF NOT EXISTS sites_unpublished_idx
  ON public.sites (published_at)
  WHERE published_at IS NULL;

-- Extend the publicly-available helper. A site is publicly available
-- iff active && !suspended && !soft-deleted && published.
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
  );
$$;

REVOKE ALL ON FUNCTION public.site_is_publicly_available(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.site_is_publicly_available(UUID) TO anon, authenticated;

-- Tighten the sites SELECT policy: visitors only see published sites.
-- Members and platform admins still see drafts via the role branches so
-- the admin shell keeps working while a memorial is being prepared.
DROP POLICY IF EXISTS p3_sites_select ON public.sites;
CREATE POLICY p3_sites_select
ON public.sites
FOR SELECT
USING (
  (
    is_active = true
    AND suspended_at IS NULL
    AND deleted_at IS NULL
    AND published_at IS NOT NULL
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

COMMIT;
