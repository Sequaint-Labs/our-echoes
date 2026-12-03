-- ECHO-39: P0 RLS, family_only privacy, contributor insert ordering, and profiles.email lockdown.
--
-- Security invariants enforced by this migration:
-- 1. `family_only` media and messages are readable ONLY by the content author,
--    active Platform Owner / Platform Admin, active Memorial Admin on the site,
--    or active site members explicitly flagged `is_family = true` (`suspended_at IS NULL`).
--    Ordinary `contributor` memberships never grant `family_only` read access.
-- 2. First-time authenticated visitors (not globally or site-suspended) may INSERT
--    `media`, `messages`, `comments`, and `hearts` on publicly available sites,
--    fixing the chicken-and-egg failure before `ensureContributorMembership` runs.
-- 3. Browser clients cannot spoof `status = 'approved'` on `media`, `messages`, or
--    `comments` via INSERT or author UPDATE; `status = 'approved'` requires
--    `public.can_auto_approve_content(auth.uid(), site_id)` (or moderation role on UPDATE).
-- 4. `public.profiles.email` is revoked from `anon` and `authenticated` roles to
--    prevent public email enumeration via PostgREST while keeping `service_role` access.

BEGIN;

CREATE OR REPLACE FUNCTION public.has_platform_role(
  actor_id UUID,
  allowed_roles public.platform_role[]
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    actor_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.platform_memberships pm
      WHERE pm.user_id = actor_id
        AND pm.suspended_at IS NULL
        AND pm.role = ANY (allowed_roles)
    );
$$;

REVOKE ALL ON FUNCTION public.has_platform_role(UUID, public.platform_role[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_platform_role(UUID, public.platform_role[]) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_profile_suspended(actor_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    actor_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = actor_id
        AND p.is_suspended = true
    );
$$;

REVOKE ALL ON FUNCTION public.is_profile_suspended(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_profile_suspended(UUID) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.can_view_family_content(
  actor_id UUID,
  target_site_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    actor_id IS NOT NULL
    AND NOT public.is_profile_suspended(actor_id)
    AND (
      public.has_platform_role(
        actor_id,
        ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
      )
      OR (
        target_site_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.site_memberships sm
          WHERE sm.user_id = actor_id
            AND sm.site_id = target_site_id
            AND sm.suspended_at IS NULL
            AND (
              sm.role IN ('memorial_owner', 'memorial_admin')
              OR sm.is_family = true
            )
        )
      )
    );
$$;

REVOKE ALL ON FUNCTION public.can_view_family_content(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_family_content(UUID, UUID) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.can_auto_approve_content(
  actor_id UUID,
  target_site_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    actor_id IS NOT NULL
    AND NOT public.is_profile_suspended(actor_id)
    AND (
      public.can_view_family_content(actor_id, target_site_id)
      OR (
        target_site_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.site_memberships sm
          WHERE sm.user_id = actor_id
            AND sm.site_id = target_site_id
            AND sm.suspended_at IS NULL
            AND sm.is_unmoderated = true
        )
      )
    );
$$;

REVOKE ALL ON FUNCTION public.can_auto_approve_content(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_auto_approve_content(UUID, UUID) TO anon, authenticated, service_role;

-- Tighten `family_only` SELECT policies on `media` and `messages`.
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
    AND public.can_view_family_content(auth.uid(), site_id)
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

-- Allow non-suspended authenticated visitors on publicly available sites to INSERT
-- while preventing browser spoofing of `status = 'approved'`.
DROP POLICY IF EXISTS p3_media_insert ON public.media;
CREATE POLICY p3_media_insert
ON public.media
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND NOT public.is_profile_suspended(auth.uid())
  AND NOT public.is_site_member_suspended(auth.uid(), site_id)
  AND (
    public.site_is_publicly_available(site_id)
    OR public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
    OR public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
  )
  AND (
    status = 'pending'
    OR (
      status = 'approved'
      AND public.can_auto_approve_content(auth.uid(), site_id)
    )
  )
);

DROP POLICY IF EXISTS p3_messages_insert ON public.messages;
CREATE POLICY p3_messages_insert
ON public.messages
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND NOT public.is_profile_suspended(auth.uid())
  AND NOT public.is_site_member_suspended(auth.uid(), site_id)
  AND (
    public.site_is_publicly_available(site_id)
    OR public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
    OR public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
  )
  AND (
    status = 'pending'
    OR (
      status = 'approved'
      AND public.can_auto_approve_content(auth.uid(), site_id)
    )
  )
);

DROP POLICY IF EXISTS p3_comments_insert ON public.comments;
CREATE POLICY p3_comments_insert
ON public.comments
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND NOT public.is_profile_suspended(auth.uid())
  AND NOT public.is_site_member_suspended(auth.uid(), site_id)
  AND (
    public.site_is_publicly_available(site_id)
    OR public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
    OR public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
  )
  AND (
    status = 'pending'
    OR (
      status = 'approved'
      AND public.can_auto_approve_content(auth.uid(), site_id)
    )
  )
);

DROP POLICY IF EXISTS p3_hearts_insert ON public.hearts;
CREATE POLICY p3_hearts_insert
ON public.hearts
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND NOT public.is_profile_suspended(auth.uid())
  AND NOT public.is_site_member_suspended(auth.uid(), site_id)
  AND (
    public.site_is_publicly_available(site_id)
    OR public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
    OR public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
  )
);

-- Prevent non-privileged authors from self-approving via UPDATE.
DROP POLICY IF EXISTS p3_media_update ON public.media;
CREATE POLICY p3_media_update
ON public.media
FOR UPDATE
USING (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
  OR (
    auth.uid() = user_id
    AND NOT public.is_profile_suspended(auth.uid())
    AND NOT public.is_site_member_suspended(auth.uid(), site_id)
    AND (
      status = 'pending'
      OR (
        status = 'approved'
        AND public.can_auto_approve_content(auth.uid(), site_id)
      )
    )
  )
);

DROP POLICY IF EXISTS p3_messages_update ON public.messages;
CREATE POLICY p3_messages_update
ON public.messages
FOR UPDATE
USING (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
  OR (
    auth.uid() = user_id
    AND NOT public.is_profile_suspended(auth.uid())
    AND NOT public.is_site_member_suspended(auth.uid(), site_id)
    AND (
      status = 'pending'
      OR (
        status = 'approved'
        AND public.can_auto_approve_content(auth.uid(), site_id)
      )
    )
  )
);

DROP POLICY IF EXISTS p3_comments_update ON public.comments;
CREATE POLICY p3_comments_update
ON public.comments
FOR UPDATE
USING (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
  OR (
    auth.uid() = user_id
    AND NOT public.is_profile_suspended(auth.uid())
    AND NOT public.is_site_member_suspended(auth.uid(), site_id)
    AND (
      status = 'pending'
      OR (
        status = 'approved'
        AND public.can_auto_approve_content(auth.uid(), site_id)
      )
    )
  )
);

-- Index `profiles.email` for scalable admin member lookups without auth.admin.listUsers caps.
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles (email);
CREATE INDEX IF NOT EXISTS idx_profiles_email_lower ON public.profiles (lower(email));

-- Lock down `public.profiles.email` against public enumeration.
-- PostgreSQL table-level SELECT overrides column-level REVOKE unless table-level SELECT
-- is revoked first and non-sensitive columns are explicitly re-granted.
REVOKE SELECT ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
REVOKE SELECT (email) ON public.profiles FROM anon, authenticated;

DO $$
DECLARE
  col_list TEXT;
BEGIN
  SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum)
    INTO col_list
  FROM pg_attribute
  WHERE attrelid = 'public.profiles'::regclass
    AND attnum > 0
    AND NOT attisdropped
    AND attname <> 'email';

  IF col_list IS NOT NULL THEN
    EXECUTE format('GRANT SELECT (%s) ON public.profiles TO anon, authenticated', col_list);
  END IF;
END
$$;

GRANT ALL ON TABLE public.profiles TO service_role;

CREATE OR REPLACE FUNCTION public.get_own_profile_email()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.email
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND auth.uid() IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.get_own_profile_email() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_own_profile_email() TO authenticated, service_role;

-- Private storage bucket for `visibility = 'family_only'` uploads.
-- Only the uploader can SELECT directly via storage RLS; authorized family members
-- and site/platform admins receive short-lived server-signed URLs.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'memorial-family-media',
  'memorial-family-media',
  false,
  52428800,
  ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Authenticated users can upload family media" ON storage.objects;
CREATE POLICY "Authenticated users can upload family media"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'memorial-family-media'
  AND auth.role() = 'authenticated'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Authors can read their own family media" ON storage.objects;
CREATE POLICY "Authors can read their own family media"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'memorial-family-media'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Users can update their own family media" ON storage.objects;
CREATE POLICY "Users can update their own family media"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'memorial-family-media'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Users can delete their own family media" ON storage.objects;
CREATE POLICY "Users can delete their own family media"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'memorial-family-media'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

COMMIT;
