-- Phase 5 foundation: platform-managed theme catalog and per-site assignment/pinning

BEGIN;

CREATE TABLE IF NOT EXISTS public.theme_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  description TEXT,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_theme_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  theme_id UUID NOT NULL REFERENCES public.theme_catalog(id) ON DELETE RESTRICT,
  pinned BOOLEAN NOT NULL DEFAULT true,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT site_theme_assignments_unique_site UNIQUE (site_id)
);

CREATE INDEX IF NOT EXISTS idx_theme_catalog_published
  ON public.theme_catalog(is_published);
CREATE INDEX IF NOT EXISTS idx_site_theme_assignments_site_id
  ON public.site_theme_assignments(site_id);
CREATE INDEX IF NOT EXISTS idx_site_theme_assignments_theme_id
  ON public.site_theme_assignments(theme_id);

INSERT INTO public.theme_catalog (key, display_name, description, is_published)
VALUES (
  'legacy-classic',
  'Legacy Classic',
  'Baseline memorial design cloned from the initial Peter Nelson implementation.',
  true
)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.theme_catalog (key, display_name, description, is_published)
VALUES (
  'warm-remembrance',
  'Warm Remembrance',
  'A warmer accent palette for memorial surfaces while preserving current layout structure.',
  true
)
ON CONFLICT (key) DO NOTHING;

WITH fallback_theme AS (
  SELECT id
  FROM public.theme_catalog
  WHERE key = 'legacy-classic'
  LIMIT 1
)
INSERT INTO public.site_theme_assignments (site_id, theme_id, pinned)
SELECT s.id, fallback_theme.id, true
FROM public.sites s
JOIN fallback_theme ON true
ON CONFLICT (site_id) DO NOTHING;

ALTER TABLE public.theme_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_theme_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.theme_catalog FORCE ROW LEVEL SECURITY;
ALTER TABLE public.site_theme_assignments FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p5_theme_catalog_select ON public.theme_catalog;
DROP POLICY IF EXISTS p5_theme_catalog_manage ON public.theme_catalog;
DROP POLICY IF EXISTS p5_site_theme_assignments_select ON public.site_theme_assignments;
DROP POLICY IF EXISTS p5_site_theme_assignments_manage ON public.site_theme_assignments;

CREATE POLICY p5_theme_catalog_select
ON public.theme_catalog
FOR SELECT
USING (
  is_published = true
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p5_theme_catalog_manage
ON public.theme_catalog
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

CREATE POLICY p5_site_theme_assignments_select
ON public.site_theme_assignments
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

CREATE POLICY p5_site_theme_assignments_manage
ON public.site_theme_assignments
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

COMMIT;
