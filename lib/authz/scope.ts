import type { TenantRequestContext } from "@/lib/tenancy/request-context"

export type AuthorizationScope =
  | {
      kind: "platform"
      tenantSlug: null
    }
  | {
      kind: "memorial"
      tenantSlug: string
    }

export function toAuthorizationScope(requestContext: TenantRequestContext): AuthorizationScope {
  if (requestContext.scope === "tenant" && requestContext.tenantSlug) {
    return {
      kind: "memorial",
      tenantSlug: requestContext.tenantSlug,
    }
  }

  return {
    kind: "platform",
    tenantSlug: null,
  }
}
