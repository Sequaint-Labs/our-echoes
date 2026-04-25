-- Update existing timeline events with event_type

UPDATE timeline_events 
SET event_type = 'birth' 
WHERE title LIKE '%Born%';

UPDATE timeline_events 
SET event_type = 'milestone' 
WHERE title LIKE '%Passed%';
