
-- ===== BEGIN 001_create_schema.sql =====
-- Peter Norman Tudhope Nelson Memorial Database Schema
-- This script creates all necessary tables for the memorial website

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create enum types
CREATE TYPE content_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE visibility_type AS ENUM ('public', 'family_only');
CREATE TYPE media_type AS ENUM ('photo', 'video');
CREATE TYPE content_type AS ENUM ('media', 'message');

-- Profiles table (extends auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  is_admin BOOLEAN DEFAULT FALSE,
  is_family BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Media table (photos and videos)
CREATE TABLE IF NOT EXISTS media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  media_type media_type NOT NULL,
  file_url TEXT NOT NULL,
  thumbnail_url TEXT,
  visibility visibility_type DEFAULT 'public',
  status content_status DEFAULT 'pending',
  rejection_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Messages table (written tributes)
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  visibility visibility_type DEFAULT 'public',
  status content_status DEFAULT 'pending',
  rejection_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Comments table
CREATE TABLE IF NOT EXISTS comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content_type content_type NOT NULL,
  content_id UUID NOT NULL,
  comment_text TEXT NOT NULL,
  status content_status DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Timeline events table (admin-managed)
CREATE TABLE IF NOT EXISTS timeline_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  event_date DATE NOT NULL,
  image_url TEXT,
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Site analytics table
CREATE TABLE IF NOT EXISTS site_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  page_path TEXT NOT NULL,
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_media_user_id ON media(user_id);
CREATE INDEX IF NOT EXISTS idx_media_status ON media(status);
CREATE INDEX IF NOT EXISTS idx_media_visibility ON media(visibility);
CREATE INDEX IF NOT EXISTS idx_messages_user_id ON messages(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(status);
CREATE INDEX IF NOT EXISTS idx_comments_content ON comments(content_type, content_id);
CREATE INDEX IF NOT EXISTS idx_comments_user_id ON comments(user_id);
CREATE INDEX IF NOT EXISTS idx_timeline_date ON timeline_events(event_date);
CREATE INDEX IF NOT EXISTS idx_analytics_created ON site_analytics(created_at);

-- Enable Row Level Security on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE media ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE timeline_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_analytics ENABLE ROW LEVEL SECURITY;

-- Profiles RLS Policies
-- Everyone can view profiles
CREATE POLICY "profiles_select_public" ON profiles FOR SELECT USING (true);

-- Users can update their own profile
CREATE POLICY "profiles_update_own" ON profiles FOR UPDATE USING (auth.uid() = id);

-- Users can insert their own profile
CREATE POLICY "profiles_insert_own" ON profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- Media RLS Policies
-- Public can view approved public media
CREATE POLICY "media_select_approved_public" ON media FOR SELECT 
  USING (
    (status = 'approved' AND visibility = 'public')
    OR (auth.uid() = user_id)  -- Users can see their own content
    OR (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true))  -- Admins can see all
    OR (status = 'approved' AND visibility = 'family_only' AND EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND (is_family = true OR is_admin = true)))  -- Family can see family_only
  );

-- Users can insert their own media
CREATE POLICY "media_insert_own" ON media FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own media, admins can update any
CREATE POLICY "media_update" ON media FOR UPDATE 
  USING (
    auth.uid() = user_id 
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- Users can delete their own media, admins can delete any
CREATE POLICY "media_delete" ON media FOR DELETE 
  USING (
    auth.uid() = user_id 
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- Messages RLS Policies
-- Public can view approved public messages
CREATE POLICY "messages_select_approved_public" ON messages FOR SELECT 
  USING (
    (status = 'approved' AND visibility = 'public')
    OR (auth.uid() = user_id)
    OR (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true))
    OR (status = 'approved' AND visibility = 'family_only' AND EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND (is_family = true OR is_admin = true)))
  );

-- Users can insert their own messages
CREATE POLICY "messages_insert_own" ON messages FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own messages, admins can update any
CREATE POLICY "messages_update" ON messages FOR UPDATE 
  USING (
    auth.uid() = user_id 
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- Users can delete their own messages, admins can delete any
CREATE POLICY "messages_delete" ON messages FOR DELETE 
  USING (
    auth.uid() = user_id 
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- Comments RLS Policies
-- Public can view approved comments on approved content
CREATE POLICY "comments_select_approved" ON comments FOR SELECT 
  USING (
    status = 'approved'
    OR auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- Users can insert their own comments
CREATE POLICY "comments_insert_own" ON comments FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own comments, admins can update any
CREATE POLICY "comments_update" ON comments FOR UPDATE 
  USING (
    auth.uid() = user_id 
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- Users can delete their own comments, admins can delete any
CREATE POLICY "comments_delete" ON comments FOR DELETE 
  USING (
    auth.uid() = user_id 
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- Timeline Events RLS Policies
-- Everyone can view timeline events
CREATE POLICY "timeline_select_public" ON timeline_events FOR SELECT USING (true);

-- Only admins can manage timeline events
CREATE POLICY "timeline_insert_admin" ON timeline_events FOR INSERT 
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true));

CREATE POLICY "timeline_update_admin" ON timeline_events FOR UPDATE 
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true));

CREATE POLICY "timeline_delete_admin" ON timeline_events FOR DELETE 
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true));

-- Site Analytics RLS Policies
-- Anyone can insert analytics (for tracking)
CREATE POLICY "analytics_insert_public" ON site_analytics FOR INSERT WITH CHECK (true);

-- Only admins can view analytics
CREATE POLICY "analytics_select_admin" ON site_analytics FOR SELECT 
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true));

-- Create function to handle new user registration
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_email TEXT := 'btnelson@gmail.com';
BEGIN
  INSERT INTO public.profiles (id, email, full_name, is_admin, is_family)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NULL),
    NEW.email = admin_email,  -- Auto-grant admin to specified email
    NEW.email = admin_email   -- Admin is also family by default
  )
  ON CONFLICT (id) DO NOTHING;
  
  RETURN NEW;
END;
$$;

-- Create trigger for new user registration
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for updated_at
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_media_updated_at
  BEFORE UPDATE ON media
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_messages_updated_at
  BEFORE UPDATE ON messages
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_timeline_events_updated_at
  BEFORE UPDATE ON timeline_events
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Insert initial timeline events for Peter Nelson
INSERT INTO timeline_events (title, description, event_date, display_order) VALUES
  ('Born in South Africa', 'Peter Norman Tudhope Nelson was born', '1952-06-16', 1),
  ('A Life Well Lived', 'Peter lived a full life, touching many hearts along the way', '2000-01-01', 50),
  ('Passed Away', 'Peter passed away peacefully, leaving behind a legacy of love', '2026-03-24', 100);

-- ===== END 001_create_schema.sql =====

-- ===== BEGIN 002_seed_timeline.sql =====
-- Seed initial timeline events for Peter Norman Tudhope Nelson
-- Born: 16 June 1952 - Passed: 24 March 2026

INSERT INTO timeline_events (event_date, title, description, display_order) VALUES
('1952-06-16', 'Born in South Africa', 'Peter Norman Tudhope Nelson was born on 16 June 1952.', 1),
('2026-03-24', 'Passed Away', 'Peter passed away peacefully on 24 March 2026, surrounded by loved ones.', 100)
ON CONFLICT DO NOTHING;

-- ===== END 002_seed_timeline.sql =====

-- ===== BEGIN 003_setup_storage.sql =====
-- Create storage bucket for media uploads
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'memorial-media',
  'memorial-media',
  true,
  52428800, -- 50MB limit
  ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']
)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for memorial-media bucket
-- Allow anyone to view approved public media
CREATE POLICY "Public media are viewable by everyone"
ON storage.objects FOR SELECT
USING (bucket_id = 'memorial-media');

-- Allow authenticated users to upload
CREATE POLICY "Authenticated users can upload media"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'memorial-media' 
  AND auth.role() = 'authenticated'
);

-- Allow users to update their own uploads
CREATE POLICY "Users can update their own media"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'memorial-media' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow users to delete their own uploads
CREATE POLICY "Users can delete their own media"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'memorial-media' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- ===== END 003_setup_storage.sql =====

-- ===== BEGIN 005_add_event_type_column.sql =====
-- Add event_type column to timeline_events table
ALTER TABLE timeline_events 
ADD COLUMN IF NOT EXISTS event_type text DEFAULT 'milestone';

-- Update existing events with appropriate types
UPDATE timeline_events 
SET event_type = 'birth' 
WHERE title ILIKE '%born%' OR description ILIKE '%born%';

UPDATE timeline_events 
SET event_type = 'milestone' 
WHERE event_type IS NULL OR event_type = '';

-- ===== END 005_add_event_type_column.sql =====

-- ===== BEGIN 004_update_timeline_events.sql =====
-- Update existing timeline events with event_type

UPDATE timeline_events 
SET event_type = 'birth' 
WHERE title LIKE '%Born%';

UPDATE timeline_events 
SET event_type = 'milestone' 
WHERE title LIKE '%Passed%';

-- ===== END 004_update_timeline_events.sql =====

-- ===== BEGIN 006_multiple_admins_family.sql =====
-- Update the handle_new_user function to support multiple admin and family emails
-- Admins and family members can also be set manually via the admin panel

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- Add admin email addresses here (comma separated in the array)
  admin_emails TEXT[] := ARRAY['btnelson@gmail.com'];
  -- Add family email addresses here (they can see family-only content)
  family_emails TEXT[] := ARRAY['btnelson@gmail.com'];
  is_admin_user BOOLEAN;
  is_family_user BOOLEAN;
BEGIN
  -- Check if the new user's email is in the admin list
  is_admin_user := NEW.email = ANY(admin_emails);
  
  -- Check if the new user's email is in the family list (admins are also family)
  is_family_user := is_admin_user OR NEW.email = ANY(family_emails);
  
  INSERT INTO public.profiles (id, email, full_name, is_admin, is_family)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NULL),
    is_admin_user,
    is_family_user
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
    -- Don't override existing admin/family status on conflict
    is_admin = profiles.is_admin OR EXCLUDED.is_admin,
    is_family = profiles.is_family OR EXCLUDED.is_family;
  
  RETURN NEW;
END;
$$;

-- ===== END 006_multiple_admins_family.sql =====

-- ===== BEGIN 008_timeline_link_media.sql =====
-- Optional link from timeline events to approved gallery media (shown on public timeline).
-- Run after 001_create_schema.sql. Takes precedence over image_url when set.

ALTER TABLE timeline_events
  ADD COLUMN IF NOT EXISTS linked_media_id UUID REFERENCES media(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_timeline_events_linked_media_id
  ON timeline_events(linked_media_id)
  WHERE linked_media_id IS NOT NULL;

COMMENT ON COLUMN timeline_events.linked_media_id IS
  'Gallery media to display for this event; public timeline uses file_url from this row when visible under RLS.';

-- ===== END 008_timeline_link_media.sql =====

-- ===== BEGIN 009_allow_admin_profile_role_updates.sql =====
-- Allow admins to update profile rows (including role toggles from admin/users UI).
-- Without this policy, RLS blocks updates to users other than auth.uid().
DROP POLICY IF EXISTS "profiles_update_admin" ON profiles;

CREATE POLICY "profiles_update_admin"
ON profiles
FOR UPDATE
USING (
  EXISTS (
    SELECT 1
    FROM profiles
    WHERE id = auth.uid()
      AND is_admin = true
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM profiles
    WHERE id = auth.uid()
      AND is_admin = true
  )
);

-- ===== END 009_allow_admin_profile_role_updates.sql =====

-- ===== BEGIN 010_add_heif_support.sql =====
-- Add HEIF/HEIC support to storage bucket
-- These formats are commonly used by iPhones and modern cameras

UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'image/jpeg',
  'image/png', 
  'image/gif',
  'image/webp',
  'image/heif',
  'image/heic',
  'video/mp4',
  'video/webm',
  'video/quicktime'
]
WHERE id = 'memorial-media';

-- ===== END 010_add_heif_support.sql =====

-- ===== BEGIN 011_add_media_location_date.sql =====
-- Add location and photo_date columns to media table
-- photo_date is a text field to allow approximate dates like "Summer 1985" or "1990s"

ALTER TABLE media 
ADD COLUMN IF NOT EXISTS location text,
ADD COLUMN IF NOT EXISTS photo_date text,
ADD COLUMN IF NOT EXISTS is_date_approximate boolean DEFAULT false;

-- Add comments for clarity
COMMENT ON COLUMN media.location IS 'Location where the photo/video was taken';
COMMENT ON COLUMN media.photo_date IS 'Date when the photo/video was taken - can be approximate like "Summer 1985"';
COMMENT ON COLUMN media.is_date_approximate IS 'Whether the photo_date is an estimate/approximate';

-- ===== END 011_add_media_location_date.sql =====

-- ===== BEGIN 012_create_hearts_table.sql =====
-- Create hearts table for tracking user hearts on media, messages, and comments
CREATE TABLE IF NOT EXISTS hearts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK (content_type IN ('media', 'message', 'comment')),
  content_id uuid NOT NULL,
  created_at timestamptz DEFAULT now(),
  
  -- Ensure a user can only heart an item once
  UNIQUE(user_id, content_type, content_id)
);

-- Create indexes for efficient querying
CREATE INDEX IF NOT EXISTS hearts_content_idx ON hearts(content_type, content_id);
CREATE INDEX IF NOT EXISTS hearts_user_idx ON hearts(user_id);

-- Enable RLS
ALTER TABLE hearts ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can view hearts
CREATE POLICY "hearts_select_public" ON hearts
  FOR SELECT USING (true);

-- Policy: Authenticated users can insert their own hearts
CREATE POLICY "hearts_insert_own" ON hearts
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Policy: Users can delete their own hearts (unheart)
CREATE POLICY "hearts_delete_own" ON hearts
  FOR DELETE USING (auth.uid() = user_id);

-- ===== END 012_create_hearts_table.sql =====

-- ===== BEGIN 013_add_email_notifications_column.sql =====
-- Add email_notifications preference column to profiles table
-- Defaults to true so users receive notifications by default

ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS email_notifications boolean DEFAULT true NOT NULL;

-- Add a comment for documentation
COMMENT ON COLUMN public.profiles.email_notifications IS 'Whether the user wants to receive email notifications for comments, hearts, and moderation status changes';

-- ===== END 013_add_email_notifications_column.sql =====

-- ===== BEGIN 014_create_logs_tables.sql =====
-- Email logs table to track all sent emails
CREATE TABLE IF NOT EXISTS email_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_email TEXT NOT NULL,
  recipient_user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  email_type TEXT NOT NULL, -- 'status_change', 'new_comment', 'new_heart', etc.
  status TEXT NOT NULL DEFAULT 'sent', -- 'sent', 'failed'
  error_message TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Activity logs table to track user actions
CREATE TABLE IF NOT EXISTS activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  user_name TEXT, -- Store name at time of action in case profile changes
  action TEXT NOT NULL, -- 'upload_media', 'post_message', 'comment', 'heart', 'sign_in', etc.
  target_type TEXT, -- 'media', 'message', 'comment', 'profile', etc.
  target_id UUID,
  details JSONB DEFAULT '{}', -- Additional context like title, description, etc.
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_email_logs_created_at ON email_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_logs_recipient ON email_logs(recipient_user_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_type ON email_logs(email_type);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user ON activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_action ON activity_logs(action);

-- RLS policies - only admins can view logs
ALTER TABLE email_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view email logs"
  ON email_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

CREATE POLICY "Service role can insert email logs"
  ON email_logs FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Admins can view activity logs"
  ON activity_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

CREATE POLICY "Authenticated users can insert activity logs"
  ON activity_logs FOR INSERT
  WITH CHECK (true);

-- ===== END 014_create_logs_tables.sql =====

-- ===== BEGIN create-feedback-table.sql =====
-- Create feedback table for user bug reports and suggestions
CREATE TABLE IF NOT EXISTS feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('bug', 'suggestion', 'other')),
  message TEXT NOT NULL,
  page_url TEXT,
  user_agent TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'resolved')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can insert feedback (even anonymous users)
CREATE POLICY feedback_insert_public ON feedback
  FOR INSERT
  TO public
  WITH CHECK (true);

-- Policy: Only admins can view feedback
CREATE POLICY feedback_select_admin ON feedback
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

-- Policy: Only admins can update feedback (change status)
CREATE POLICY feedback_update_admin ON feedback
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

-- Policy: Only admins can delete feedback
CREATE POLICY feedback_delete_admin ON feedback
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback(status);
CREATE INDEX IF NOT EXISTS idx_feedback_created_at ON feedback(created_at DESC);

-- ===== END create-feedback-table.sql =====

-- ===== BEGIN create-site-settings-table.sql =====
-- Create site_settings table for configurable options
CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;

-- Public can read settings
CREATE POLICY "site_settings_select_public" ON site_settings
  FOR SELECT USING (true);

-- Only admins can update settings
CREATE POLICY "site_settings_update_admin" ON site_settings
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- Only admins can insert settings
CREATE POLICY "site_settings_insert_admin" ON site_settings
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- Insert default settings
INSERT INTO site_settings (key, value, description) VALUES
  ('memory_flip_min_seconds', '3', 'Minimum seconds between memory card flips'),
  ('memory_flip_max_seconds', '6', 'Maximum seconds between memory card flips')
ON CONFLICT (key) DO NOTHING;

-- ===== END create-site-settings-table.sql =====

-- ===== BEGIN create-timeline-event-types-table.sql =====
-- Create timeline_event_types table to store configurable event types with colors
CREATE TABLE IF NOT EXISTS timeline_event_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  value text NOT NULL UNIQUE,
  label text NOT NULL,
  bg_color text NOT NULL DEFAULT 'bg-muted',
  text_color text NOT NULL DEFAULT 'text-muted-foreground',
  border_color text NOT NULL DEFAULT 'border-border',
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

-- Enable RLS
ALTER TABLE timeline_event_types ENABLE ROW LEVEL SECURITY;

-- Everyone can read event types
CREATE POLICY "timeline_event_types_select_public" ON timeline_event_types
  FOR SELECT USING (true);

-- Only admins can manage event types
CREATE POLICY "timeline_event_types_insert_admin" ON timeline_event_types
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

CREATE POLICY "timeline_event_types_update_admin" ON timeline_event_types
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

CREATE POLICY "timeline_event_types_delete_admin" ON timeline_event_types
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- Insert default event types
INSERT INTO timeline_event_types (value, label, bg_color, text_color, border_color, display_order) VALUES
  ('birth', 'Birth', 'bg-sky-100', 'text-sky-900', 'border-sky-200/80', 1),
  ('death', 'Death', 'bg-stone-200', 'text-stone-800', 'border-stone-300/80', 2),
  ('marriage', 'Marriage', 'bg-rose-100', 'text-rose-900', 'border-rose-200/80', 3),
  ('child_birth', 'Child''s birth', 'bg-violet-100', 'text-violet-900', 'border-violet-200/80', 4),
  ('grandchild_birth', 'Grandchild''s birth', 'bg-fuchsia-100', 'text-fuchsia-900', 'border-fuchsia-200/80', 5),
  ('milestone', 'Milestone', 'bg-amber-100', 'text-amber-950', 'border-amber-200/80', 6),
  ('education', 'Education', 'bg-indigo-100', 'text-indigo-900', 'border-indigo-200/80', 7),
  ('career', 'Career', 'bg-slate-200', 'text-slate-900', 'border-slate-300/80', 8),
  ('retirement', 'Retirement', 'bg-emerald-100', 'text-emerald-900', 'border-emerald-200/80', 9),
  ('travel', 'Travel & moves', 'bg-cyan-100', 'text-cyan-900', 'border-cyan-200/80', 10),
  ('faith', 'Faith & community', 'bg-amber-50', 'text-amber-950', 'border-amber-200/70', 11),
  ('other', 'Other', 'bg-muted', 'text-muted-foreground', 'border-border', 12)
ON CONFLICT (value) DO NOTHING;

-- Create index for ordering
CREATE INDEX IF NOT EXISTS idx_timeline_event_types_order ON timeline_event_types(display_order);

-- ===== END create-timeline-event-types-table.sql =====

-- ===== BEGIN 015_multisite_tenancy_and_rls_foundation.sql =====
-- Phase 3: tenant schema, canonical roles, and strict RLS foundation
-- This migration keeps baseline behavior while introducing multisite boundaries.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'platform_role') THEN
    CREATE TYPE public.platform_role AS ENUM ('platform_owner', 'platform_admin');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'memorial_role') THEN
    CREATE TYPE public.memorial_role AS ENUM ('memorial_owner', 'memorial_admin', 'contributor');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.sites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT sites_slug_format CHECK (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$')
);

CREATE TABLE IF NOT EXISTS public.platform_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.platform_role NOT NULL,
  granted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT platform_memberships_unique_user_role UNIQUE (user_id, role)
);

CREATE TABLE IF NOT EXISTS public.site_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.memorial_role NOT NULL,
  granted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT site_memberships_unique_site_user UNIQUE (site_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_sites_slug ON public.sites(slug);
CREATE INDEX IF NOT EXISTS idx_platform_memberships_user ON public.platform_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_platform_memberships_role ON public.platform_memberships(role);
CREATE INDEX IF NOT EXISTS idx_site_memberships_site ON public.site_memberships(site_id);
CREATE INDEX IF NOT EXISTS idx_site_memberships_user ON public.site_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_site_memberships_site_role ON public.site_memberships(site_id, role);

INSERT INTO public.sites (slug, name)
VALUES ('legacy', 'Legacy Memorial Site')
ON CONFLICT (slug) DO NOTHING;

ALTER TABLE IF EXISTS public.media ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.messages ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.comments ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.timeline_events ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.site_analytics ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.hearts ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.feedback ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.activity_logs ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.email_logs ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.site_settings ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.timeline_event_types ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE CASCADE;

DO $$
DECLARE
  legacy_site_id UUID;
BEGIN
  SELECT id INTO legacy_site_id FROM public.sites WHERE slug = 'legacy' LIMIT 1;

  IF legacy_site_id IS NULL THEN
    RAISE EXCEPTION 'Legacy site was not created';
  END IF;

  UPDATE public.media SET site_id = legacy_site_id WHERE site_id IS NULL;
  UPDATE public.messages SET site_id = legacy_site_id WHERE site_id IS NULL;
  UPDATE public.comments SET site_id = legacy_site_id WHERE site_id IS NULL;
  UPDATE public.timeline_events SET site_id = legacy_site_id WHERE site_id IS NULL;
  UPDATE public.site_analytics SET site_id = legacy_site_id WHERE site_id IS NULL;

  IF to_regclass('public.hearts') IS NOT NULL THEN
    UPDATE public.hearts SET site_id = legacy_site_id WHERE site_id IS NULL;
  END IF;

  IF to_regclass('public.feedback') IS NOT NULL THEN
    UPDATE public.feedback SET site_id = legacy_site_id WHERE site_id IS NULL;
  END IF;

  IF to_regclass('public.activity_logs') IS NOT NULL THEN
    UPDATE public.activity_logs SET site_id = legacy_site_id WHERE site_id IS NULL;
  END IF;

  IF to_regclass('public.email_logs') IS NOT NULL THEN
    UPDATE public.email_logs SET site_id = legacy_site_id WHERE site_id IS NULL;
  END IF;

  IF to_regclass('public.site_settings') IS NOT NULL THEN
    UPDATE public.site_settings SET site_id = legacy_site_id WHERE site_id IS NULL;
  END IF;

  IF to_regclass('public.timeline_event_types') IS NOT NULL THEN
    UPDATE public.timeline_event_types SET site_id = legacy_site_id WHERE site_id IS NULL;
  END IF;
END
$$;

ALTER TABLE IF EXISTS public.media ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.messages ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.comments ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.timeline_events ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.site_analytics ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.hearts ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.feedback ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.activity_logs ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.email_logs ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.site_settings ALTER COLUMN site_id SET NOT NULL;
ALTER TABLE IF EXISTS public.timeline_event_types ALTER COLUMN site_id SET NOT NULL;

ALTER TABLE IF EXISTS public.site_settings DROP CONSTRAINT IF EXISTS site_settings_pkey;
ALTER TABLE IF EXISTS public.site_settings ADD CONSTRAINT site_settings_pkey PRIMARY KEY (site_id, key);

ALTER TABLE IF EXISTS public.timeline_event_types DROP CONSTRAINT IF EXISTS timeline_event_types_value_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_timeline_event_types_site_value
  ON public.timeline_event_types(site_id, value);

CREATE INDEX IF NOT EXISTS idx_media_site_id ON public.media(site_id);
CREATE INDEX IF NOT EXISTS idx_messages_site_id ON public.messages(site_id);
CREATE INDEX IF NOT EXISTS idx_comments_site_id ON public.comments(site_id);
CREATE INDEX IF NOT EXISTS idx_timeline_events_site_id ON public.timeline_events(site_id);
CREATE INDEX IF NOT EXISTS idx_site_analytics_site_id ON public.site_analytics(site_id);
CREATE INDEX IF NOT EXISTS idx_hearts_site_id ON public.hearts(site_id);
CREATE INDEX IF NOT EXISTS idx_feedback_site_id ON public.feedback(site_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_site_id ON public.activity_logs(site_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_site_id ON public.email_logs(site_id);
CREATE INDEX IF NOT EXISTS idx_site_settings_site_id ON public.site_settings(site_id);
CREATE INDEX IF NOT EXISTS idx_timeline_event_types_site_id ON public.timeline_event_types(site_id);

INSERT INTO public.platform_memberships (user_id, role, granted_by)
SELECT p.id, 'platform_admin'::public.platform_role, p.id
FROM public.profiles p
WHERE p.is_admin = true
ON CONFLICT (user_id, role) DO NOTHING;

WITH owner_exists AS (
  SELECT 1 AS present
  FROM public.platform_memberships
  WHERE role = 'platform_owner'
  LIMIT 1
),
owner_candidate AS (
  SELECT user_id
  FROM public.platform_memberships
  WHERE role = 'platform_admin'
  ORDER BY created_at
  LIMIT 1
),
owner_fallback AS (
  SELECT id AS user_id
  FROM public.profiles
  ORDER BY created_at
  LIMIT 1
),
owner_choice AS (
  SELECT user_id FROM owner_candidate
  UNION ALL
  SELECT user_id FROM owner_fallback
  WHERE NOT EXISTS (SELECT 1 FROM owner_candidate)
)
INSERT INTO public.platform_memberships (user_id, role, granted_by)
SELECT owner_choice.user_id, 'platform_owner'::public.platform_role, owner_choice.user_id
FROM owner_choice
WHERE NOT EXISTS (SELECT 1 FROM owner_exists)
ON CONFLICT (user_id, role) DO NOTHING;

WITH legacy_site AS (
  SELECT id
  FROM public.sites
  WHERE slug = 'legacy'
  LIMIT 1
),
candidate_users AS (
  SELECT id AS user_id FROM public.profiles
  UNION
  SELECT user_id FROM public.media WHERE user_id IS NOT NULL
  UNION
  SELECT user_id FROM public.messages WHERE user_id IS NOT NULL
  UNION
  SELECT user_id FROM public.comments WHERE user_id IS NOT NULL
  UNION
  SELECT user_id FROM public.hearts WHERE user_id IS NOT NULL
  UNION
  SELECT user_id FROM public.feedback WHERE user_id IS NOT NULL
  UNION
  SELECT user_id FROM public.activity_logs WHERE user_id IS NOT NULL
)
INSERT INTO public.site_memberships (site_id, user_id, role)
SELECT
  legacy_site.id,
  candidate_users.user_id,
  CASE
    WHEN profiles.is_admin THEN 'memorial_admin'::public.memorial_role
    WHEN profiles.is_family THEN 'contributor'::public.memorial_role
    ELSE 'contributor'::public.memorial_role
  END
FROM legacy_site
JOIN candidate_users ON true
LEFT JOIN public.profiles ON profiles.id = candidate_users.user_id
ON CONFLICT (site_id, user_id) DO NOTHING;

WITH legacy_site AS (
  SELECT id
  FROM public.sites
  WHERE slug = 'legacy'
  LIMIT 1
)
INSERT INTO public.site_memberships (site_id, user_id, role, granted_by)
SELECT
  legacy_site.id,
  pm.user_id,
  CASE
    WHEN pm.role = 'platform_owner' THEN 'memorial_owner'::public.memorial_role
    ELSE 'memorial_admin'::public.memorial_role
  END,
  pm.user_id
FROM legacy_site
JOIN public.platform_memberships pm ON pm.role IN ('platform_owner', 'platform_admin')
ON CONFLICT (site_id, user_id)
DO UPDATE SET
  role = EXCLUDED.role,
  updated_at = now();

UPDATE public.sites
SET created_by = (
  SELECT pm.user_id
  FROM public.platform_memberships pm
  WHERE pm.role = 'platform_owner'
  ORDER BY pm.created_at
  LIMIT 1
)
WHERE slug = 'legacy'
  AND created_by IS NULL;

-- Narrow SECURITY DEFINER helpers for RLS checks.
-- We do not introduce exposed SECURITY DEFINER data-access views/functions.
-- If any public views are added later, prefer security_invoker.
CREATE OR REPLACE FUNCTION public.has_platform_role(
  actor_id UUID,
  allowed_roles public.platform_role[]
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    actor_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.platform_memberships pm
      WHERE pm.user_id = actor_id
        AND pm.role = ANY (allowed_roles)
    );
$$;

CREATE OR REPLACE FUNCTION public.has_site_role(
  actor_id UUID,
  target_site_id UUID,
  allowed_roles public.memorial_role[]
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    actor_id IS NOT NULL
    AND target_site_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.site_memberships sm
      WHERE sm.user_id = actor_id
        AND sm.site_id = target_site_id
        AND sm.role = ANY (allowed_roles)
    );
$$;

REVOKE ALL ON FUNCTION public.has_platform_role(UUID, public.platform_role[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_site_role(UUID, UUID, public.memorial_role[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_platform_role(UUID, public.platform_role[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_site_role(UUID, UUID, public.memorial_role[]) TO anon, authenticated;

DO $$
DECLARE
  table_name TEXT;
  policy_row RECORD;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'profiles',
    'sites',
    'platform_memberships',
    'site_memberships',
    'media',
    'messages',
    'comments',
    'timeline_events',
    'site_analytics',
    'hearts',
    'feedback',
    'site_settings',
    'timeline_event_types',
    'email_logs',
    'activity_logs'
  ]
  LOOP
    FOR policy_row IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = table_name
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', policy_row.policyname, table_name);
    END LOOP;
  END LOOP;
END
$$;

ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.platform_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.site_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.media ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.timeline_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.site_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.hearts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.timeline_event_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.email_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.activity_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE IF EXISTS public.profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.sites FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.platform_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.site_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.media FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.messages FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.comments FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.timeline_events FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.site_analytics FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.hearts FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.feedback FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.site_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.timeline_event_types FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.email_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.activity_logs FORCE ROW LEVEL SECURITY;

CREATE POLICY p3_profiles_select_public
ON public.profiles
FOR SELECT
USING (true);

CREATE POLICY p3_profiles_insert_own
ON public.profiles
FOR INSERT
WITH CHECK (auth.uid() = id);

CREATE POLICY p3_profiles_update_own
ON public.profiles
FOR UPDATE
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

CREATE POLICY p3_profiles_update_platform_admin
ON public.profiles
FOR UPDATE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p3_sites_select
ON public.sites
FOR SELECT
USING (
  is_active = true
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    id,
    ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
  )
);

CREATE POLICY p3_sites_insert
ON public.sites
FOR INSERT
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p3_sites_update
ON public.sites
FOR UPDATE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_sites_delete
ON public.sites
FOR DELETE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p3_platform_memberships_select
ON public.platform_memberships
FOR SELECT
USING (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p3_platform_memberships_insert
ON public.platform_memberships
FOR INSERT
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner']::public.platform_role[]
  )
);

CREATE POLICY p3_platform_memberships_update
ON public.platform_memberships
FOR UPDATE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner']::public.platform_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner']::public.platform_role[]
  )
);

CREATE POLICY p3_platform_memberships_delete
ON public.platform_memberships
FOR DELETE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner']::public.platform_role[]
  )
);

CREATE POLICY p3_site_memberships_select
ON public.site_memberships
FOR SELECT
USING (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_site_memberships_insert
ON public.site_memberships
FOR INSERT
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR (
    public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner']::public.memorial_role[]
    )
    AND role <> 'memorial_owner'::public.memorial_role
  )
  OR (
    public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_admin']::public.memorial_role[]
    )
    AND role = 'contributor'::public.memorial_role
  )
);

CREATE POLICY p3_site_memberships_update
ON public.site_memberships
FOR UPDATE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner']::public.memorial_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR (
    public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner']::public.memorial_role[]
    )
    AND role <> 'memorial_owner'::public.memorial_role
  )
);

CREATE POLICY p3_site_memberships_delete
ON public.site_memberships
FOR DELETE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner']::public.memorial_role[]
  )
);

CREATE POLICY p3_media_select
ON public.media
FOR SELECT
USING (
  (status = 'approved' AND visibility = 'public')
  OR auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR (
    status = 'approved'
    AND visibility = 'family_only'
    AND public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_media_insert
ON public.media
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND (
    public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
    OR public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
  )
);

CREATE POLICY p3_media_update
ON public.media
FOR UPDATE
USING (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
)
WITH CHECK (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_media_delete
ON public.media
FOR DELETE
USING (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_messages_select
ON public.messages
FOR SELECT
USING (
  (status = 'approved' AND visibility = 'public')
  OR auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR (
    status = 'approved'
    AND visibility = 'family_only'
    AND public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_messages_insert
ON public.messages
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND (
    public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
    OR public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
  )
);

CREATE POLICY p3_messages_update
ON public.messages
FOR UPDATE
USING (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
)
WITH CHECK (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_messages_delete
ON public.messages
FOR DELETE
USING (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_comments_select
ON public.comments
FOR SELECT
USING (
  status = 'approved'
  OR auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_comments_insert
ON public.comments
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND (
    public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
    OR public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
  )
);

CREATE POLICY p3_comments_update
ON public.comments
FOR UPDATE
USING (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
)
WITH CHECK (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_comments_delete
ON public.comments
FOR DELETE
USING (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_timeline_events_select
ON public.timeline_events
FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM public.sites s
    WHERE s.id = timeline_events.site_id
      AND s.is_active = true
  )
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
  )
);

CREATE POLICY p3_timeline_events_insert
ON public.timeline_events
FOR INSERT
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_timeline_events_update
ON public.timeline_events
FOR UPDATE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_timeline_events_delete
ON public.timeline_events
FOR DELETE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_site_analytics_insert
ON public.site_analytics
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.sites s
    WHERE s.id = site_analytics.site_id
      AND s.is_active = true
  )
);

CREATE POLICY p3_site_analytics_select
ON public.site_analytics
FOR SELECT
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_hearts_select
ON public.hearts
FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM public.sites s
    WHERE s.id = hearts.site_id
      AND s.is_active = true
  )
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p3_hearts_insert
ON public.hearts
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND (
    public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
    OR public.has_site_role(
      auth.uid(),
      site_id,
      ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
    )
  )
);

CREATE POLICY p3_hearts_delete
ON public.hearts
FOR DELETE
USING (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_feedback_insert
ON public.feedback
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.sites s
    WHERE s.id = feedback.site_id
      AND s.is_active = true
  )
);

CREATE POLICY p3_feedback_select
ON public.feedback
FOR SELECT
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_feedback_update
ON public.feedback
FOR UPDATE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_feedback_delete
ON public.feedback
FOR DELETE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_site_settings_select
ON public.site_settings
FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM public.sites s
    WHERE s.id = site_settings.site_id
      AND s.is_active = true
  )
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
  )
);

CREATE POLICY p3_site_settings_insert
ON public.site_settings
FOR INSERT
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_site_settings_update
ON public.site_settings
FOR UPDATE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_timeline_event_types_select
ON public.timeline_event_types
FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM public.sites s
    WHERE s.id = timeline_event_types.site_id
      AND s.is_active = true
  )
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
  )
);

CREATE POLICY p3_timeline_event_types_insert
ON public.timeline_event_types
FOR INSERT
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_timeline_event_types_update
ON public.timeline_event_types
FOR UPDATE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_timeline_event_types_delete
ON public.timeline_event_types
FOR DELETE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_email_logs_select
ON public.email_logs
FOR SELECT
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_email_logs_insert
ON public.email_logs
FOR INSERT
WITH CHECK (
  auth.role() = 'service_role'
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p3_activity_logs_select
ON public.activity_logs
FOR SELECT
USING (
  auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

CREATE POLICY p3_activity_logs_insert
ON public.activity_logs
FOR INSERT
WITH CHECK (
  auth.role() = 'service_role'
  OR auth.uid() = user_id
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
  )
);

CREATE POLICY p3_activity_logs_delete
ON public.activity_logs
FOR DELETE
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner']::public.platform_role[]
  )
);

COMMIT;

-- ===== END 015_multisite_tenancy_and_rls_foundation.sql =====

-- ===== BEGIN 016_theme_catalog_foundation.sql =====
-- Phase 5 foundation: platform-managed theme catalog and per-site assignment/pinning

BEGIN;

CREATE TABLE IF NOT EXISTS public.theme_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  description TEXT,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_theme_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  theme_id UUID NOT NULL REFERENCES public.theme_catalog(id) ON DELETE RESTRICT,
  pinned BOOLEAN NOT NULL DEFAULT true,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT site_theme_assignments_unique_site UNIQUE (site_id)
);

CREATE INDEX IF NOT EXISTS idx_theme_catalog_published
  ON public.theme_catalog(is_published);
CREATE INDEX IF NOT EXISTS idx_site_theme_assignments_site_id
  ON public.site_theme_assignments(site_id);
CREATE INDEX IF NOT EXISTS idx_site_theme_assignments_theme_id
  ON public.site_theme_assignments(theme_id);

INSERT INTO public.theme_catalog (key, display_name, description, is_published)
VALUES (
  'legacy-classic',
  'Legacy Classic',
  'Baseline memorial design cloned from the initial Peter Nelson implementation.',
  true
)
ON CONFLICT (key) DO NOTHING;

WITH fallback_theme AS (
  SELECT id
  FROM public.theme_catalog
  WHERE key = 'legacy-classic'
  LIMIT 1
)
INSERT INTO public.site_theme_assignments (site_id, theme_id, pinned)
SELECT s.id, fallback_theme.id, true
FROM public.sites s
JOIN fallback_theme ON true
ON CONFLICT (site_id) DO NOTHING;

ALTER TABLE public.theme_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_theme_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.theme_catalog FORCE ROW LEVEL SECURITY;
ALTER TABLE public.site_theme_assignments FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p5_theme_catalog_select ON public.theme_catalog;
DROP POLICY IF EXISTS p5_theme_catalog_manage ON public.theme_catalog;
DROP POLICY IF EXISTS p5_site_theme_assignments_select ON public.site_theme_assignments;
DROP POLICY IF EXISTS p5_site_theme_assignments_manage ON public.site_theme_assignments;

CREATE POLICY p5_theme_catalog_select
ON public.theme_catalog
FOR SELECT
USING (
  is_published = true
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p5_theme_catalog_manage
ON public.theme_catalog
FOR ALL
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p5_site_theme_assignments_select
ON public.site_theme_assignments
FOR SELECT
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin', 'contributor']::public.memorial_role[]
  )
);

CREATE POLICY p5_site_theme_assignments_manage
ON public.site_theme_assignments
FOR ALL
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
)
WITH CHECK (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
  OR public.has_site_role(
    auth.uid(),
    site_id,
    ARRAY['memorial_owner', 'memorial_admin']::public.memorial_role[]
  )
);

COMMIT;

-- ===== END 016_theme_catalog_foundation.sql =====
