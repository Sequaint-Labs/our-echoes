"use client"

import { useActionState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { updateSiteThemeAssignmentAction } from "@/app/admin/actions/theme-assignment"
import { INITIAL_THEME_ASSIGNMENT_STATE } from "@/app/admin/actions/theme-assignment-state"
import type { ThemeCatalogItem } from "@/lib/themes/theme-catalog"

type ThemeAssignmentEditorProps = {
  siteId: string
  siteSlug: string
  themes: ThemeCatalogItem[]
  currentThemeKey: string
  currentPinned: boolean
}

export function ThemeAssignmentEditor({
  siteId,
  siteSlug,
  themes,
  currentThemeKey,
  currentPinned,
}: ThemeAssignmentEditorProps) {
  const [state, action, isPending] = useActionState(
    updateSiteThemeAssignmentAction,
    INITIAL_THEME_ASSIGNMENT_STATE,
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Theme Assignment</CardTitle>
        <CardDescription>
          Assign this memorial site's active theme and control pinning for migration readiness.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="space-y-4">
          <input type="hidden" name="siteId" value={siteId} />
          <input type="hidden" name="siteSlug" value={siteSlug} />

          <div className="space-y-2">
            <Label htmlFor="themeKey">Active Theme</Label>
            <Select defaultValue={currentThemeKey} name="themeKey" required>
              <SelectTrigger id="themeKey">
                <SelectValue placeholder="Select a theme" />
              </SelectTrigger>
              <SelectContent>
                {themes.map((theme) => (
                  <SelectItem key={theme.id} value={theme.key}>
                    {theme.display_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <input id="pinned" name="pinned" type="checkbox" value="true" defaultChecked={currentPinned} />
            <Label htmlFor="pinned">Pin this site to the selected theme</Label>
          </div>

          {state.status === "error" && state.message ? (
            <p className="text-sm text-destructive">{state.message}</p>
          ) : null}
          {state.status === "success" && state.message ? (
            <p className="text-sm text-green-700">{state.message}</p>
          ) : null}

          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving theme..." : "Save theme assignment"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
