-- Phase 13: Platform user deletion - content preservation FK adjustments.
--
-- When a Platform Owner / Platform Admin deletes a user account from
-- /platform-admin/users, we want the auth user, profile row, and platform/site
-- memberships to be removed, but we want to PRESERVE user-authored content
-- (media, messages, comments) so memorial sites do not lose tributes/photos
-- contributed by that user. The bootstrap schema declared these tables with
-- ON DELETE CASCADE on user_id, which would destroy the content along with
-- the profile. This migration:
--
--   1. Drops NOT NULL on media.user_id, messages.user_id, comments.user_id
--      so the row can survive with a NULL author.
--   2. Re-points the FK from ON DELETE CASCADE to ON DELETE SET NULL so the
--      database itself preserves content when the profile row goes away.
--
-- Tables that already use ON DELETE SET NULL (timeline_events.user_id,
-- site_analytics.user_id, activity_logs.user_id, feedback.user_id,
-- email_logs.recipient_user_id) are unaffected.
--
-- Tables that should stay CASCADE because they are reactions / not content
-- (hearts.user_id -> auth.users) are unaffected.
--
-- Membership tables (platform_memberships, site_memberships) keep their
-- ON DELETE CASCADE on user_id; deleting a user must clean up access grants.

BEGIN;

-- Helper: safely drop a constraint by name, ignoring missing.
DO $$
BEGIN
  -- media.user_id
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = 'public' AND table_name = 'media' AND constraint_name = 'media_user_id_fkey'
  ) THEN
    EXECUTE 'ALTER TABLE public.media DROP CONSTRAINT media_user_id_fkey';
  END IF;

  -- messages.user_id
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = 'public' AND table_name = 'messages' AND constraint_name = 'messages_user_id_fkey'
  ) THEN
    EXECUTE 'ALTER TABLE public.messages DROP CONSTRAINT messages_user_id_fkey';
  END IF;

  -- comments.user_id
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = 'public' AND table_name = 'comments' AND constraint_name = 'comments_user_id_fkey'
  ) THEN
    EXECUTE 'ALTER TABLE public.comments DROP CONSTRAINT comments_user_id_fkey';
  END IF;
END $$;

ALTER TABLE public.media   ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.messages ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.comments ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.media
  ADD CONSTRAINT media_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.messages
  ADD CONSTRAINT messages_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.comments
  ADD CONSTRAINT comments_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.media.user_id IS
  'Author profile id. NULL means the author was a deleted account; row is preserved.';
COMMENT ON COLUMN public.messages.user_id IS
  'Author profile id. NULL means the author was a deleted account; row is preserved.';
COMMENT ON COLUMN public.comments.user_id IS
  'Author profile id. NULL means the author was a deleted account; row is preserved.';

COMMIT;
