"use client"

import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  CircleDashed,
  ClipboardCheck,
  ListTodo,
  RotateCcw,
  Send,
  Star,
} from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { AttentionItem } from "../service"

const KIND_ICON = {
  task: ListTodo,
  review_task: ClipboardCheck,
  review_submission: ClipboardCheck,
  submit: Send,
  revise: RotateCcw,
  rate: Star,
  answer: CircleDashed,
}

function Row({ a, readOnly }: { a: AttentionItem; readOnly: boolean }) {
  const Icon = a.overdue ? AlertTriangle : KIND_ICON[a.kind]
  const action = readOnly ? "Open" : a.action
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Icon
        className={cn("size-5 shrink-0", a.overdue ? "text-danger" : "text-muted-foreground")}
        strokeWidth={1.5}
        aria-hidden
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium" title={a.title}>
          {a.title}
        </span>
        <span
          className={cn("truncate text-xs", a.overdue ? "text-danger" : "text-muted-foreground")}
          title={a.context}
        >
          {a.context}
        </span>
      </div>
      <Button asChild variant={action === "Open" ? "outline" : "default"}>
        <Link href={a.href}>{action}</Link>
      </Button>
    </li>
  )
}

/** First 5 always; "See all (N)" reveals the rest in place. */
export function AttentionList({
  shown,
  rest,
  total,
  readOnly,
}: {
  shown: AttentionItem[]
  rest: AttentionItem[]
  total: number
  readOnly: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col">
      <ul className="flex flex-col divide-y" id="attention-items">
        {shown.map((a) => (
          <Row key={a.key} a={a} readOnly={readOnly} />
        ))}
        {open ? rest.map((a) => <Row key={a.key} a={a} readOnly={readOnly} />) : null}
      </ul>
      {rest.length > 0 ? (
        <Button
          type="button"
          variant="ghost"
          aria-expanded={open}
          aria-controls="attention-items"
          onClick={() => setOpen((o) => !o)}
          className="mt-1 self-start px-2 text-primary"
        >
          {open ? (
            <ChevronUp className="size-4" aria-hidden />
          ) : (
            <ChevronDown className="size-4" aria-hidden />
          )}
          {open ? "Show less" : `See all (${total})`}
        </Button>
      ) : null}
    </div>
  )
}
