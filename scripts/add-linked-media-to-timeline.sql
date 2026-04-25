-- Add linked_media_id column to timeline_events table
-- This allows timeline events to link to approved media from the gallery

ALTER TABLE timeline_events
ADD COLUMN IF NOT EXISTS linked_media_id uuid REFERENCES media(id) ON DELETE SET NULL;

-- Create an index for better query performance
CREATE INDEX IF NOT EXISTS idx_timeline_events_linked_media_id ON timeline_events(linked_media_id);

-- Grant permissions for the column (inherited from table policies)
COMMENT ON COLUMN timeline_events.linked_media_id IS 'Optional reference to an approved media item from the gallery';
