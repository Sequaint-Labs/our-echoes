# ADR-0014: User Deletion Cascade Policy and Content Preservation

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform Owner, Platform Admin
- Affected Roles: `Platform Owner`, `Platform Admin`, `Memorial Owner`, `Memorial Admin`, `Contributor`
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

`/platform-admin/users` now exposes a destructive **Delete user** action. Deleting an account through `auth.admin.deleteUser(id)` cascades through Postgres FKs we defined in the Phase-1 bootstrap migration. We had to make two non-trivial decisions:

1. **What cascades vs. what is preserved.** The bootstrap schema set `media.user_id`, `messages.user_id`, and `comments.user_id` to `ON DELETE CASCADE` — so deleting a contributor would erase years of memorial content authored by them. That is the wrong default for a memorial product where content belongs to the memorial, not the author.
2. **Who can delete whom.** Canonical roles (`Platform Owner`, `Platform Admin`) need a clear, audit-friendly authorization matrix. The original sketch ("a Platform Admin cannot delete another Platform Admin who has more memorial-owner roles than they do") is hard to reason about and easy to game; we needed a simpler safe default.

## Decision

1. **Content preservation policy**: relax the FK on `media.user_id`, `messages.user_id`, and `comments.user_id` from `ON DELETE CASCADE` to `ON DELETE SET NULL`, and drop `NOT NULL` on those columns. Migration `supabase/migrations/20260426180000_phase13_user_deletion_content_preservation.sql`. After a user is deleted their authored rows remain on the memorial with an anonymous author (rendered as "Deleted user" in the UI; downstream code already tolerates `null` author refs because the FK now allows it). `hearts.user_id` keeps `ON DELETE CASCADE` because reactions are not content.
2. **Cascade catalog (preserved as-is)**:
   - `auth.users` delete → `profiles` (CASCADE) → `platform_memberships`, `site_memberships`, `hearts` (CASCADE)
   - `media`, `messages`, `comments`: SET NULL (above)
   - `activity_logs`, `feedback`, `email_logs`: already SET NULL (audit survives)
3. **Authorization matrix** (server-enforced; UI mirrors):
   - Caller must be active (not suspended) Platform Owner or Platform Admin.
   - Caller cannot delete themselves.
   - Cannot delete the last remaining active Platform Owner.
   - Only a Platform Owner may delete another Platform Owner.
   - Only a Platform Owner may delete an active Platform Admin (chosen over the "memorial-owner-count comparison" sketch — see Alternatives).
4. **Two-step confirmation**: (a) warning with counts of cascaded/preserved rows, (b) typed-email confirmation matched server-side. Activity log emits `user_deleted` with actor, target id+email, and the captured counts.

## Consequences

- Memorial content authored by deleted users is preserved; visitors and family members do not lose history when an account is removed.
- Audit trails (`activity_logs`, `email_logs`, `feedback`) survive deletion via existing SET NULL FKs and the new `user_deleted` event captures pre-delete counts.
- The authorization matrix is operator-readable: any role-tally edge cases are pushed to the safer "Owner-only" branch, which makes both UI affordances and runbooks straightforward.
- Trade-off: rendering paths must accept a nullable `user_id` on `media`/`messages`/`comments` (existing query code already used optional joins; verified during implementation).
- Trade-off: a Platform Admin cannot remove a peer Platform Admin without escalation. We accept the friction; mistakes here are unrecoverable.

## Alternatives Considered

- **Keep CASCADE on media/messages/comments**: rejected — destroys memorial content on routine offboarding.
- **Introduce a sentinel "deleted user" profile and reassign rows**: rejected — adds a magic profile id and migration complexity for negligible UX benefit over `NULL` + a UI label.
- **Compare memorial-owner counts when one Platform Admin deletes another**: rejected — opaque to operators, gameable, and the deletion is irreversible. "Owner-only" is a safer default and matches the existing suspend/remove-platform-admin posture.

## Links

- Migration: [supabase/migrations/20260426180000_phase13_user_deletion_content_preservation.sql](../../supabase/migrations/20260426180000_phase13_user_deletion_content_preservation.sql)
- Pure core: [app/platform-admin/users/delete-user.mjs](../../app/platform-admin/users/delete-user.mjs)
- Tests: [tests/delete-user.test.mjs](../../tests/delete-user.test.mjs)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
