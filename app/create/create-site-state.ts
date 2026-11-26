export type CreateSiteState = {
  status: "idle" | "error" | "success"
  message: string | null
  siteId: string | null
  siteSlug: string | null
  adminPath: string | null
}

export const INITIAL_CREATE_SITE_STATE: CreateSiteState = {
  status: "idle",
  message: null,
  siteId: null,
  siteSlug: null,
  adminPath: null,
}
