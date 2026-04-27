-- Per-memorial "family" flag.
--
-- Adds an `is_family` boolean to `site_memberships` so each memorial site can
-- mark a subset of its members as family. Family is a flag, not a canonical
-- role (see AGENTS.md): a user's role still controls permissions; the family
-- flag controls visibility of family-only content. Visitors (users without a
-- `site_memberships` row) cannot be marked family directly -- the management
-- action will auto-create a `contributor` membership before setting the flag.
--
-- Idempotent: uses ADD COLUMN IF NOT EXISTS so re-running is a no-op.

ALTER TABLE IF EXISTS public.site_memberships
  ADD COLUMN IF NOT EXISTS is_family BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_site_memberships_site_family
  ON public.site_memberships(site_id)
  WHERE is_family = true;
