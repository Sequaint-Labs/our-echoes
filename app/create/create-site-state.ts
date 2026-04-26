export type CreateSiteState = {
  status: "idle" | "error" | "success"
  message: string | null
  siteSlug: string | null
  adminPath: string | null
}

export const INITIAL_CREATE_SITE_STATE: CreateSiteState = {
  status: "idle",
  message: null,
  siteSlug: null,
  adminPath: null,
}
