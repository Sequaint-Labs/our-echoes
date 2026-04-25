-- Phase 5 core: layout/version catalog, per-site assignment, and MVP rollback audit

BEGIN;

CREATE TABLE IF NOT EXISTS public.layout_version_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  description TEXT,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_layout_version_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  current_version_id UUID NOT NULL REFERENCES public.layout_version_catalog(id) ON DELETE RESTRICT,
  previous_version_id UUID REFERENCES public.layout_version_catalog(id) ON DELETE RESTRICT,
  pinned BOOLEAN NOT NULL DEFAULT true,
  migrated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  migrated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT site_layout_version_assignments_unique_site UNIQUE (site_id)
);

CREATE TABLE IF NOT EXISTS public.layout_version_migrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  from_version_id UUID REFERENCES public.layout_version_catalog(id) ON DELETE SET NULL,
  to_version_id UUID REFERENCES public.layout_version_catalog(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL CHECK (action_type IN ('migrate', 'rollback', 'pin_update')),
  notes TEXT,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_layout_version_catalog_published
  ON public.layout_version_catalog(is_published);
CREATE INDEX IF NOT EXISTS idx_site_layout_version_assignments_site_id
  ON public.site_layout_version_assignments(site_id);
CREATE INDEX IF NOT EXISTS idx_layout_version_migrations_site_id
  ON public.layout_version_migrations(site_id);

INSERT INTO public.layout_version_catalog (key, display_name, description, is_published)
VALUES
  (
    'legacy-v1',
    'Legacy Layout v1',
    'Original memorial layout baseline from the cloned single-site design.',
    true
  ),
  (
    'memorial-v2-soft',
    'Memorial Layout v2 Soft',
    'A minor iteration preserving dignity-first structure with soft spacing and hierarchy refinements.',
    true
  )
ON CONFLICT (key) DO NOTHING;

WITH baseline_version AS (
  SELECT id
  FROM public.layout_version_catalog
  WHERE key = 'legacy-v1'
  LIMIT 1
)
INSERT INTO public.site_layout_version_assignments (site_id, current_version_id, pinned)
SELECT s.id, baseline_version.id, true
FROM public.sites s
JOIN baseline_version ON true
ON CONFLICT (site_id) DO NOTHING;

ALTER TABLE public.layout_version_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_layout_version_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.layout_version_migrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.layout_version_catalog FORCE ROW LEVEL SECURITY;
ALTER TABLE public.site_layout_version_assignments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.layout_version_migrations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p5_layout_version_catalog_select ON public.layout_version_catalog;
DROP POLICY IF EXISTS p5_layout_version_catalog_manage ON public.layout_version_catalog;
DROP POLICY IF EXISTS p5_site_layout_version_assignments_select ON public.site_layout_version_assignments;
DROP POLICY IF EXISTS p5_site_layout_version_assignments_manage ON public.site_layout_version_assignments;
DROP POLICY IF EXISTS p5_layout_version_migrations_select ON public.layout_version_migrations;
DROP POLICY IF EXISTS p5_layout_version_migrations_insert ON public.layout_version_migrations;

CREATE POLICY p5_layout_version_catalog_select
ON public.layout_version_catalog
FOR SELECT
USING (
  is_published = true
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p5_layout_version_catalog_manage
ON public.layout_version_catalog
FOR ALL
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

CREATE POLICY p5_site_layout_version_assignments_select
ON public.site_layout_version_assignments
FOR SELECT
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
  )
);

CREATE POLICY p5_site_layout_version_assignments_manage
ON public.site_layout_version_assignments
FOR ALL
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

CREATE POLICY p5_layout_version_migrations_select
ON public.layout_version_migrations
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

CREATE POLICY p5_layout_version_migrations_insert
ON public.layout_version_migrations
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

COMMIT;
