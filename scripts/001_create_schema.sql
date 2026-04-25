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
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content_type content_type NOT NULL,
  content_id UUID NOT NULL,
  comment_text TEXT NOT NULL,
  status content_status DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Timeline events table (admin-managed)
CREATE TABLE IF NOT EXISTS timeline_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
