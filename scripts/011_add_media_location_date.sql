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
