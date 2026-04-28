-- Add first_name / last_name columns to profiles and keep full_name in sync.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS first_name text,
  ADD COLUMN IF NOT EXISTS last_name text;

-- Best-effort back-fill from existing full_name values.
UPDATE public.profiles
SET
  first_name = CASE
    WHEN full_name IS NULL OR full_name = '' THEN NULL
    WHEN position(' ' in full_name) > 0 THEN left(full_name, position(' ' in full_name) - 1)
    ELSE full_name
  END,
  last_name = CASE
    WHEN full_name IS NULL OR full_name = '' THEN NULL
    WHEN position(' ' in full_name) > 0 THEN substring(full_name from position(' ' in full_name) + 1)
    ELSE NULL
  END
WHERE first_name IS NULL;

-- Trigger: keep full_name = first_name || ' ' || last_name whenever either is written.
CREATE OR REPLACE FUNCTION public.sync_full_name()
RETURNS trigger AS $$
BEGIN
  IF NEW.first_name IS NOT NULL OR NEW.last_name IS NOT NULL THEN
    NEW.full_name := trim(coalesce(NEW.first_name, '') || ' ' || coalesce(NEW.last_name, ''));
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_sync_full_name
  BEFORE INSERT OR UPDATE OF first_name, last_name ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.sync_full_name();
