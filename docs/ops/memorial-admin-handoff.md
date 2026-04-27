# Memorial Admin Handoff

Operational runbook for handing off OurEchoes.org admin accounts to humans
(Memorial Owners/Admins, Platform Admins). Covers initial provisioning,
password resets, and the dashboard fallback when CLI tooling is unavailable.

## Provisioning a Platform Admin

Use the provisioning script when bootstrapping a new Platform Admin or when
repairing an existing one (idempotent: existing users are updated, missing
membership rows are inserted).

### Script (preferred)

Requires `.env.local` (or environment) with:

- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

```bash
node scripts/ops/provision-platform-admin.mjs \
  --email=bryan@sequaint.com \
  --password=ourheroes12345
```

Optional flags:

- `--role=platform_owner` (defaults to `platform_admin`)
- Or supply `PROVISION_EMAIL` / `PROVISION_PASSWORD` env vars.

What it does:

1. Looks up the user by email via `auth.admin.listUsers`.
2. If missing: `auth.admin.createUser` with `email_confirm: true`.
3. If present: `auth.admin.updateUserById` with the new password.
4. Upserts a `profiles` row linked to the auth user.
5. Upserts a `platform_memberships` row with the requested role.

The script never prints the password back (it accepts it from CLI/env only).

### Dashboard fallback

If the script fails (missing env, network restrictions, or CLI unavailable):

1. Supabase Dashboard → **Authentication → Users → Add user**.
   - Email: the target email.
   - Password: the desired password.
   - **Auto Confirm User: yes.**
2. Copy the new user's UUID.
3. Open **SQL Editor** and run, replacing `<user-uuid>`:

   ```sql
   INSERT INTO public.profiles (id, email)
   VALUES ('<user-uuid>', '<email>')
   ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;

   INSERT INTO public.platform_memberships (user_id, role, granted_by)
   VALUES ('<user-uuid>', 'platform_admin', '<user-uuid>')
   ON CONFLICT (user_id, role) DO NOTHING;
   ```

   Use `'platform_owner'` for a Platform Owner.

The script's failure path also prints these instructions verbatim.

## Setting or resetting a user password from the admin UI

A Platform Owner / Platform Admin can set the password of any user from
`/platform-admin/users` (canonical host; `localhost:3000/platform-admin/users`
in development) via the row dropdown's **Set password** action.

- Backed by the `setUserPassword` Server Action in
  `app/platform-admin/users/actions.ts`, which:
  - Verifies the caller is a Platform Owner / Platform Admin server-side via
    `hasPlatformManagementRole`. Client-supplied roles are never trusted.
  - Validates the password is 8–72 characters (bcrypt limit).
  - Calls `supabase.auth.admin.updateUserById` with the service-role client.
  - Emits an activity log entry (`platform_admin_password_set`) with the
    actor and target user ids; the plaintext password is **never** logged.
- The dialog warns this is destructive and that existing sessions may be
  invalidated.
- The current user cannot set their own password through this flow; they
  must use `/auth/update-password`.
- After success, the dialog exposes a copy-to-clipboard affordance for the
  newly set password so it can be handed off out-of-band.

## Managing the platform-admin roster

The same `/platform-admin/users` page is also where Platform Owner / Platform
Admin manage who has platform-level access. Each row's dropdown surfaces the
contextually-appropriate lifecycle action:

- **Make platform admin** — grants Platform Admin to a non-platform user.
- **Suspend platform access** — sets `platform_memberships.suspended_at`;
  the row stays visible (with a "Suspended" pill) and `hasPlatformManagementRole`
  treats it as inactive. The user keeps their account and any
  memorial-level memberships.
- **Reinstate platform access** — clears `suspended_at`.
- **Remove platform admin** — hard-deletes the `platform_memberships` row;
  the user keeps any memorial-level access.

The top-right **Add platform admin** button accepts an email and either grants
the role to an existing user or creates a brand-new user (auto-confirmed
email, randomly generated temp password) and surfaces the temp password once
for handoff. Use **Set password** afterwards to rotate it.

Server-side guards (also reflected in disabled UI):

- A user cannot modify their own platform membership.
- The last active Platform Owner cannot be suspended or removed.
- Platform Admins cannot manage Platform Owners; only Platform Owners can.

All four actions emit dedicated activity-log entries (`platform_admin_added`,
`platform_admin_suspended`, `platform_admin_reinstated`,
`platform_admin_removed`) with actor + target user ids only.

## Conventions

- Use canonical role terminology: Platform Owner, Platform Admin, Memorial
  Owner, Memorial Admin, Contributor, Visitor.
- Communicate any newly set password through a secure out-of-band channel
  (e.g. password manager share, encrypted message). Never paste it into
  Linear/Slack/email.
