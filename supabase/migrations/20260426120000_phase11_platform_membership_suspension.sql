-- Phase 11: Platform admin lifecycle (suspend / reinstate).
--
-- Adds a nullable suspended_at timestamp to platform_memberships so that a
-- Platform Owner can temporarily revoke platform-level access for another
-- Platform Owner/Admin without losing their per-memorial memberships.
-- `hasPlatformManagementRole` (lib/authz/memberships.ts) treats any row with
-- suspended_at IS NOT NULL as inactive.

alter table public.platform_memberships
  add column if not exists suspended_at timestamptz null;

create index if not exists platform_memberships_active_role_idx
  on public.platform_memberships (role)
  where suspended_at is null;

comment on column public.platform_memberships.suspended_at is
  'When set, this platform membership is suspended and authz helpers treat it as inactive. Cleared on reinstate.';
