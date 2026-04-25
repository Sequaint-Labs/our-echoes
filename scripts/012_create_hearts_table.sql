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
