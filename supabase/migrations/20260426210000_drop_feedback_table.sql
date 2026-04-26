-- Drop the legacy feedback table.
--
-- The in-app feedback dialog now sends feedback directly to PostHog as a
-- `feedback_submitted` event (see lib/analytics/feedback-events.mjs and
-- components/feedback/feedback-dialog.tsx). PostHog is now the source of
-- truth for user feedback, so the Supabase-backed feedback table, its RLS
-- policies, indexes, and the platform-admin DB-backed feedback queue have
-- all been removed. This migration drops the table itself.
--
-- Dropping the table cascades:
--   - all RLS policies attached to it (feedback_insert_public,
--     feedback_select_admin, feedback_update_admin, feedback_delete_admin,
--     p3_feedback_insert, p3_feedback_select, p3_feedback_update,
--     p3_feedback_delete)
--   - the site_id FK to public.sites(id) added in the bootstrap migration
--   - indexes idx_feedback_status, idx_feedback_created_at, idx_feedback_site_id

DROP TABLE IF EXISTS public.feedback CASCADE;
