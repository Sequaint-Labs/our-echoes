"use client"

import { useActionState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { saveOriginStorySettingsAction } from "@/app/admin/actions/origin-story"
import { INITIAL_ORIGIN_STORY_SETTINGS_STATE } from "@/app/admin/actions/origin-story-state"
import type { OriginStoryContent } from "@/lib/origin-story/content"

type OriginStoryEditorProps = {
  siteId: string
  siteSlug: string
  initialContent: OriginStoryContent
}

export function OriginStoryEditor({ siteId, siteSlug, initialContent }: OriginStoryEditorProps) {
  const [state, action, isPending] = useActionState(
    saveOriginStorySettingsAction,
    INITIAL_ORIGIN_STORY_SETTINGS_STATE,
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Origin Story Governance</CardTitle>
        <CardDescription>
          Platform-managed mission copy and per-surface visibility controls (off/light/full).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="space-y-4">
          <input type="hidden" name="siteId" value={siteId} />
          <input type="hidden" name="siteSlug" value={siteSlug} />

          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="homeVisibility">Homepage visibility</Label>
              <Select name="homeVisibility" defaultValue={initialContent.homeVisibility}>
                <SelectTrigger id="homeVisibility">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="off">Off</SelectItem>
                  <SelectItem value="light">Light</SelectItem>
                  <SelectItem value="full">Full</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="createVisibility">Create flow visibility</Label>
              <Select name="createVisibility" defaultValue={initialContent.createVisibility}>
                <SelectTrigger id="createVisibility">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="off">Off</SelectItem>
                  <SelectItem value="light">Light</SelectItem>
                  <SelectItem value="full">Full</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="donationVisibility">Donation visibility</Label>
              <Select name="donationVisibility" defaultValue={initialContent.donationVisibility}>
                <SelectTrigger id="donationVisibility">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="off">Off</SelectItem>
                  <SelectItem value="light">Light</SelectItem>
                  <SelectItem value="full">Full</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="supportPromptMode">Support prompt placement</Label>
            <Select name="supportPromptMode" defaultValue={initialContent.supportPromptMode}>
              <SelectTrigger id="supportPromptMode">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="off">Off</SelectItem>
                <SelectItem value="footer_only">Footer only</SelectItem>
                <SelectItem value="footer_and_page">Footer and support page</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="homeTitle">Homepage title</Label>
            <Input id="homeTitle" name="homeTitle" defaultValue={initialContent.homeTitle} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="homeExcerpt">Homepage excerpt</Label>
            <Textarea id="homeExcerpt" name="homeExcerpt" defaultValue={initialContent.homeExcerpt} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="lightReference">Light reference copy</Label>
            <Textarea
              id="lightReference"
              name="lightReference"
              defaultValue={initialContent.lightReference}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="storyTitle">Our Story title</Label>
            <Input id="storyTitle" name="storyTitle" defaultValue={initialContent.storyTitle} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="storyBody">Our Story narrative</Label>
            <Textarea
              id="storyBody"
              name="storyBody"
              defaultValue={initialContent.storyBody}
              className="min-h-32"
            />
          </div>

          {state.status === "error" && state.message ? (
            <p className="text-sm text-destructive">{state.message}</p>
          ) : null}
          {state.status === "success" && state.message ? (
            <p className="text-sm text-green-700">{state.message}</p>
          ) : null}

          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving origin story..." : "Save origin-story settings"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
