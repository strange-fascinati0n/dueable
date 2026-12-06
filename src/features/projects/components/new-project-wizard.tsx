"use client"

import { BookOpen, CalendarHeart, FileText, HandCoins, Loader2 } from "lucide-react"
import Link from "next/link"
import { useState, useTransition } from "react"
import { ShareLinkButton } from "@/components/share-link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import type { ProjectTemplate } from "@/server/db/schema"
import { createProject } from "../actions"
import { SchoolFields } from "./school-fields"
import { formatInviteCode, starterTaskLabel, TEMPLATES } from "../service"

const ICONS: Record<ProjectTemplate, typeof BookOpen> = {
  thesis: BookOpen,
  org_event: CalendarHeart,
  grant: HandCoins,
  blank: FileText,
}
const ORDER: ProjectTemplate[] = ["thesis", "org_event", "grant", "blank"]

function StepDots({ step }: { step: 1 | 2 }) {
  return (
    <div className="flex items-center gap-2" aria-label={`Step ${step} of 2`}>
      {[1, 2].map((s) => (
        <span
          key={s}
          className={cn(
            "h-2 rounded-full transition-all",
            s === step ? "w-6 bg-primary" : "w-2 bg-border",
          )}
        />
      ))}
    </div>
  )
}

export function NewProjectWizard({ origin }: { origin: string }) {
  const [step, setStep] = useState<1 | 2>(1)
  const [template, setTemplate] = useState<ProjectTemplate>("thesis")
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<{ id: string; inviteCode: string; name: string } | null>(
    null,
  )
  const [pending, start] = useTransition()

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const name = String(form.get("name") ?? "")
    setError(null)
    start(async () => {
      const res = await createProject({
        name,
        description: String(form.get("description") ?? ""),
        school: String(form.get("school") ?? ""),
        section: String(form.get("section") ?? ""),
        template,
      })
      if (!res.ok) {
        setError(res.error)
        return
      }
      setCreated({ ...res.data, name: name.trim() })
      setStep(2)
    })
  }

  if (step === 2 && created) {
    const url = `${origin}/join/${created.inviteCode}`
    return (
      <div className="flex flex-col gap-6">
        <StepDots step={2} />
        <h1 className="text-display">Invite your group</h1>
        <Card className="flex flex-col gap-4 p-4 shadow-card">
          <ShareLinkButton url={url} title={`Join ${created.name} on Dueable`} />
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Invite code</span>
            <span className="tabular text-title font-semibold tracking-widest">
              {formatInviteCode(created.inviteCode)}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Anyone with this link can join as a Member. You can change roles later.
          </p>
        </Card>
        <Button asChild size="lg" className="self-start">
          <Link href={`/p/${created.id}`}>Go to project</Link>
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <StepDots step={1} />
      <h1 className="text-display">Name your project</h1>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="name">Name</Label>
        <Input
          id="name"
          name="name"
          required
          maxLength={60}
          placeholder="Thesis Group 3"
          autoFocus
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="description">
          Description <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea id="description" name="description" maxLength={280} rows={2} />
      </div>
      <SchoolFields />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Template</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup">
          {ORDER.map((t) => {
            const Icon = ICONS[t]
            const selected = template === t
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setTemplate(t)}
                className={cn(
                  "flex items-start gap-3 rounded-xl border bg-card p-4 text-left shadow-card transition-colors duration-150",
                  selected ? "border-primary ring-1 ring-primary" : "hover:border-primary/40",
                )}
              >
                <Icon
                  className={cn(
                    "mt-0.5 size-5 shrink-0",
                    selected ? "text-primary" : "text-muted-foreground",
                  )}
                  strokeWidth={1.5}
                  aria-hidden
                />
                <span className="flex flex-col gap-0.5">
                  <span className="font-semibold">{TEMPLATES[t].label}</span>
                  <span className="text-sm text-muted-foreground">{TEMPLATES[t].description}</span>
                  <span className="text-xs text-muted-foreground">{starterTaskLabel(t)}</span>
                </span>
              </button>
            )
          })}
        </div>
      </fieldset>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="self-start" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Create project
      </Button>
    </form>
  )
}
