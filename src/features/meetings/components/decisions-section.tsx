"use client"

import { Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react"
import { useId, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useAction } from "@/components/use-action"
import { addDecision, editDecision, setDecisionArchived } from "../actions"
import { MAX_DECISION } from "../schema"

export const NO_DECISIONS = "No decisions recorded."
const DECISION_REMOVED = "Decision removed"

/** A meeting's decisions. Leaders (`editable`): add, edit inline, remove with Undo. */
export function DecisionList({
  projectId,
  meetingId,
  decisions,
  editable,
}: {
  projectId: string
  meetingId: string
  decisions: { id: string; text: string }[]
  editable: boolean
}) {
  const id = useId()
  const { run, pending } = useAction()
  const [draft, setDraft] = useState("")
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const ref = { projectId, meetingId }

  const remove = (decisionId: string) =>
    run(() => setDecisionArchived({ ...ref, decisionId, archived: true }), {
      onSuccess: () =>
        toast(DECISION_REMOVED, {
          duration: 5000,
          action: {
            label: "Undo",
            onClick: () => run(() => setDecisionArchived({ ...ref, decisionId, archived: false })),
          },
        }),
    })

  return (
    <div className="flex flex-col gap-3">
      {decisions.length ? (
        <ul className="flex flex-col divide-y">
          {decisions.map((d, i) =>
            editing?.id === d.id ? (
              <li key={d.id} className="py-2">
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    run(() => editDecision({ ...ref, decisionId: d.id, text: editing.text }), {
                      onSuccess: () => setEditing(null),
                    })
                  }}
                >
                  <Input
                    aria-label={`Decision ${i + 1}`}
                    value={editing.text}
                    maxLength={MAX_DECISION}
                    autoFocus
                    onChange={(e) => setEditing({ id: d.id, text: e.target.value })}
                  />
                  <Button
                    type="submit"
                    size="icon"
                    aria-label="Save decision"
                    disabled={pending || !editing.text.trim()}
                  >
                    <Check aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Cancel editing"
                    onClick={() => setEditing(null)}
                  >
                    <X aria-hidden />
                  </Button>
                </form>
              </li>
            ) : (
              <li key={d.id} className="flex items-start gap-2 py-2">
                <span
                  aria-hidden
                  className="mt-2 size-1.5 shrink-0 rounded-full bg-foreground/60"
                />
                <span className="min-w-0 flex-1 py-0.5 text-sm break-words">{d.text}</span>
                {editable ? (
                  <span className="-my-1 flex shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit decision ${i + 1}`}
                      onClick={() => setEditing({ id: d.id, text: d.text })}
                    >
                      <Pencil aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove decision ${i + 1}`}
                      disabled={pending}
                      onClick={() => remove(d.id)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </span>
                ) : null}
              </li>
            ),
          )}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{NO_DECISIONS}</p>
      )}
      {editable ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            run(() => addDecision({ ...ref, text: draft }), { onSuccess: () => setDraft("") })
          }}
        >
          <label htmlFor={`${id}-new`} className="sr-only">
            New decision
          </label>
          <Input
            id={`${id}-new`}
            value={draft}
            maxLength={MAX_DECISION}
            placeholder="What the group agreed on"
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button type="submit" variant="outline" disabled={pending || !draft.trim()}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}
            Add decision
          </Button>
        </form>
      ) : null}
    </div>
  )
}
