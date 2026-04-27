"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Check, Palette, RotateCcw, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import {
  TOKEN_KEYS,
  TOKEN_DESCRIPTIONS,
  contrastRatio,
  getDefaultTheme,
  getPresetById,
  isValidHexColor,
  listPresets,
  mergeTheme,
  normalizeHex,
  themeToCssVariables,
} from "@/lib/site-theme/palette-core.mjs"

type ThemeTokens = {
  primary: string
  background: string
  card: string
  muted: string
  border: string
  foreground: string
  accent: string
}
type Theme = { preset: string; tokens: ThemeTokens }
import {
  resetSiteThemeAction,
  updateSiteThemeAction,
} from "@/app/admin/site-settings/palette-actions"

type PaletteEditorProps = {
  siteId: string
  siteSlug: string
  initialTheme: Theme | null
}

const TOKEN_KEY_LIST = TOKEN_KEYS as readonly (keyof ThemeTokens)[]

function deriveInitialState(initialTheme: Theme | null): {
  presetId: string
  tokens: ThemeTokens
} {
  if (initialTheme && initialTheme.tokens) {
    return {
      presetId: initialTheme.preset || "warm-classic",
      tokens: { ...(initialTheme.tokens as ThemeTokens) },
    }
  }
  const def = getDefaultTheme()
  return { presetId: def.preset, tokens: { ...def.tokens } }
}

export function PaletteEditor({ siteId, siteSlug, initialTheme }: PaletteEditorProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [presetId, setPresetId] = useState<string>(deriveInitialState(initialTheme).presetId)
  const [tokens, setTokens] = useState<ThemeTokens>(deriveInitialState(initialTheme).tokens)
  const [savedSnapshot, setSavedSnapshot] = useState<{ presetId: string; tokens: ThemeTokens }>(
    deriveInitialState(initialTheme),
  )

  const presets = useMemo(() => listPresets(), [])

  const merged = useMemo(() => mergeTheme(presetId, tokens), [presetId, tokens])

  const previewVars = useMemo(() => {
    const vars = themeToCssVariables(merged) as unknown as Record<string, unknown>
    const out: Record<string, string> = {}
    for (const [k, v] of Object.entries(vars)) {
      if (typeof v === "string") out[k] = v
    }
    return out as React.CSSProperties
  }, [merged])

  const dirty =
    merged.preset !== savedSnapshot.presetId
    || TOKEN_KEY_LIST.some((k) => merged.tokens[k] !== savedSnapshot.tokens[k])

  const fgBgRatio = contrastRatio(tokens.foreground, tokens.background) ?? 0
  const lowContrast = fgBgRatio > 0 && fgBgRatio < 4.5

  const onSelectPreset = (id: string) => {
    const preset = getPresetById(id)
    if (!preset) return
    setPresetId(id)
    setTokens({ ...preset.tokens })
  }

  const onTokenChange = (key: keyof ThemeTokens, value: string) => {
    setTokens((prev) => ({ ...prev, [key]: value }))
    setPresetId("custom")
  }

  const onTokenCommit = (key: keyof ThemeTokens, value: string) => {
    if (!isValidHexColor(value)) return
    const norm = normalizeHex(value) ?? value
    setTokens((prev) => ({ ...prev, [key]: norm }))
  }

  const onResetPlatformDefault = () => {
    const def = getDefaultTheme()
    setPresetId(def.preset)
    setTokens({ ...def.tokens })
  }

  const onSave = () => {
    startTransition(async () => {
      const result = await updateSiteThemeAction({
        siteId,
        siteSlug,
        presetId: merged.preset,
        tokens: merged.tokens,
      })
      if (result.ok) {
        const next = result.theme
          ? { presetId: result.theme.preset, tokens: { ...(result.theme.tokens as ThemeTokens) } }
          : deriveInitialState(null)
        setSavedSnapshot(next)
        setPresetId(next.presetId)
        setTokens(next.tokens)
        toast.success("Palette saved")
        router.refresh()
      } else {
        toast.error(result.error)
      }
    })
  }

  const onClearOverride = () => {
    startTransition(async () => {
      const result = await resetSiteThemeAction({ siteId, siteSlug })
      if (result.ok) {
        const def = deriveInitialState(null)
        setSavedSnapshot(def)
        setPresetId(def.presetId)
        setTokens(def.tokens)
        toast.success("Palette cleared — using platform default")
        router.refresh()
      } else {
        toast.error(result.error)
      }
    })
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start gap-3">
          <Palette className="mt-1 h-5 w-5 shrink-0 text-primary" />
          <div className="space-y-1">
            <CardTitle>Color palette</CardTitle>
            <CardDescription>
              Choose a preset or fine-tune individual colors. Changes apply to the public memorial
              site once saved.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-8">
        {/* Presets row */}
        <div className="space-y-3">
          <h3 className="text-sm font-medium">Presets</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {presets.map((preset) => {
              const selected = merged.preset === preset.id
              return (
                <button
                  type="button"
                  key={preset.id}
                  onClick={() => onSelectPreset(preset.id)}
                  className={cn(
                    "group flex flex-col items-stretch gap-2 rounded-lg border p-3 text-left transition-colors",
                    selected
                      ? "border-primary ring-2 ring-primary/40"
                      : "border-border hover:border-primary/60",
                  )}
                >
                  <div
                    className="flex h-12 overflow-hidden rounded-md border border-border"
                    aria-hidden
                  >
                    {(["primary", "accent", "background", "foreground", "muted"] as const).map(
                      (k) => (
                        <span
                          key={k}
                          className="flex-1"
                          style={{ backgroundColor: preset.tokens[k] }}
                        />
                      ),
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{preset.label}</span>
                    {selected ? <Check className="h-4 w-4 text-primary" /> : null}
                  </div>
                  <p className="text-xs text-muted-foreground">{preset.description}</p>
                </button>
              )
            })}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          {/* Token editor */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Individual colors</h3>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-xs",
                  merged.preset === "custom"
                    ? "border-primary/40 text-primary"
                    : "border-border text-muted-foreground",
                )}
              >
                {merged.preset === "custom"
                  ? "Custom"
                  : (getPresetById(merged.preset)?.label ?? merged.preset)}
              </span>
            </div>
            <div className="space-y-2">
              {TOKEN_KEY_LIST.map((key) => {
                const value = tokens[key]
                const safe = isValidHexColor(value) ? value : "#000000"
                return (
                  <div
                    key={key}
                    className="grid grid-cols-[auto_1fr_120px] items-center gap-3 rounded-md border border-border bg-card/40 p-3"
                  >
                    <input
                      type="color"
                      value={safe}
                      onChange={(e) => onTokenCommit(key, e.target.value)}
                      className="h-9 w-9 cursor-pointer rounded border border-border bg-transparent p-0"
                      aria-label={`${key} color`}
                    />
                    <div className="min-w-0">
                      <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                        {key}
                      </Label>
                      <p className="text-xs text-muted-foreground">{TOKEN_DESCRIPTIONS[key]}</p>
                    </div>
                    <Input
                      type="text"
                      value={value}
                      onChange={(e) => onTokenChange(key, e.target.value)}
                      onBlur={(e) => onTokenCommit(key, e.target.value)}
                      spellCheck={false}
                      className="font-mono text-xs"
                    />
                  </div>
                )
              })}
            </div>
            {lowContrast ? (
              <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-900 dark:text-amber-200">
                Heads up: foreground vs. background contrast ratio is{" "}
                {fgBgRatio.toFixed(2)}:1 — below WCAG AA (4.5:1). Body text may be hard to read.
              </p>
            ) : null}
          </div>

          {/* Preview */}
          <div className="space-y-3">
            <h3 className="text-sm font-medium">Preview</h3>
            <div
              style={previewVars}
              className="space-y-3 rounded-lg border p-4"
              data-palette-preview
            >
              <div
                className="rounded-md p-4"
                style={{
                  backgroundColor: "var(--background)",
                  color: "var(--foreground)",
                  borderColor: "var(--border)",
                  borderWidth: 1,
                  borderStyle: "solid",
                }}
              >
                <div
                  className="rounded-md p-3"
                  style={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderWidth: 1,
                    borderStyle: "solid",
                  }}
                >
                  <p
                    className="font-serif text-xl"
                    style={{ color: "var(--primary)", fontFamily: "var(--font-heading)" }}
                  >
                    In loving memory
                  </p>
                  <p className="text-sm" style={{ color: "var(--foreground)" }}>
                    A small preview of how memorial cards, headings, and buttons will appear.
                  </p>
                  <div
                    className="mt-3 rounded p-2 text-xs"
                    style={{
                      backgroundColor: "var(--muted)",
                      color: "var(--foreground)",
                    }}
                  >
                    Quiet, muted background area — used for grouped sections.
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      className="rounded-md px-3 py-1.5 text-sm"
                      style={{
                        backgroundColor: "var(--primary)",
                        color: "var(--primary-foreground)",
                      }}
                      tabIndex={-1}
                    >
                      Primary action
                    </button>
                    <button
                      type="button"
                      className="rounded-md border px-3 py-1.5 text-sm"
                      style={{
                        borderColor: "var(--accent)",
                        color: "var(--accent)",
                        backgroundColor: "transparent",
                      }}
                      tabIndex={-1}
                    >
                      Accent
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t pt-4">
          <Button onClick={onSave} disabled={isPending || !dirty}>
            <Save className="mr-2 h-4 w-4" />
            {isPending ? "Saving…" : "Save palette"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onResetPlatformDefault}
            disabled={isPending}
          >
            <RotateCcw className="mr-2 h-4 w-4" />
            Reset to platform default
          </Button>
          {initialTheme ? (
            <Button
              type="button"
              variant="ghost"
              onClick={onClearOverride}
              disabled={isPending}
              className="text-muted-foreground"
            >
              Clear saved palette (use platform default)
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}
