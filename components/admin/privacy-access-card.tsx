"use client"

import { useState, useTransition } from "react"
import { Globe, Link2, Lock, Users, ShieldAlert, Save } from "lucide-react"
import { toast } from "sonner"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import type { SiteAccessMode } from "@/lib/tenancy/site-resolver"
import {
  updateSitePrivacySettingsAction,
  type SitePrivacySettingsSnapshot,
} from "@/lib/privacy/site-access"

type PrivacyAccessCardProps = {
  siteId: string
  initial: SitePrivacySettingsSnapshot
}

export function PrivacyAccessCard({ siteId, initial }: PrivacyAccessCardProps) {
  const [accessMode, setAccessMode] = useState<SiteAccessMode>(initial.accessMode)
  const [hasPasscode, setHasPasscode] = useState<boolean>(initial.hasPasscode)
  const [newPasscode, setNewPasscode] = useState("")
  const [searchIndexingEnabled, setSearchIndexingEnabled] = useState<boolean>(
    initial.searchIndexingEnabled,
  )
  const [contributionsClosed, setContributionsClosed] = useState<boolean>(
    initial.contributionsClosed,
  )
  const [backupStewardEmail, setBackupStewardEmail] = useState<string>(
    initial.backupStewardEmail ?? "",
  )
  const [isPending, startTransition] = useTransition()

  const isUnderDisputeHold = Boolean(initial.disputeHoldAt)

  const handleSave = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    startTransition(async () => {
      const result = await updateSitePrivacySettingsAction({
        siteId,
        accessMode,
        newPasscode: newPasscode.trim() || undefined,
        searchIndexingEnabled: accessMode === "public" ? searchIndexingEnabled : false,
        contributionsClosed,
        backupStewardEmail: backupStewardEmail.trim(),
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      setHasPasscode(result.hasPasscode)
      setSearchIndexingEnabled(result.searchIndexingEnabled)
      setNewPasscode("")
      toast.success("Privacy & access settings saved")
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Privacy, Access &amp; Stewardship</CardTitle>
        <CardDescription>
          Control who can visit this memorial, whether search engines may index it, and whether new
          public contributions are open.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isUnderDisputeHold ? (
          <div className="mb-6 flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-medium">Dispute Hold Active</p>
              <p className="mt-1 text-xs opacity-90">
                Platform Trust &amp; Safety has placed a temporary hold on stewardship and privacy
                changes while reviewing an inquiry. Existing approved memories remain visible.
              </p>
            </div>
          </div>
        ) : null}

        <form onSubmit={handleSave} className="space-y-6">
          <div className="space-y-3">
            <Label className="text-sm font-medium">Who can view this memorial?</Label>
            <RadioGroup
              value={accessMode}
              onValueChange={(value) => setAccessMode(value as SiteAccessMode)}
              className="grid gap-3 sm:grid-cols-2"
            >
              <label
                htmlFor="mode-public"
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3.5 hover:bg-secondary/30"
              >
                <RadioGroupItem value="public" id="mode-public" className="mt-1" />
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-sm font-medium">
                    <Globe className="h-4 w-4 text-primary" />
                    Public
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Anyone can visit and view rich preview cards when shared.
                  </p>
                </div>
              </label>

              <label
                htmlFor="mode-unlisted"
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3.5 hover:bg-secondary/30"
              >
                <RadioGroupItem value="unlisted" id="mode-unlisted" className="mt-1" />
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-sm font-medium">
                    <Link2 className="h-4 w-4 text-primary" />
                    Unlisted — link only
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Accessible to anyone with the link, never listed in search engines or sitemaps.
                  </p>
                </div>
              </label>

              <label
                htmlFor="mode-passcode"
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3.5 hover:bg-secondary/30"
              >
                <RadioGroupItem value="passcode" id="mode-passcode" className="mt-1" />
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-sm font-medium">
                    <Lock className="h-4 w-4 text-primary" />
                    Passcode-protected
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Visitors enter a shared family PIN. Link previews hide names and photos.
                  </p>
                </div>
              </label>

              <label
                htmlFor="mode-members"
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3.5 hover:bg-secondary/30"
              >
                <RadioGroupItem value="members_only" id="mode-members" className="mt-1" />
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-sm font-medium">
                    <Users className="h-4 w-4 text-primary" />
                    Members only
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Only signed-in invited contributors and Memorial Admins can view.
                  </p>
                </div>
              </label>
            </RadioGroup>
          </div>

          {accessMode === "passcode" ? (
            <div className="space-y-2 rounded-lg border border-border bg-secondary/20 p-4">
              <Label htmlFor="site-passcode">
                {hasPasscode ? "Update memorial passcode (leave blank to keep current)" : "Set memorial passcode"}
              </Label>
              <Input
                id="site-passcode"
                type="password"
                autoComplete="new-password"
                placeholder={hasPasscode ? "•••••••• (unchanged)" : "Enter 4–64 character passcode"}
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Share this passcode with family and friends. Changing it requires previous visitors to re-enter the new passcode.
              </p>
            </div>
          ) : null}

          <div className="space-y-4 border-t border-border pt-4">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <Label htmlFor="search-indexing-toggle" className="text-sm font-medium">
                  Allow search engine indexing
                </Label>
                <p className="text-xs text-muted-foreground">
                  {accessMode === "public"
                    ? "Off by default for privacy. Enable if you want people to find this memorial on Google and other search engines."
                    : "Search indexing is automatically disabled unless visibility is set to Public."}
                </p>
              </div>
              <Switch
                id="search-indexing-toggle"
                checked={accessMode === "public" ? searchIndexingEnabled : false}
                onCheckedChange={setSearchIndexingEnabled}
                disabled={accessMode !== "public"}
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <Label htmlFor="archive-mode-toggle" className="text-sm font-medium">
                  Archive mode — close new public submissions
                </Label>
                <p className="text-xs text-muted-foreground">
                  Keeps all approved memories online while closing new public uploads and tributes. Memorial Admins and family members can still add memories.
                </p>
              </div>
              <Switch
                id="archive-mode-toggle"
                checked={contributionsClosed}
                onCheckedChange={setContributionsClosed}
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <Label htmlFor="backup-steward-email">Backup steward email (optional)</Label>
            <Input
              id="backup-steward-email"
              type="email"
              placeholder="family-steward@example.com"
              value={backupStewardEmail}
              onChange={(e) => setBackupStewardEmail(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Designated continuity contact if the primary Memorial Admin cannot be reached.
            </p>
          </div>

          <div className="flex items-center gap-2 border-t border-border pt-4">
            <Button type="submit" disabled={isPending}>
              <Save className="mr-2 h-4 w-4" />
              {isPending ? "Saving..." : "Save Privacy Settings"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
