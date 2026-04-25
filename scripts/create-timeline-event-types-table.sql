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
