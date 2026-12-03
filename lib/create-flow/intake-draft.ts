export type CreateMemorialIntakeDraft = {
  personName: string
  knownAs: string
  pronouns: string
  birthDate: string
  deathDate: string
  siteSlug?: string
}

export const EMPTY_CREATE_MEMORIAL_DRAFT: CreateMemorialIntakeDraft = {
  personName: "",
  knownAs: "",
  pronouns: "",
  birthDate: "",
  deathDate: "",
  siteSlug: "",
}

function cleanValue(value: string | undefined): string {
  return (value ?? "").trim()
}

function getFirstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return cleanValue(value[0])
  return cleanValue(value)
}

export function parseCreateMemorialDraftFromSearchParams(
  searchParams: Record<string, string | string[] | undefined>,
): CreateMemorialIntakeDraft {
  const siteSlug = getFirstValue(searchParams.siteSlug)
  const result: CreateMemorialIntakeDraft = {
    personName: getFirstValue(searchParams.personName),
    knownAs: getFirstValue(searchParams.knownAs),
    pronouns: getFirstValue(searchParams.pronouns),
    birthDate: getFirstValue(searchParams.birthDate),
    deathDate: getFirstValue(searchParams.deathDate),
  }
  if (siteSlug) {
    result.siteSlug = siteSlug
  }
  return result
}

export function buildCreateMemorialDraftPath(draft: CreateMemorialIntakeDraft): string {
  const params = new URLSearchParams()

  if (draft.personName.trim()) params.set("personName", draft.personName.trim())
  if (draft.knownAs.trim()) params.set("knownAs", draft.knownAs.trim())
  if (draft.pronouns.trim()) params.set("pronouns", draft.pronouns.trim())
  if (draft.birthDate.trim()) params.set("birthDate", draft.birthDate.trim())
  if (draft.deathDate.trim()) params.set("deathDate", draft.deathDate.trim())
  if (draft.siteSlug?.trim()) params.set("siteSlug", draft.siteSlug.trim())

  const query = params.toString()
  return query ? `/create?${query}` : "/create"
}
