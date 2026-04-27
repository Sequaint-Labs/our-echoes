-- Phase 14 follow-up: persist Stripe refund state on donation receipts.
--
-- Idempotent. Adds nullable refund tracking columns to public.donation_receipts.
-- RLS is unchanged — existing platform-admin SELECT policies on
-- donation_receipts (see 20260427120000_phase14_donations_foundation.sql)
-- already cover these new columns. Service-role writes from the Stripe
-- webhook continue to bypass RLS.
--
-- Status semantics:
--   * NULL          -> not refunded (default)
--   * 'partial'     -> 0 < refunded_amount < amount_cents
--   * 'full'        -> refunded_amount == amount_cents
-- Fired by `charge.refunded` and `refund.updated` events.

BEGIN;

ALTER TABLE public.donation_receipts
  ADD COLUMN IF NOT EXISTS refunded_amount BIGINT NULL,
  ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS refund_reason TEXT NULL,
  ADD COLUMN IF NOT EXISTS refund_status TEXT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'donation_receipts_refund_status_check'
  ) THEN
    ALTER TABLE public.donation_receipts
      ADD CONSTRAINT donation_receipts_refund_status_check
      CHECK (refund_status IS NULL OR refund_status IN ('partial', 'full'));
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_donation_receipts_refunded_at
  ON public.donation_receipts(refunded_at DESC)
  WHERE refunded_at IS NOT NULL;

COMMIT;
