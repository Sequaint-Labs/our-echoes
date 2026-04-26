-- Collapse `memorial_owner` into `memorial_admin` and add per-site
-- `is_unmoderated` flag.
--
-- Two related schema changes that ship together:
--
-- 1. Memorial-tier role consolidation. The `memorial_owner` / `memorial_admin`
--    distinction is being removed in favour of a single canonical
--    `memorial_admin` role per site (see ADR-0006). All existing
--    `memorial_owner` rows in `site_memberships` are rewritten to
--    `memorial_admin`, and a CHECK constraint blocks any future inserts of
--    the `memorial_owner` literal so application code (and any stray
--    historical helper) can no longer reintroduce it.
--
--    We deliberately leave the `public.memorial_role` enum *type* intact
--    with all three values. Dropping an enum value in Postgres requires a
--    rename-and-rebuild that would cascade through `has_site_role(..., role[])`
--    and every RLS policy currently referencing the enum literal — a much
--    larger change for no functional gain. The CHECK constraint enforces the
--    same invariant without rebuilding the type.
--
-- 2. Per-site `is_unmoderated` flag on `site_memberships`. Mirrors the
--    `is_family` flag added in `20260426234500_site_memberships_is_family.sql`.
--    A user marked unmoderated on a site has their submitted media /
--    messages / comments auto-approved (status='approved') instead of going
--    to the moderation queue. Independent of role and family flag.
--
-- Idempotent: ADD COLUMN IF NOT EXISTS, DROP CONSTRAINT IF EXISTS, etc.

BEGIN;

UPDATE public.site_memberships
   SET role = 'memorial_admin'::public.memorial_role
 WHERE role = 'memorial_owner'::public.memorial_role;

ALTER TABLE public.site_memberships
  DROP CONSTRAINT IF EXISTS site_memberships_role_no_memorial_owner;

ALTER TABLE public.site_memberships
  ADD CONSTRAINT site_memberships_role_no_memorial_owner
  CHECK (role <> 'memorial_owner'::public.memorial_role);

ALTER TABLE IF EXISTS public.site_memberships
  ADD COLUMN IF NOT EXISTS is_unmoderated BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_site_memberships_site_unmoderated
  ON public.site_memberships(site_id)
  WHERE is_unmoderated = true;

COMMIT;
