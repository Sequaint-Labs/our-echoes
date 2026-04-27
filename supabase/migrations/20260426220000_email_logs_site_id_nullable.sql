-- Allow email_logs.site_id to be NULL for platform-level transactional sends
-- (e.g. admin "Send Test Email", platform-wide notifications) that are not
-- scoped to a memorial site. Existing RLS already grants Platform Owner /
-- Platform Admin SELECT regardless of site_id, so NULL-site rows remain
-- visible to platform admins.

ALTER TABLE IF EXISTS public.email_logs
  ALTER COLUMN site_id DROP NOT NULL;
