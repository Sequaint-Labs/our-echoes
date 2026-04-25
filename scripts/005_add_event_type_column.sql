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
