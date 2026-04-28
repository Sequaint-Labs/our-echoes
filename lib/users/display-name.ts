// Typed re-export of the deleted-user display-name fallback. Pure logic lives
// in `display-name.mjs` so it can be unit-tested with node:test alongside our
// other ESM cores. Phase 13 (`media`/`messages`/`comments` ON DELETE SET NULL)
// means a content row's joined `profiles` may be `null`; these helpers ensure
// every render path surfaces "Deleted user" instead of crashing or showing
// "Anonymous"/empty.

import {
  DELETED_USER_DISPLAY_NAME as DELETED_USER_DISPLAY_NAME_RAW,
  DELETED_USER_INITIALS as DELETED_USER_INITIALS_RAW,
  getAuthorDisplayName as getAuthorDisplayNameRaw,
  getAuthorFirstName as getAuthorFirstNameRaw,
  isDeletedAuthor as isDeletedAuthorRaw,
} from "./display-name.mjs"

export type AuthorProfileLike =
  | {
      full_name?: string | null
      first_name?: string | null
      last_name?: string | null
      email?: string | null
    }
  | null
  | undefined

export const DELETED_USER_DISPLAY_NAME: string = DELETED_USER_DISPLAY_NAME_RAW
export const DELETED_USER_INITIALS: string = DELETED_USER_INITIALS_RAW

export const getAuthorDisplayName: (profile: AuthorProfileLike) => string =
  getAuthorDisplayNameRaw

export const getAuthorFirstName: (profile: AuthorProfileLike) => string | null =
  getAuthorFirstNameRaw

export const isDeletedAuthor: (profile: AuthorProfileLike) => boolean =
  isDeletedAuthorRaw
