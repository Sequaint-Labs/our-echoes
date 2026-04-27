-- Phase 14: donation Stripe foundation (one-time EUR donations to OurEchoes.org).
--
-- Promotes scripts/018_donation_stripe_foundation.sql to a versioned Supabase
-- migration. Idempotent: safe to re-apply.
--
-- Scope decisions (see ADR-0020):
--   * One-time donations only, EUR only, platform-scoped (every donation
--     supports OurEchoes.org). `site_id` is retained on each row and pinned to
--     the platform fallback site so the schema can grow into per-memorial
--     routing later without a column change.
--   * SELECT is restricted to platform_owner / platform_admin only.
--     Service-role inserts/updates handle webhook bookkeeping.

BEGIN;

CREATE TABLE IF NOT EXISTS public.donation_intents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  stripe_product_id TEXT,
  stripe_default_price_id TEXT,
  stripe_checkout_session_id TEXT UNIQUE,
  stripe_payment_intent_id TEXT UNIQUE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  currency TEXT NOT NULL DEFAULT 'eur' CHECK (currency ~ '^[a-z]{3}$'),
  donor_name TEXT,
  donor_email TEXT,
  donor_message TEXT,
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'pending', 'succeeded', 'failed', 'canceled')),
  failure_code TEXT,
  failure_message TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.donation_intents
  ADD COLUMN IF NOT EXISTS stripe_product_id TEXT;
ALTER TABLE public.donation_intents
  ADD COLUMN IF NOT EXISTS stripe_default_price_id TEXT;

CREATE TABLE IF NOT EXISTS public.donation_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID REFERENCES public.sites(id) ON DELETE SET NULL,
  stripe_event_id TEXT NOT NULL UNIQUE,
  stripe_event_type TEXT NOT NULL,
  processing_state TEXT NOT NULL DEFAULT 'received'
    CHECK (processing_state IN ('received', 'processing', 'processed', 'retryable_error', 'non_retryable_error')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.donation_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  donation_intent_id UUID NOT NULL REFERENCES public.donation_intents(id) ON DELETE CASCADE,
  stripe_event_id TEXT REFERENCES public.donation_webhook_events(stripe_event_id) ON DELETE SET NULL,
  stripe_charge_id TEXT UNIQUE,
  stripe_payment_intent_id TEXT,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  currency TEXT NOT NULL DEFAULT 'eur' CHECK (currency ~ '^[a-z]{3}$'),
  donor_email TEXT,
  receipt_url TEXT,
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'sent', 'failed')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT donation_receipts_unique_intent UNIQUE (donation_intent_id)
);

CREATE INDEX IF NOT EXISTS idx_donation_intents_site_status_created
  ON public.donation_intents(site_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_donation_intents_checkout_session
  ON public.donation_intents(stripe_checkout_session_id);
CREATE INDEX IF NOT EXISTS idx_donation_intents_payment_intent
  ON public.donation_intents(stripe_payment_intent_id);
CREATE INDEX IF NOT EXISTS idx_donation_intents_product
  ON public.donation_intents(stripe_product_id);
CREATE INDEX IF NOT EXISTS idx_donation_intents_default_price
  ON public.donation_intents(stripe_default_price_id);
CREATE INDEX IF NOT EXISTS idx_donation_webhook_events_site_state
  ON public.donation_webhook_events(site_id, processing_state, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_donation_webhook_events_type
  ON public.donation_webhook_events(stripe_event_type);
CREATE INDEX IF NOT EXISTS idx_donation_receipts_site_issued
  ON public.donation_receipts(site_id, issued_at DESC);

ALTER TABLE public.donation_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_intents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.donation_webhook_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.donation_receipts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p8_donation_intents_select ON public.donation_intents;
DROP POLICY IF EXISTS p8_donation_intents_insert ON public.donation_intents;
DROP POLICY IF EXISTS p8_donation_intents_update ON public.donation_intents;
DROP POLICY IF EXISTS p8_donation_webhook_events_select ON public.donation_webhook_events;
DROP POLICY IF EXISTS p8_donation_webhook_events_insert ON public.donation_webhook_events;
DROP POLICY IF EXISTS p8_donation_webhook_events_update ON public.donation_webhook_events;
DROP POLICY IF EXISTS p8_donation_receipts_select ON public.donation_receipts;
DROP POLICY IF EXISTS p8_donation_receipts_insert ON public.donation_receipts;
DROP POLICY IF EXISTS p8_donation_receipts_update ON public.donation_receipts;

-- Platform-only SELECT (donations are platform-wide for OurEchoes.org).
CREATE POLICY p14_donation_intents_select
ON public.donation_intents
FOR SELECT
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p14_donation_intents_insert
ON public.donation_intents
FOR INSERT
WITH CHECK (
  auth.role() = 'service_role'
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p14_donation_intents_update
ON public.donation_intents
FOR UPDATE
USING (
  auth.role() = 'service_role'
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
)
WITH CHECK (
  auth.role() = 'service_role'
  OR public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p14_donation_webhook_events_select
ON public.donation_webhook_events
FOR SELECT
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p14_donation_webhook_events_insert
ON public.donation_webhook_events
FOR INSERT
WITH CHECK (auth.role() = 'service_role');

CREATE POLICY p14_donation_webhook_events_update
ON public.donation_webhook_events
FOR UPDATE
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');

CREATE POLICY p14_donation_receipts_select
ON public.donation_receipts
FOR SELECT
USING (
  public.has_platform_role(
    auth.uid(),
    ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
  )
);

CREATE POLICY p14_donation_receipts_insert
ON public.donation_receipts
FOR INSERT
WITH CHECK (auth.role() = 'service_role');

CREATE POLICY p14_donation_receipts_update
ON public.donation_receipts
FOR UPDATE
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');

COMMIT;
