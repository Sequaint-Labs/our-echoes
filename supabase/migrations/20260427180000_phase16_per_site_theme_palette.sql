-- Phase 16: Per-site color palette (theme tokens).
--
-- Adds `theme JSONB NULL` to public.sites:
--   NULL  => use platform default palette (defined in app/globals.css).
--   !NULL => an object of shape:
--     {
--       "preset": "warm-classic" | "soft-spring" | "ocean"
--                 | "monochrome" | "dusk" | "custom",
--       "tokens": {
--         "primary": "#hex", "background": "#hex", "card": "#hex",
--         "muted": "#hex", "border": "#hex", "foreground": "#hex",
--         "accent": "#hex"
--       }
--     }
--
-- The `tokens` map is always persisted (even for named presets) so the
-- site renders deterministically even if a preset definition changes
-- later. RLS for public.sites already covers reads (visitors can read
-- publicly-available rows; admins of the site read their own row), so
-- the new column inherits without policy changes.

BEGIN;

ALTER TABLE public.sites
  ADD COLUMN IF NOT EXISTS theme JSONB NULL;

COMMENT ON COLUMN public.sites.theme IS
  'Per-site color palette. NULL => platform default. Otherwise { preset, tokens } per lib/site-theme/palette-core.mjs.';

COMMIT;
