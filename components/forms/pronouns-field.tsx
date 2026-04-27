"use client"

import { useEffect, useId, useState } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const PRONOUN_PRESETS = [
  "she/her",
  "he/him",
  "they/them",
  "she/they",
  "he/they",
] as const

export const PRONOUN_OPTIONS = [
  { value: "__none__", label: "Prefer not to say" },
  ...PRONOUN_PRESETS.map((value) => ({ value, label: value })),
  { value: "__other__", label: "Other..." },
] as const

const PRESET_SET = new Set<string>(PRONOUN_PRESETS)

function deriveInitial(value: string): { selected: string; custom: string } {
  const trimmed = (value ?? "").trim()
  if (!trimmed) return { selected: "__none__", custom: "" }
  if (PRESET_SET.has(trimmed)) return { selected: trimmed, custom: "" }
  return { selected: "__other__", custom: trimmed }
}

type PronounsFieldProps = {
  initialValue?: string
  name?: string
  label?: string
  disabled?: boolean
  id?: string
  /**
   * Optional callback fired with the resolved pronouns string whenever
   * the selection or custom-text changes. Useful for callers that don't
   * submit via FormData (e.g. pre-auth intake building a redirect URL).
   */
  onValueChange?: (value: string) => void
}

/**
 * Shared pronouns control: shadcn Select with a sentinel "Other..." option that
 * reveals a free-text input. The hidden input named `name` (default `pronouns`)
 * carries the resolved string ("" when "Prefer not to say", the preset value
 * otherwise, or the trimmed custom value when "Other..." is selected). The
 * visible custom text input has no `name` attribute, so it never reaches the
 * server payload.
 */
export function PronounsField({
  initialValue = "",
  name = "pronouns",
  label = "Pronouns (optional)",
  disabled = false,
  id,
  onValueChange,
}: PronounsFieldProps) {
  const generatedId = useId()
  const fieldId = id ?? `pronouns-${generatedId}`
  const initial = deriveInitial(initialValue)
  const [selected, setSelected] = useState<string>(initial.selected)
  const [custom, setCustom] = useState<string>(initial.custom)

  // Re-sync if the consumer remounts with a different initial value.
  useEffect(() => {
    const next = deriveInitial(initialValue)
    setSelected(next.selected)
    setCustom(next.custom)
  }, [initialValue])

  const resolvedValue =
    selected === "__none__"
      ? ""
      : selected === "__other__"
        ? custom.trim()
        : selected

  useEffect(() => {
    onValueChange?.(resolvedValue)
  }, [resolvedValue, onValueChange])

  return (
    <div className="space-y-2">
      <Label htmlFor={fieldId}>{label}</Label>
      <Select
        value={selected}
        onValueChange={(next) => {
          setSelected(next)
          if (next !== "__other__") setCustom("")
        }}
        disabled={disabled}
      >
        <SelectTrigger id={fieldId} className="w-full">
          <SelectValue placeholder="Prefer not to say" />
        </SelectTrigger>
        <SelectContent>
          {PRONOUN_OPTIONS.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {selected === "__other__" ? (
        <Input
          aria-label="Custom pronouns"
          placeholder="e.g. xe/xem"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          disabled={disabled}
          maxLength={64}
        />
      ) : null}
      <input type="hidden" name={name} value={resolvedValue} />
    </div>
  )
}
