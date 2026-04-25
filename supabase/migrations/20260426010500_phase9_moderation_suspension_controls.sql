-- Phase 9: policy enforcement and account moderation controls.
-- Adds profile suspension state and moderation action audit records.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'moderation_reason_code') THEN
    CREATE TYPE public.moderation_reason_code AS ENUM (
      'abusive_behavior',
      'harassment',
      'hate_speech',
      'spam',
      'impersonation',
      'illegal_content',
      'other_policy_violation',
      'appeal_upheld',
      'manual_review_cleared',
      'owner_override'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_moderation_action_type') THEN
    CREATE TYPE public.user_moderation_action_type AS ENUM ('suspend', 'reactivate');
  END IF;
END
$$;

ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suspension_reason_code public.moderation_reason_code,
  ADD COLUMN IF NOT EXISTS suspension_reason_note TEXT,
  ADD COLUMN IF NOT EXISTS suspended_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS suspension_updated_at TIMESTAMPTZ;

ALTER TABLE IF EXISTS public.profiles
  DROP CONSTRAINT IF EXISTS profiles_suspension_consistency;

ALTER TABLE IF EXISTS public.profiles
  ADD CONSTRAINT profiles_suspension_consistency
  CHECK (
    (
      is_suspended = true
      AND suspended_at IS NOT NULL
      AND suspension_reason_code IS NOT NULL
      AND suspended_by IS NOT NULL
    )
    OR (
      is_suspended = false
      AND suspended_at IS NULL
      AND suspension_reason_code IS NULL
      AND suspension_reason_note IS NULL
      AND suspended_by IS NULL
    )
  );

CREATE INDEX IF NOT EXISTS idx_profiles_is_suspended ON public.profiles(is_suspended);
CREATE INDEX IF NOT EXISTS idx_profiles_suspension_updated_at ON public.profiles(suspension_updated_at DESC);

CREATE TABLE IF NOT EXISTS public.user_moderation_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action_type public.user_moderation_action_type NOT NULL,
  reason_code public.moderation_reason_code NOT NULL,
  reason_note TEXT,
  acted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  acted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_moderation_actions_target_user
  ON public.user_moderation_actions(target_user_id, acted_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_moderation_actions_actor
  ON public.user_moderation_actions(acted_by, acted_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_moderation_actions_action
  ON public.user_moderation_actions(action_type, acted_at DESC);

ALTER TABLE IF EXISTS public.user_moderation_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.user_moderation_actions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p9_user_moderation_actions_select ON public.user_moderation_actions;
DROP POLICY IF EXISTS p9_user_moderation_actions_insert ON public.user_moderation_actions;

CREATE POLICY p9_user_moderation_actions_select
ON public.user_moderation_actions
FOR SELECT
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p9_user_moderation_actions_insert
ON public.user_moderation_actions
FOR INSERT
WITH CHECK (
  acted_by = auth.uid()
  AND public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

GRANT SELECT, INSERT ON TABLE public.user_moderation_actions TO authenticated;

COMMIT;
