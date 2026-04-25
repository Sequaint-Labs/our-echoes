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
