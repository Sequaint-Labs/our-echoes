-- ECHO-20: Custom domains for memorial sites.
--
-- Creates `public.site_domains` to map verified external hostnames (for example
-- `peter.tudhopenelson.com`) to tenant `public.sites` records, with optional
-- per-site primary domain canonicalization and strict RLS.

BEGIN;

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.site_domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  hostname TEXT NOT NULL UNIQUE,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'pending_dns'
    CHECK (status IN ('pending_dns', 'verifying', 'active', 'error')),
  verification_token TEXT NOT NULL,
  verification_records JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_message TEXT NULL,
  verified_at TIMESTAMPTZ NULL,
  last_checked_at TIMESTAMPTZ NULL,
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT site_domains_hostname_valid_fqdn CHECK (
    hostname = lower(hostname)
    AND char_length(hostname) BETWEEN 4 AND 253
    AND hostname ~ '^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$'
    AND hostname !~ '(^|\.)ourechoes\.(org|com)$'
    AND hostname !~ '(^|\.)localhost$'
    AND hostname !~ '(^|\.)vercel\.app$'
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS site_domains_one_primary_per_site_idx
  ON public.site_domains(site_id)
  WHERE is_primary = true;

CREATE INDEX IF NOT EXISTS idx_site_domains_site_id
  ON public.site_domains(site_id);

CREATE INDEX IF NOT EXISTS idx_site_domains_active_hostname
  ON public.site_domains(hostname)
  WHERE status = 'active';

DROP TRIGGER IF EXISTS update_site_domains_updated_at ON public.site_domains;
CREATE TRIGGER update_site_domains_updated_at
  BEFORE UPDATE ON public.site_domains
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.site_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_domains FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS site_domains_select ON public.site_domains;
CREATE POLICY site_domains_select
  ON public.site_domains
  FOR SELECT
  USING (
    status = 'active'
    OR auth.role() = 'service_role'
    OR public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
    OR (
      public.has_site_role(
        auth.uid(),
        site_id,
        ARRAY['memorial_admin']::public.memorial_role[]
      )
      AND NOT public.is_site_member_suspended(auth.uid(), site_id)
    )
  );

DROP POLICY IF EXISTS site_domains_insert ON public.site_domains;
CREATE POLICY site_domains_insert
  ON public.site_domains
  FOR INSERT
  WITH CHECK (
    auth.role() = 'service_role'
    OR public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
    OR (
      public.has_site_role(
        auth.uid(),
        site_id,
        ARRAY['memorial_admin']::public.memorial_role[]
      )
      AND NOT public.is_site_member_suspended(auth.uid(), site_id)
    )
  );

DROP POLICY IF EXISTS site_domains_update ON public.site_domains;
CREATE POLICY site_domains_update
  ON public.site_domains
  FOR UPDATE
  USING (
    auth.role() = 'service_role'
    OR public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
    OR (
      public.has_site_role(
        auth.uid(),
        site_id,
        ARRAY['memorial_admin']::public.memorial_role[]
      )
      AND NOT public.is_site_member_suspended(auth.uid(), site_id)
    )
  )
  WITH CHECK (
    auth.role() = 'service_role'
    OR public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
    OR (
      public.has_site_role(
        auth.uid(),
        site_id,
        ARRAY['memorial_admin']::public.memorial_role[]
      )
      AND NOT public.is_site_member_suspended(auth.uid(), site_id)
    )
  );

DROP POLICY IF EXISTS site_domains_delete ON public.site_domains;
CREATE POLICY site_domains_delete
  ON public.site_domains
  FOR DELETE
  USING (
    auth.role() = 'service_role'
    OR public.has_platform_role(
      auth.uid(),
      ARRAY['platform_owner', 'platform_admin']::public.platform_role[]
    )
    OR (
      public.has_site_role(
        auth.uid(),
        site_id,
        ARRAY['memorial_admin']::public.memorial_role[]
      )
      AND NOT public.is_site_member_suspended(auth.uid(), site_id)
    )
  );

COMMIT;
