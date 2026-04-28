-- Activity log for tracking site health metrics
CREATE TABLE IF NOT EXISTS public.site_activity_log (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  site_id uuid NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action_type text NOT NULL,
  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_site_activity_log_site_id ON public.site_activity_log(site_id);
CREATE INDEX IF NOT EXISTS idx_site_activity_log_created_at ON public.site_activity_log(created_at);

ALTER TABLE public.sites
  ADD COLUMN IF NOT EXISTS last_admin_activity_at timestamptz,
  ADD COLUMN IF NOT EXISTS reminder_sent_at timestamptz;

-- RLS
ALTER TABLE public.site_activity_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Platform admins can view site activity logs"
  ON public.site_activity_log
  FOR SELECT
  USING (
    public.has_platform_role(auth.uid(), ARRAY['platform_owner', 'platform_admin']::public.platform_role[])
  );

CREATE POLICY "Service role can manage site activity logs"
  ON public.site_activity_log
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

-- Trigger to update last_admin_activity_at on sites
CREATE OR REPLACE FUNCTION public.update_site_last_admin_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.sites
  SET last_admin_activity_at = NOW()
  WHERE id = NEW.site_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_site_activity_log_update_last_activity
AFTER INSERT ON public.site_activity_log
FOR EACH ROW
EXECUTE FUNCTION public.update_site_last_admin_activity();

-- Auto-log media uploads to site_activity_log
CREATE OR REPLACE FUNCTION public.log_media_to_site_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.site_activity_log (site_id, actor_id, action_type, metadata)
  VALUES (NEW.site_id, NEW.user_id, 'media_upload', jsonb_build_object('media_id', NEW.id, 'media_type', NEW.media_type));
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_media_insert_site_activity
AFTER INSERT ON public.media
FOR EACH ROW
EXECUTE FUNCTION public.log_media_to_site_activity();

-- Auto-log message creation to site_activity_log
CREATE OR REPLACE FUNCTION public.log_message_to_site_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.site_activity_log (site_id, actor_id, action_type, metadata)
  VALUES (NEW.site_id, NEW.user_id, 'message_created', jsonb_build_object('message_id', NEW.id));
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_message_insert_site_activity
AFTER INSERT ON public.messages
FOR EACH ROW
EXECUTE FUNCTION public.log_message_to_site_activity();

-- Auto-log timeline event creation to site_activity_log
CREATE OR REPLACE FUNCTION public.log_timeline_event_to_site_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.site_activity_log (site_id, actor_id, action_type, metadata)
  VALUES (NEW.site_id, NULL, 'timeline_event_added', jsonb_build_object('event_id', NEW.id, 'title', NEW.title));
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_timeline_event_insert_site_activity
AFTER INSERT ON public.timeline_events
FOR EACH ROW
EXECUTE FUNCTION public.log_timeline_event_to_site_activity();
