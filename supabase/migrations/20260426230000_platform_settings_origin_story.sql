-- Phase: Origin Story becomes a platform-global record (not per-site).
--
-- Adds `public.platform_settings` (a single global key/value table for
-- platform-owned copy and toggles, starting with origin-story content) and
-- removes the per-site `origin_story_*` and `support_prompt_mode` rows from
-- `public.site_settings` so origin-story copy can no longer be edited per
-- memorial.
--
-- Storage choice (A) per the design brief: a dedicated platform-global
-- key/value table. We do not adopt the "reserved canonical site row"
-- alternative because no canonical site is identifiable by convention today.
--
-- Data migration: there is no unambiguous canonical site to source copy
-- from, so this migration intentionally creates the table empty. Platform
-- Owner / Platform Admin must re-enter origin-story copy from
-- `/platform-admin/origin-story` after deploying this migration. Any
-- previously-saved per-site copy is dropped from `site_settings`.

CREATE TABLE IF NOT EXISTS public.platform_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  description TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

-- Reads: anyone (incl. anon) can read. Origin story is public copy that
-- renders on the canonical homepage, footer, and /our-story page. The app
-- layer further gates rendering by host scope.
DROP POLICY IF EXISTS p_platform_settings_select_public ON public.platform_settings;
CREATE POLICY p_platform_settings_select_public
  ON public.platform_settings
  FOR SELECT
  TO public
  USING (TRUE);

-- Writes: only Platform Owner / Platform Admin (active, not suspended).
DROP POLICY IF EXISTS p_platform_settings_write_platform ON public.platform_settings;
CREATE POLICY p_platform_settings_write_platform
  ON public.platform_settings
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.platform_memberships pm
      WHERE pm.user_id = auth.uid()
        AND pm.role IN ('platform_owner', 'platform_admin')
        AND pm.suspended_at IS NULL
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.platform_memberships pm
      WHERE pm.user_id = auth.uid()
        AND pm.role IN ('platform_owner', 'platform_admin')
        AND pm.suspended_at IS NULL
    )
  );

-- Drop per-site origin-story rows. The canonical platform homepage now reads
-- from `platform_settings`; tenant memorial homepages no longer render the
-- origin-story module at all.
DELETE FROM public.site_settings
WHERE key IN (
  'origin_story_home_visibility',
  'origin_story_create_visibility',
  'origin_story_donation_visibility',
  'origin_story_home_title',
  'origin_story_home_excerpt',
  'origin_story_page_title',
  'origin_story_page_body',
  'origin_story_light_reference',
  'support_prompt_mode'
);
