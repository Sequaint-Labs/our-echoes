"use client"

import { useActionState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  rollbackSiteLayoutVersionAction,
  updateSiteLayoutVersionAction,
} from "@/app/admin/actions/layout-version"
import { INITIAL_LAYOUT_VERSION_STATE } from "@/app/admin/actions/layout-version-state"
import type { LayoutVersionCatalogItem } from "@/lib/layouts/layout-version-catalog"

type LayoutVersionEditorProps = {
  siteId: string
  siteSlug: string
  versions: LayoutVersionCatalogItem[]
  currentVersionKey: string
  currentPinned: boolean
  rollbackAvailable: boolean
  previousVersionDisplayName: string | null
}

export function LayoutVersionEditor({
  siteId,
  siteSlug,
  versions,
  currentVersionKey,
  currentPinned,
  rollbackAvailable,
  previousVersionDisplayName,
}: LayoutVersionEditorProps) {
  const [updateState, updateAction, isUpdatePending] = useActionState(
    updateSiteLayoutVersionAction,
    INITIAL_LAYOUT_VERSION_STATE,
  )
  const [rollbackState, rollbackAction, isRollbackPending] = useActionState(
    rollbackSiteLayoutVersionAction,
    INITIAL_LAYOUT_VERSION_STATE,
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Layout Version Governance</CardTitle>
        <CardDescription>
          Opt in to a layout version, pin the site, and use one-step rollback when available.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form action={updateAction} className="space-y-4">
          <input type="hidden" name="siteId" value={siteId} />
          <input type="hidden" name="siteSlug" value={siteSlug} />

          <div className="space-y-2">
            <Label htmlFor="versionKey">Active Layout Version</Label>
            <Select defaultValue={currentVersionKey} name="versionKey" required>
              <SelectTrigger id="versionKey">
                <SelectValue placeholder="Select a layout version" />
              </SelectTrigger>
              <SelectContent>
                {versions.map((version) => (
                  <SelectItem key={version.id} value={version.key}>
                    {version.display_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <input id="layoutPinned" name="pinned" type="checkbox" value="true" defaultChecked={currentPinned} />
            <Label htmlFor="layoutPinned">Pin this site to the selected layout version</Label>
          </div>

          {updateState.status === "error" && updateState.message ? (
            <p className="text-sm text-destructive">{updateState.message}</p>
          ) : null}
          {updateState.status === "success" && updateState.message ? (
            <p className="text-sm text-green-700">{updateState.message}</p>
          ) : null}

          <Button type="submit" disabled={isUpdatePending}>
            {isUpdatePending ? "Saving layout..." : "Save layout version"}
          </Button>
        </form>

        <div className="rounded-md border border-border/60 bg-secondary/20 p-4">
          <p className="text-sm text-muted-foreground">
            {rollbackAvailable
              ? `Rollback target: ${previousVersionDisplayName ?? "previous version"}`
              : "Rollback target: no previous version available yet."}
          </p>
          <form action={rollbackAction} className="mt-3">
            <input type="hidden" name="siteId" value={siteId} />
            <input type="hidden" name="siteSlug" value={siteSlug} />
            <Button type="submit" variant="outline" disabled={!rollbackAvailable || isRollbackPending}>
              {isRollbackPending ? "Reverting..." : "Rollback to previous version"}
            </Button>
          </form>
          {rollbackState.status === "error" && rollbackState.message ? (
            <p className="mt-2 text-sm text-destructive">{rollbackState.message}</p>
          ) : null}
          {rollbackState.status === "success" && rollbackState.message ? (
            <p className="mt-2 text-sm text-green-700">{rollbackState.message}</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}
