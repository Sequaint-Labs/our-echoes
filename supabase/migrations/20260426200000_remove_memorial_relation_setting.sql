-- Phase 14 (cleanup): drop the deprecated `memorial_relation` site setting.
--
-- The "relation" field has been removed from the memorial create flow and the
-- Memorial Basics editor. `memorial_relation` is stored as a key/value row in
-- `public.site_settings`, so no schema change is required - we just delete any
-- residual rows so they cannot leak back into the UI or exports.

delete from public.site_settings
where key = 'memorial_relation';
