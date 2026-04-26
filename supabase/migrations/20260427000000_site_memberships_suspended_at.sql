-- Per-site member suspension.
--
-- Adds a `suspended_at` timestamp to `site_memberships` so a Memorial Owner
-- (or Platform Owner/Admin) can pause a member's contributor abilities on a
-- single memorial without removing them entirely. When `suspended_at` is set,
-- the member remains visible in the members list with a "Suspended" badge but
-- cannot create media / messages / comments on that site.
--
-- Enforcement is at the RLS layer: the existing INSERT WITH CHECK clauses on
-- `media`, `messages`, and `comments` are extended to deny rows authored by a
-- user whose `site_memberships` row for the target site has
-- `suspended_at IS NOT NULL`. Platform managers are still allowed (they bypass
-- via the platform-role branch of the same OR).
--
-- Idempotent: column / function / policy creation use IF NOT EXISTS or
-- DROP-then-CREATE.

BEGIN;

ALTER TABLE IF EXISTS public.site_memberships
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_site_memberships_site_suspended
  ON public.site_memberships(site_id)
  WHERE suspended_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.is_site_member_suspended(uid UUID, sid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.site_memberships
    WHERE user_id = uid
      AND site_id = sid
      AND suspended_at IS NOT NULL
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_site_member_suspended(UUID, UUID) TO authenticated, anon, service_role;

-- Re-create the INSERT policies on media/messages/comments to add a
-- "not suspended on this site" guard. Platform managers continue to bypass
-- via the platform-role branch.

DROP POLICY IF EXISTS p3_media_insert ON public.media;
CREATE POLICY p3_media_insert
ON public.media
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND (
    public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
    OR (
      public.has_site_role(
        auth.uid(),
        site_id,
        ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
      )
      AND NOT public.is_site_member_suspended(auth.uid(), site_id)
    )
  )
);

DROP POLICY IF EXISTS p3_messages_insert ON public.messages;
CREATE POLICY p3_messages_insert
ON public.messages
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND (
    public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
    OR (
      public.has_site_role(
        auth.uid(),
        site_id,
        ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
      )
      AND NOT public.is_site_member_suspended(auth.uid(), site_id)
    )
  )
);

DROP POLICY IF EXISTS p3_comments_insert ON public.comments;
CREATE POLICY p3_comments_insert
ON public.comments
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND (
    public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
    OR (
      public.has_site_role(
        auth.uid(),
        site_id,
        ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
      )
      AND NOT public.is_site_member_suspended(auth.uid(), site_id)
    )
  )
);

COMMIT;
