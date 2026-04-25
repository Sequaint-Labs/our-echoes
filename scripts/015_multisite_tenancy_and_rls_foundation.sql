-- Phase 3: tenant schema, canonical roles, and strict RLS foundation
-- This migration keeps baseline behavior while introducing multisite boundaries.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'platform_role') THEN
    CREATE TYPE public.platform_role AS ENUM ('platform_owner', 'platform_admin');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'memorial_role') THEN
    CREATE TYPE public.memorial_role AS ENUM ('memorial_owner', 'memorial_admin', 'contributor');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.sites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT sites_slug_format CHECK (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$')
);

CREATE TABLE IF NOT EXISTS public.platform_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.platform_role NOT NULL,
  granted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT platform_memberships_unique_user_role UNIQUE (user_id, role)
);

CREATE TABLE IF NOT EXISTS public.site_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.memorial_role NOT NULL,
  granted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT site_memberships_unique_site_user UNIQUE (site_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_sites_slug ON public.sites(slug);
CREATE INDEX IF NOT EXISTS idx_platform_memberships_user ON public.platform_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_platform_memberships_role ON public.platform_memberships(role);
CREATE INDEX IF NOT EXISTS idx_site_memberships_site ON public.site_memberships(site_id);
CREATE INDEX IF NOT EXISTS idx_site_memberships_user ON public.site_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_site_memberships_site_role ON public.site_memberships(site_id, role);

INSERT INTO public.sites (slug, name)
VALUES ('legacy', 'Legacy Memorial Site')
ON CONFLICT (slug) DO NOTHING;

ALTER TABLE IF EXISTS public.media ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.messages ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.comments ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.timeline_events ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.site_analytics ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.hearts ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.feedback ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.activity_logs ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.email_logs ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.site_settings ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.timeline_event_types ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;

DO $$
DECLARE
  legacy_site_id UUID;
BEGIN
  SELECT id INTO legacy_site_id FROM public.sites WHERE slug = 'legacy' LIMIT 1;

  IF legacy_site_id IS NULL THEN
    RAISE EXCEPTION 'Legacy site was not created';
  END IF;

  UPDATE public.media SET site_id = legacy_site_id WHERE site_id IS NULL;
  UPDATE public.messages SET site_id = legacy_site_id WHERE site_id IS NULL;
  UPDATE public.comments SET site_id = legacy_site_id WHERE site_id IS NULL;
  UPDATE public.timeline_events SET site_id = legacy_site_id WHERE site_id IS NULL;
  UPDATE public.site_analytics SET site_id = legacy_site_id WHERE site_id IS NULL;

  IF to_regclass('public.hearts') IS NOT NULL THEN
    UPDATE public.hearts SET site_id = legacy_site_id WHERE site_id IS NULL;
  END IF;

  IF to_regclass('public.feedback') IS NOT NULL THEN
    UPDATE public.feedback SET site_id = legacy_site_id WHERE site_id IS NULL;
  END IF;

  IF to_regclass('public.activity_logs') IS NOT NULL THEN
    UPDATE public.activity_logs SET site_id = legacy_site_id WHERE site_id IS NULL;
  END IF;

  IF to_regclass('public.email_logs') IS NOT NULL THEN
    UPDATE public.email_logs SET site_id = legacy_site_id WHERE site_id IS NULL;
  END IF;

  IF to_regclass('public.site_settings') IS NOT NULL THEN
    UPDATE public.site_settings SET site_id = legacy_site_id WHERE site_id IS NULL;
  END IF;

  IF to_regclass('public.timeline_event_types') IS NOT NULL THEN
    UPDATE public.timeline_event_types SET site_id = legacy_site_id WHERE site_id IS NULL;
  END IF;
END
$$;

ALTER TABLE IF EXISTS public.media ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.messages ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.comments ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.timeline_events ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.site_analytics ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.hearts ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.feedback ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.activity_logs ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.email_logs ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.site_settings ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.timeline_event_types ALTER COLUMN site_id SET NOT NULL;

ALTER TABLE IF EXISTS public.site_settings DROP CONSTRAINT IF EXISTS site_settings_pkey;
ALTER TABLE IF EXISTS public.site_settings ADD CONSTRAINT site_settings_pkey PRIMARY KEY (site_id, key);

ALTER TABLE IF EXISTS public.timeline_event_types DROP CONSTRAINT IF EXISTS timeline_event_types_value_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_timeline_event_types_site_value
  ON public.timeline_event_types(site_id, value);

CREATE INDEX IF NOT EXISTS idx_media_site_id ON public.media(site_id);
CREATE INDEX IF NOT EXISTS idx_messages_site_id ON public.messages(site_id);
CREATE INDEX IF NOT EXISTS idx_comments_site_id ON public.comments(site_id);
CREATE INDEX IF NOT EXISTS idx_timeline_events_site_id ON public.timeline_events(site_id);
CREATE INDEX IF NOT EXISTS idx_site_analytics_site_id ON public.site_analytics(site_id);
CREATE INDEX IF NOT EXISTS idx_hearts_site_id ON public.hearts(site_id);
CREATE INDEX IF NOT EXISTS idx_feedback_site_id ON public.feedback(site_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_site_id ON public.activity_logs(site_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_site_id ON public.email_logs(site_id);
CREATE INDEX IF NOT EXISTS idx_site_settings_site_id ON public.site_settings(site_id);
CREATE INDEX IF NOT EXISTS idx_timeline_event_types_site_id ON public.timeline_event_types(site_id);

INSERT INTO public.platform_memberships (user_id, role, granted_by)
SELECT p.id, 'platform_admin'::public.platform_role, p.id
FROM public.profiles p
WHERE p.is_admin = true
ON CONFLICT (user_id, role) DO NOTHING;

WITH owner_exists AS (
  SELECT 1 AS present
  FROM public.platform_memberships
  WHERE role = 'platform_owner'
  LIMIT 1
),
owner_candidate AS (
  SELECT user_id
  FROM public.platform_memberships
  WHERE role = 'platform_admin'
  ORDER BY created_at
  LIMIT 1
),
owner_fallback AS (
  SELECT id AS user_id
  FROM public.profiles
  ORDER BY created_at
  LIMIT 1
),
owner_choice AS (
  SELECT user_id FROM owner_candidate
  UNION ALL
  SELECT user_id FROM owner_fallback
  WHERE NOT EXISTS (SELECT 1 FROM owner_candidate)
)
INSERT INTO public.platform_memberships (user_id, role, granted_by)
SELECT owner_choice.user_id, 'platform_owner'::public.platform_role, owner_choice.user_id
FROM owner_choice
WHERE NOT EXISTS (SELECT 1 FROM owner_exists)
ON CONFLICT (user_id, role) DO NOTHING;

WITH legacy_site AS (
  SELECT id
  FROM public.sites
  WHERE slug = 'legacy'
  LIMIT 1
),
candidate_users AS (
  SELECT id AS user_id FROM public.profiles
  UNION
  SELECT user_id FROM public.media WHERE user_id IS NOT NULL
  UNION
  SELECT user_id FROM public.messages WHERE user_id IS NOT NULL
  UNION
  SELECT user_id FROM public.comments WHERE user_id IS NOT NULL
  UNION
  SELECT user_id FROM public.hearts WHERE user_id IS NOT NULL
  UNION
  SELECT user_id FROM public.feedback WHERE user_id IS NOT NULL
  UNION
  SELECT user_id FROM public.activity_logs WHERE user_id IS NOT NULL
)
INSERT INTO public.site_memberships (site_id, user_id, role)
SELECT
  legacy_site.id,
  candidate_users.user_id,
  CASE
    WHEN profiles.is_admin THEN 'memorial_admin'::public.memorial_role
    WHEN profiles.is_family THEN 'contributor'::public.memorial_role
    ELSE 'contributor'::public.memorial_role
  END
FROM legacy_site
JOIN candidate_users ON true
LEFT JOIN public.profiles ON profiles.id = candidate_users.user_id
ON CONFLICT (site_id, user_id) DO NOTHING;

WITH legacy_site AS (
  SELECT id
  FROM public.sites
  WHERE slug = 'legacy'
  LIMIT 1
)
INSERT INTO public.site_memberships (site_id, user_id, role, granted_by)
SELECT
  legacy_site.id,
  pm.user_id,
  CASE
    WHEN pm.role = 'platform_owner' THEN 'memorial_owner'::public.memorial_role
    ELSE 'memorial_admin'::public.memorial_role
  END,
  pm.user_id
FROM legacy_site
JOIN public.platform_memberships pm ON pm.role IN ('platform_owner', 'platform_admin')
ON CONFLICT (site_id, user_id)
DO UPDATE SET
  role = EXCLUDED.role,
  updated_at = now();

UPDATE public.sites
SET created_by = (
  SELECT pm.user_id
  FROM public.platform_memberships pm
  WHERE pm.role = 'platform_owner'
  ORDER BY pm.created_at
  LIMIT 1
)
WHERE slug = 'legacy'
  AND created_by IS NULL;

-- Narrow SECURITY DEFINER helpers for RLS checks.
-- We do not introduce exposed SECURITY DEFINER data-access views/functions.
-- If any public views are added later, prefer security_invoker.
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
        AND pm.role = ANY (allowed_roles)
    );
$$;

CREATE OR REPLACE FUNCTION public.has_site_role(
  actor_id UUID,
  target_site_id UUID,
  allowed_roles public.memorial_role[]
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    actor_id IS NOT NULL
    AND target_site_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.site_memberships sm
      WHERE sm.user_id = actor_id
        AND sm.site_id = target_site_id
        AND sm.role = ANY (allowed_roles)
    );
$$;

REVOKE ALL ON FUNCTION public.has_platform_role(UUID, public.platform_role[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_site_role(UUID, UUID, public.memorial_role[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_platform_role(UUID, public.platform_role[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_site_role(UUID, UUID, public.memorial_role[]) TO anon, authenticated;

DO $$
DECLARE
  table_name TEXT;
  policy_row RECORD;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'profiles',
    'sites',
    'platform_memberships',
    'site_memberships',
    'media',
    'messages',
    'comments',
    'timeline_events',
    'site_analytics',
    'hearts',
    'feedback',
    'site_settings',
    'timeline_event_types',
    'email_logs',
    'activity_logs'
  ]
  LOOP
    FOR policy_row IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = table_name
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', policy_row.policyname, table_name);
    END LOOP;
  END LOOP;
END
$$;

ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.platform_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.site_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.media ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.timeline_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.site_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.hearts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.timeline_event_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.email_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.activity_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE IF EXISTS public.profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.sites FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.platform_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.site_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.media FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.messages FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.comments FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.timeline_events FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.site_analytics FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.hearts FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.feedback FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.site_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.timeline_event_types FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.email_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.activity_logs FORCE ROW LEVEL SECURITY;

CREATE POLICY p3_profiles_select_public
ON public.profiles
FOR SELECT
USING (true);

CREATE POLICY p3_profiles_insert_own
ON public.profiles
FOR INSERT
WITH CHECK (auth.uid() = id);

CREATE POLICY p3_profiles_update_own
ON public.profiles
FOR UPDATE
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

CREATE POLICY p3_profiles_update_platform_admin
ON public.profiles
FOR UPDATE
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

CREATE POLICY p3_sites_select
ON public.sites
FOR SELECT
USING (
  is_active = true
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

CREATE POLICY p3_sites_insert
ON public.sites
FOR INSERT
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p3_sites_update
ON public.sites
FOR UPDATE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    id,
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
    id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_sites_delete
ON public.sites
FOR DELETE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p3_platform_memberships_select
ON public.platform_memberships
FOR SELECT
USING (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p3_platform_memberships_insert
ON public.platform_memberships
FOR INSERT
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner']::public.platform_role[]
  )
);

CREATE POLICY p3_platform_memberships_update
ON public.platform_memberships
FOR UPDATE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner']::public.platform_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner']::public.platform_role[]
  )
);

CREATE POLICY p3_platform_memberships_delete
ON public.platform_memberships
FOR DELETE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner']::public.platform_role[]
  )
);

CREATE POLICY p3_site_memberships_select
ON public.site_memberships
FOR SELECT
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
);

CREATE POLICY p3_site_memberships_insert
ON public.site_memberships
FOR INSERT
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR (
    public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner']::public.memorial_role[]
    )
    AND role <> 'memorial_owner'::public.memorial_role
  )
  OR (
    public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_admin']::public.memorial_role[]
    )
    AND role = 'contributor'::public.memorial_role
  )
);

CREATE POLICY p3_site_memberships_update
ON public.site_memberships
FOR UPDATE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner']::public.memorial_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR (
    public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner']::public.memorial_role[]
    )
    AND role <> 'memorial_owner'::public.memorial_role
  )
);

CREATE POLICY p3_site_memberships_delete
ON public.site_memberships
FOR DELETE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner']::public.memorial_role[]
  )
);

CREATE POLICY p3_media_select
ON public.media
FOR SELECT
USING (
  (status = 'approved' AND visibility = 'public')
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
    OR public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
  )
);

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
);

CREATE POLICY p3_media_delete
ON public.media
FOR DELETE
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
);

CREATE POLICY p3_messages_select
ON public.messages
FOR SELECT
USING (
  (status = 'approved' AND visibility = 'public')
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
    OR public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
  )
);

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
);

CREATE POLICY p3_messages_delete
ON public.messages
FOR DELETE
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
);

CREATE POLICY p3_comments_select
ON public.comments
FOR SELECT
USING (
  status = 'approved'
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
    OR public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
  )
);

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
);

CREATE POLICY p3_comments_delete
ON public.comments
FOR DELETE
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
);

CREATE POLICY p3_timeline_events_select
ON public.timeline_events
FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM public.sites s
    WHERE s.id = timeline_events.site_id
      AND s.is_active = true
  )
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

CREATE POLICY p3_timeline_events_insert
ON public.timeline_events
FOR INSERT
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
);

CREATE POLICY p3_timeline_events_update
ON public.timeline_events
FOR UPDATE
USING (
  public.has_platform_role(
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
);

CREATE POLICY p3_timeline_events_delete
ON public.timeline_events
FOR DELETE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_site_analytics_insert
ON public.site_analytics
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.sites s
    WHERE s.id = site_analytics.site_id
      AND s.is_active = true
  )
);

CREATE POLICY p3_site_analytics_select
ON public.site_analytics
FOR SELECT
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_hearts_select
ON public.hearts
FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM public.sites s
    WHERE s.id = hearts.site_id
      AND s.is_active = true
  )
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p3_hearts_insert
ON public.hearts
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND (
    public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
    OR public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
  )
);

CREATE POLICY p3_hearts_delete
ON public.hearts
FOR DELETE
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
);

CREATE POLICY p3_feedback_insert
ON public.feedback
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.sites s
    WHERE s.id = feedback.site_id
      AND s.is_active = true
  )
);

CREATE POLICY p3_feedback_select
ON public.feedback
FOR SELECT
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_feedback_update
ON public.feedback
FOR UPDATE
USING (
  public.has_platform_role(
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
);

CREATE POLICY p3_feedback_delete
ON public.feedback
FOR DELETE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_site_settings_select
ON public.site_settings
FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM public.sites s
    WHERE s.id = site_settings.site_id
      AND s.is_active = true
  )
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

CREATE POLICY p3_site_settings_insert
ON public.site_settings
FOR INSERT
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
);

CREATE POLICY p3_site_settings_update
ON public.site_settings
FOR UPDATE
USING (
  public.has_platform_role(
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
);

CREATE POLICY p3_timeline_event_types_select
ON public.timeline_event_types
FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM public.sites s
    WHERE s.id = timeline_event_types.site_id
      AND s.is_active = true
  )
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

CREATE POLICY p3_timeline_event_types_insert
ON public.timeline_event_types
FOR INSERT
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
);

CREATE POLICY p3_timeline_event_types_update
ON public.timeline_event_types
FOR UPDATE
USING (
  public.has_platform_role(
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
);

CREATE POLICY p3_timeline_event_types_delete
ON public.timeline_event_types
FOR DELETE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_email_logs_select
ON public.email_logs
FOR SELECT
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_email_logs_insert
ON public.email_logs
FOR INSERT
WITH CHECK (
  auth.role() = 'service_role'
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p3_activity_logs_select
ON public.activity_logs
FOR SELECT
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
);

CREATE POLICY p3_activity_logs_insert
ON public.activity_logs
FOR INSERT
WITH CHECK (
  auth.role() = 'service_role'
  OR auth.uid() = user_id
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

CREATE POLICY p3_activity_logs_delete
ON public.activity_logs
FOR DELETE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner']::public.platform_role[]
  )
);

COMMIT;
