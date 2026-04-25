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
