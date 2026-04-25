-- Optional link from timeline events to approved gallery media (shown on public timeline).
-- Run after 001_create_schema.sql. Takes precedence over image_url when set.

ALTER TABLE timeline_events
  ADD COLUMN IF NOT EXISTS linked_media_id UUID REFERENCES media(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_timeline_events_linked_media_id
  ON timeline_events(linked_media_id)
  WHERE linked_media_id IS NOT NULL;

COMMENT ON COLUMN timeline_events.linked_media_id IS
  'Gallery media to display for this event; public timeline uses file_url from this row when visible under RLS.';
