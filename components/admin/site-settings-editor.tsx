"use client"

import { useState, useEffect, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { toast } from "sonner"
import { Save, RotateCcw } from "lucide-react"

interface Settings {
  memory_flip_min_seconds: string
  memory_flip_max_seconds: string
  show_botanical_motifs: string
}

const DEFAULT_SETTINGS: Settings = {
  memory_flip_min_seconds: "3",
  memory_flip_max_seconds: "6",
  show_botanical_motifs: "true",
}

function isSiteColumnError(message: string): boolean {
  return /site_id/i.test(message)
}

type SiteSettingsEditorProps = {
  siteId: string | null
}

export function SiteSettingsEditor({ siteId }: SiteSettingsEditorProps) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [originalSettings, setOriginalSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const supabase = createClient()

  const fetchSettings = useCallback(async () => {
    setLoading(true)
    let query = supabase
      .from("site_settings")
      .select("key, value")
      .in("key", Object.keys(DEFAULT_SETTINGS))
    if (siteId) {
      query = query.eq("site_id", siteId)
    }

    let { data, error } = await query
    if (error && siteId && isSiteColumnError(error.message)) {
      const fallback = await supabase
        .from("site_settings")
        .select("key, value")
        .in("key", Object.keys(DEFAULT_SETTINGS))
      data = fallback.data
      error = fallback.error
    }

    if (error) {
      toast.error("Failed to load settings")
      setLoading(false)
      return
    }

    const loaded = { ...DEFAULT_SETTINGS }
    for (const row of data || []) {
      if (row.key in loaded) {
        loaded[row.key as keyof Settings] = row.value
      }
    }
    setSettings(loaded)
    setOriginalSettings(loaded)
    setLoading(false)
  }, [supabase, siteId])

  useEffect(() => {
    fetchSettings()
  }, [fetchSettings])

  const handleSave = async () => {
    // Validate values
    const minVal = parseFloat(settings.memory_flip_min_seconds)
    const maxVal = parseFloat(settings.memory_flip_max_seconds)

    if (isNaN(minVal) || minVal < 1 || minVal > 30) {
      toast.error("Minimum seconds must be between 1 and 30")
      return
    }
    if (isNaN(maxVal) || maxVal < 1 || maxVal > 60) {
      toast.error("Maximum seconds must be between 1 and 60")
      return
    }
    if (minVal > maxVal) {
      toast.error("Minimum seconds cannot be greater than maximum seconds")
      return
    }

    setSaving(true)

    // Upsert each setting
    for (const [key, value] of Object.entries(settings)) {
      const payload: Record<string, string> = { key, value }
      if (siteId) {
        payload.site_id = siteId
      }
      let { error } = await supabase
        .from("site_settings")
        .upsert(payload, { onConflict: siteId ? "site_id,key" : "key" })

      if (error && siteId && isSiteColumnError(error.message)) {
        const fallback = await supabase
          .from("site_settings")
          .upsert({ key, value }, { onConflict: "key" })
        error = fallback.error
      }

      if (error) {
        toast.error(`Failed to save ${key}: ${error.message}`)
        setSaving(false)
        return
      }
    }

    setOriginalSettings(settings)
    toast.success("Settings saved successfully")
    setSaving(false)
  }

  const handleReset = () => {
    setSettings(originalSettings)
  }

  const hasChanges = JSON.stringify(settings) !== JSON.stringify(originalSettings)

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Homepage Settings</CardTitle>
          <CardDescription>Configure the recent memories section behavior</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-muted-foreground">
            Loading settings...
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Homepage Settings</CardTitle>
        <CardDescription>Configure the recent memories section behavior</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-4">
          <h3 className="text-sm font-medium">Memory Card Flip Animation</h3>
          <p className="text-sm text-muted-foreground">
            The memory cards on the homepage will flip at random intervals between the minimum and maximum seconds specified below.
          </p>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="min_seconds">Minimum seconds between flips</Label>
              <Input
                id="min_seconds"
                type="number"
                min="1"
                max="30"
                step="0.5"
                value={settings.memory_flip_min_seconds}
                onChange={(e) => setSettings({ ...settings, memory_flip_min_seconds: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">Recommended: 2-4 seconds</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="max_seconds">Maximum seconds between flips</Label>
              <Input
                id="max_seconds"
                type="number"
                min="1"
                max="60"
                step="0.5"
                value={settings.memory_flip_max_seconds}
                onChange={(e) => setSettings({ ...settings, memory_flip_max_seconds: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">Recommended: 5-8 seconds</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t pt-4">
          <div className="space-y-0.5">
            <Label htmlFor="show_botanical_motifs">Botanical corner motifs</Label>
            <p className="text-xs text-muted-foreground">
              Display subtle palette-aware hydrangea line-art in the lower corners of the memorial homepage.
            </p>
          </div>
          <Switch
            id="show_botanical_motifs"
            checked={settings.show_botanical_motifs !== "false"}
            onCheckedChange={(checked) =>
              setSettings({ ...settings, show_botanical_motifs: checked ? "true" : "false" })
            }
          />
        </div>

        <div className="flex items-center gap-2 pt-4 border-t">
          <Button onClick={handleSave} disabled={saving || !hasChanges}>
            <Save className="w-4 h-4 mr-2" />
            {saving ? "Saving..." : "Save Settings"}
          </Button>
          {hasChanges && (
            <Button variant="outline" onClick={handleReset}>
              <RotateCcw className="w-4 h-4 mr-2" />
              Reset
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
