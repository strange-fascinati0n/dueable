"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { DEMO_HELPER } from "@/features/demo/service"
import { savePrivacySetting } from "../actions"
import {
  BELL_GROUP_KEYS,
  BELL_GROUP_LABELS,
  PRIVACY_TEXT,
  type Prefs,
  type SettingInput,
} from "../service"

function Row({
  id,
  label,
  help,
  checked,
  disabled,
  onChange,
}: {
  id: string
  label: string
  help?: string
  checked: boolean
  disabled: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 py-2">
      <Label
        htmlFor={id}
        className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-0.5"
      >
        <span className="font-medium">{label}</span>
        {help ? <span className="text-sm font-normal text-muted-foreground">{help}</span> : null}
      </Label>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  )
}

/** Account › Privacy switches: saved on change with a toast. The demo sees them disabled. */
export function PrivacySettings({ initial, demo }: { initial: Prefs; demo: boolean }) {
  const [prefs, setPrefs] = useState(initial)
  const [pending, start] = useTransition()
  const disabled = demo || pending

  const save = (input: SettingInput) => {
    start(async () => {
      const res = await savePrivacySetting(input)
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      setPrefs(res.data.prefs)
      toast.success(res.data.message)
    })
  }

  return (
    <div className="flex flex-col">
      <Row
        id="hide-photo"
        label={PRIVACY_TEXT.hidePhoto}
        help={PRIVACY_TEXT.hidePhotoHelp}
        checked={prefs.hidePhoto}
        disabled={disabled}
        onChange={(on) => save({ setting: "hidePhoto", on })}
      />
      <Row
        id="ai-opt-out"
        label={PRIVACY_TEXT.aiOptOut}
        help={PRIVACY_TEXT.aiOptOutHelp}
        checked={prefs.aiOptOut}
        disabled={disabled}
        onChange={(on) => save({ setting: "aiOptOut", on })}
      />
      <fieldset className="mt-3 flex flex-col border-t pt-3">
        <legend className="sr-only">{PRIVACY_TEXT.bells}</legend>
        <p aria-hidden className="font-medium">
          {PRIVACY_TEXT.bells}
        </p>
        {BELL_GROUP_KEYS.map((g) => (
          <Row
            key={g}
            id={`bell-${g}`}
            label={BELL_GROUP_LABELS[g]}
            checked={!prefs.mutedKinds.includes(g)}
            disabled={disabled}
            onChange={(on) => save({ setting: "bell", group: g, on })}
          />
        ))}
        <p className="text-sm text-muted-foreground">{PRIVACY_TEXT.signInNote}</p>
      </fieldset>
      {demo ? <p className="mt-2 text-xs text-muted-foreground">{DEMO_HELPER}</p> : null}
    </div>
  )
}
