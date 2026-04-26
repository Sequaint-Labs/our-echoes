import Link from "next/link"
import { redirect } from "next/navigation"
import { reactivateAccountAction, suspendAccountAction } from "@/app/admin/actions/account-moderation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import {
  REACTIVATION_REASON_CODES,
  SUSPENSION_REASON_CODES,
  toModerationReasonLabel,
} from "@/lib/moderation/suspension.mjs"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

type ProfileRow = {
  id: string
  full_name: string | null
  email: string
  is_suspended: boolean | null
  suspended_at: string | null
  suspension_reason_code: string | null
  suspension_reason_note: string | null
  suspended_by: string | null
  suspension_updated_at: string | null
  created_at: string
}

type ModerationActionRow = {
  id: string
  target_user_id: string
  action_type: "suspend" | "reactivate"
  reason_code: string
  reason_note: string | null
  acted_by: string
  acted_at: string
}

type BasicProfile = {
  id: string
  full_name: string | null
  email: string
}

function isSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const message = "message" in error && typeof error.message === "string" ? error.message : ""
  const code = "code" in error && typeof error.code === "string" ? error.code : ""
  return (
    code === "PGRST205"
    || message.includes("relation")
    || message.includes("schema cache")
    || message.includes("does not exist")
  )
}

function formatTimestamp(value: string | null): string {
  if (!value) return "—"
  return new Date(value).toLocaleString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function displayProfileName(profile: { full_name: string | null; email: string }): string {
  return profile.full_name?.trim() || profile.email
}

export default async function AccountModerationPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login?redirect=/platform-admin/moderation/accounts")
  }

  const canModerateAccounts = await hasPlatformManagementRole(supabase, user.id)
  if (!canModerateAccounts) {
    redirect("/admin")
  }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return (
      <div className="space-y-6">
        <div className="pl-12 md:pl-0">
          <h1 className="text-3xl font-semibold text-primary">Account Moderation</h1>
          <p className="text-muted-foreground">Service-role credentials are required for moderation actions.</p>
        </div>
      </div>
    )
  }

  const { data: profiles, error: profileError } = await admin
    .from("profiles")
    .select(
      "id, full_name, email, is_suspended, suspended_at, suspension_reason_code, suspension_reason_note, suspended_by, suspension_updated_at, created_at",
    )
    .order("is_suspended", { ascending: false })
    .order("suspended_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(150)

  if (profileError && !isSchemaMissingError(profileError)) {
    throw new Error(profileError.message)
  }

  const profileRows = (profiles ?? []) as ProfileRow[]

  const { data: actions, error: actionError } = await admin
    .from("user_moderation_actions")
    .select("id, target_user_id, action_type, reason_code, reason_note, acted_by, acted_at")
    .order("acted_at", { ascending: false })
    .limit(40)

  const schemaMissing = Boolean(
    isSchemaMissingError(profileError)
    || (actionError && isSchemaMissingError(actionError)),
  )

  const moderationActions = schemaMissing ? [] : ((actions ?? []) as ModerationActionRow[])

  const actorIds = Array.from(
    new Set(
      [
        ...profileRows.map((row) => row.suspended_by).filter((value): value is string => Boolean(value)),
        ...moderationActions.map((row) => row.acted_by),
        ...moderationActions.map((row) => row.target_user_id),
      ],
    ),
  )

  let profileLookup = new Map<string, BasicProfile>()
  if (actorIds.length > 0) {
    const { data: actorProfiles } = await admin
      .from("profiles")
      .select("id, full_name, email")
      .in("id", actorIds)

    profileLookup = new Map((actorProfiles ?? []).map((entry) => [entry.id, entry]))
  }

  const suspendedCount = profileRows.filter((row) => row.is_suspended).length

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 pl-12 md:pl-0 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-primary">Account Moderation</h1>
          <p className="text-muted-foreground">
            Abuse is not tolerated. Platform Owner/Admin may suspend accounts immediately while reviews continue.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/admin/moderation">Back to content approvals</Link>
        </Button>
      </div>

      {schemaMissing ? (
        <Card className="border-amber-300 bg-amber-50">
          <CardContent className="py-4 text-sm text-amber-900">
            Moderation schema is unavailable. Apply the Phase 9 moderation migration before using this queue.
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Suspended Accounts</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-destructive">{suspendedCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Reviewed Accounts</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-primary">{profileRows.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Recent Moderation Events</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-primary">{moderationActions.length}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Moderation Queue</CardTitle>
          <CardDescription>Suspend or reactivate member accounts with a required reason code.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {profileRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No accounts available.</p>
          ) : (
            <div className="space-y-4">
              {profileRows.map((profile) => {
                const isSelf = profile.id === user.id
                const actor = profile.suspended_by ? profileLookup.get(profile.suspended_by) : null
                return (
                  <div key={profile.id} className="rounded-lg border p-4">
                    <div className="mb-3 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="font-medium">{displayProfileName(profile)}</p>
                        <p className="text-xs text-muted-foreground">{profile.email}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={profile.is_suspended ? "destructive" : "secondary"}>
                          {profile.is_suspended ? "Suspended" : "Active"}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          Joined {formatTimestamp(profile.created_at)}
                        </span>
                      </div>
                    </div>

                    {profile.is_suspended ? (
                      <div className="mb-3 rounded-md bg-destructive/5 p-3 text-xs text-muted-foreground">
                        <p>
                          Suspended at: <span className="font-medium text-foreground">{formatTimestamp(profile.suspended_at)}</span>
                        </p>
                        <p>
                          Reason:{" "}
                          <span className="font-medium text-foreground">
                            {profile.suspension_reason_code
                              ? toModerationReasonLabel(profile.suspension_reason_code)
                              : "—"}
                          </span>
                        </p>
                        {profile.suspension_reason_note ? <p>Note: {profile.suspension_reason_note}</p> : null}
                        <p>
                          Suspended by:{" "}
                          <span className="font-medium text-foreground">
                            {actor ? displayProfileName(actor) : "Unknown"}
                          </span>
                        </p>
                      </div>
                    ) : null}

                    {isSelf ? (
                      <p className="text-xs text-muted-foreground">Your own account cannot be moderated from this queue.</p>
                    ) : profile.is_suspended ? (
                      <form action={reactivateAccountAction} className="grid gap-2 md:grid-cols-[220px_minmax(220px,1fr)_auto]">
                        <input type="hidden" name="targetUserId" value={profile.id} />
                        <select
                          name="reasonCode"
                          required
                          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                          defaultValue=""
                        >
                          <option value="" disabled>
                            Reactivation reason
                          </option>
                          {REACTIVATION_REASON_CODES.map((reasonCode: string) => (
                            <option key={reasonCode} value={reasonCode}>
                              {toModerationReasonLabel(reasonCode)}
                            </option>
                          ))}
                        </select>
                        <Input name="reasonNote" placeholder="Optional moderator note" maxLength={240} />
                        <Button type="submit" variant="outline">
                          Reactivate
                        </Button>
                      </form>
                    ) : (
                      <form action={suspendAccountAction} className="grid gap-2 md:grid-cols-[220px_minmax(220px,1fr)_auto]">
                        <input type="hidden" name="targetUserId" value={profile.id} />
                        <select
                          name="reasonCode"
                          required
                          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                          defaultValue=""
                        >
                          <option value="" disabled>
                            Suspension reason
                          </option>
                          {SUSPENSION_REASON_CODES.map((reasonCode: string) => (
                            <option key={reasonCode} value={reasonCode}>
                              {toModerationReasonLabel(reasonCode)}
                            </option>
                          ))}
                        </select>
                        <Input name="reasonNote" placeholder="Optional moderator note" maxLength={240} />
                        <Button type="submit" variant="destructive">
                          Suspend
                        </Button>
                      </form>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent Moderation Actions</CardTitle>
        </CardHeader>
        <CardContent>
          {moderationActions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No moderation actions recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {moderationActions.map((action) => {
                const actor = profileLookup.get(action.acted_by)
                const target = profileLookup.get(action.target_user_id)
                return (
                  <div key={action.id} className="rounded-md border p-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={action.action_type === "suspend" ? "destructive" : "secondary"}>
                        {action.action_type}
                      </Badge>
                      <span className="font-medium">{toModerationReasonLabel(action.reason_code)}</span>
                      <span className="text-muted-foreground">{formatTimestamp(action.acted_at)}</span>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {actor ? displayProfileName(actor) : "Unknown moderator"} moderated{" "}
                      {target ? displayProfileName(target) : "an account"}.
                    </p>
                    {action.reason_note ? <p className="mt-1 text-xs text-muted-foreground">Note: {action.reason_note}</p> : null}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
