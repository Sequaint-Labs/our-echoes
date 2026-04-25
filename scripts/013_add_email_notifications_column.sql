-- Add email_notifications preference column to profiles table
-- Defaults to true so users receive notifications by default

ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS email_notifications boolean DEFAULT true NOT NULL;

-- Add a comment for documentation
COMMENT ON COLUMN public.profiles.email_notifications IS 'Whether the user wants to receive email notifications for comments, hearts, and moderation status changes';
