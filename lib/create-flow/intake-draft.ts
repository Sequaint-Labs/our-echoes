export type CreateMemorialIntakeDraft = {
  personName: string
  relation: string
  pronouns: string
  birthDate: string
  deathDate: string
}

export const EMPTY_CREATE_MEMORIAL_DRAFT: CreateMemorialIntakeDraft = {
  personName: "",
  relation: "",
  pronouns: "",
  birthDate: "",
  deathDate: "",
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
  return {
    personName: getFirstValue(searchParams.personName),
    relation: getFirstValue(searchParams.relation),
    pronouns: getFirstValue(searchParams.pronouns),
    birthDate: getFirstValue(searchParams.birthDate),
    deathDate: getFirstValue(searchParams.deathDate),
  }
}

export function buildCreateMemorialDraftPath(draft: CreateMemorialIntakeDraft): string {
  const params = new URLSearchParams()

  if (draft.personName.trim()) params.set("personName", draft.personName.trim())
  if (draft.relation.trim()) params.set("relation", draft.relation.trim())
  if (draft.pronouns.trim()) params.set("pronouns", draft.pronouns.trim())
  if (draft.birthDate.trim()) params.set("birthDate", draft.birthDate.trim())
  if (draft.deathDate.trim()) params.set("deathDate", draft.deathDate.trim())

  const query = params.toString()
  return query ? `/create?${query}` : "/create"
}
