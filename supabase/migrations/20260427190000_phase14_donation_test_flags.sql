-- Phase 14 follow-up: internal per-donation test flags for reporting hygiene.
--
-- Adds durable `is_test` flags to both donation_intents (Stage 2) and
-- donation_receipts (Stage 3) so platform admins can mark sandbox/internal
-- donations without affecting production capture or webhook behavior.
--
-- RLS policies remain unchanged. Platform admins already have SELECT/UPDATE
-- access to intents; receipt updates continue through service-role helpers.

BEGIN;

ALTER TABLE public.donation_intents
  ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.donation_receipts
  ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_donation_intents_is_test_completed
  ON public.donation_intents(is_test, completed_at DESC);

CREATE INDEX IF NOT EXISTS idx_donation_receipts_is_test_issued
  ON public.donation_receipts(is_test, issued_at DESC);

COMMIT;
