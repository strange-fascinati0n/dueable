"use client"

import { CheckCircle2, ChevronRight, Star } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState } from "react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { StatusPill } from "@/components/status-pill"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useAction } from "@/components/use-action"
import type { MemberRole } from "@/server/db/schema"
import { closeRound } from "../actions"
import type { PeerSection as PeerData } from "../queries"
import {
  ALL_RATED,
  closeConfirmText,
  closedLine,
  closedMeta,
  myProgressText,
  NEED_TWO,
  NO_ROUNDS,
  openRoundLine,
  RESULTS_PENDING,
} from "../service"
import { StartRoundDialog } from "./start-round-dialog"

export function PeerSection({
  projectId,
  role,
  data,
  nowMs,
  defaultTitle,
  openNew,
}: {
  projectId: string
  role: MemberRole
  data: PeerData
  nowMs: number
  defaultTitle: string
  openNew: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  const now = new Date(nowMs)
  const { view, open, closed } = data
  const [startOpen, setStartOpen] = useState(openNew && view.canStart)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const { run, pending } = useAction()
  const rateHref = `/p/${projectId}/insights/rate`

  const onStartChange = (o: boolean) => {
    setStartOpen(o)
    if (!o && openNew) router.replace(`${pathname}?tab=peer`, { scroll: false })
  }

  return (
    <section
      className="flex flex-col gap-4"
      aria-labelledby="peer-h"
      data-print={role === "member" ? "hide" : undefined}
    >
      {/* The Insights tab already says "Peer evaluation"; the heading stays for screen readers. */}
      <h2 id="peer-h" className="sr-only">
        Peer evaluation
      </h2>

      {open ? (
        <Card className="flex flex-col gap-3 p-4 shadow-card" data-print="hide">
          <p className="font-medium break-words">
            {open.progress ? openRoundLine(open.title, open.progress) : `${open.title} · Open`}
          </p>
          {open.progress ? (
            <p className="text-sm text-muted-foreground">{RESULTS_PENDING}</p>
          ) : null}
          {view.allRated ? (
            <p className="flex items-start gap-2 text-sm">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
              <span>
                {ALL_RATED}{" "}
                <Link href={rateHref} className="text-primary underline-offset-4 hover:underline">
                  Edit ratings
                </Link>
              </span>
            </p>
          ) : null}
          {view.showRateButton || view.canClose ? (
            <div className="flex flex-wrap items-center gap-3">
              {view.showRateButton ? (
                <>
                  <Button asChild>
                    <Link href={rateHref}>
                      <Star aria-hidden /> Rate your teammates
                    </Link>
                  </Button>
                  {open.mine ? (
                    <span className="tabular text-sm text-muted-foreground">
                      {myProgressText(open.mine)}
                    </span>
                  ) : null}
                </>
              ) : null}
              {view.canClose ? (
                <Button
                  variant="outline"
                  className="sm:ml-auto"
                  disabled={pending}
                  onClick={() => setConfirmOpen(true)}
                >
                  Close round
                </Button>
              ) : null}
            </div>
          ) : null}
        </Card>
      ) : null}

      {!open && closed.length === 0 ? (
        <p className="text-sm text-muted-foreground">{NO_ROUNDS}</p>
      ) : null}
      {view.canStart ? (
        <div data-print="hide">
          <Button
            variant={closed.length ? "outline" : "default"}
            onClick={() => setStartOpen(true)}
          >
            Start peer evaluation
          </Button>
        </div>
      ) : null}
      {view.needTwo ? (
        <p className="text-sm text-muted-foreground" data-print="hide">
          {NEED_TWO}
        </p>
      ) : null}

      {closed.length && !view.showResults ? (
        <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
          {closed.map((r) => (
            <li key={r.id} className="break-words">
              {closedLine(r.title, r.closedAt, now)}
            </li>
          ))}
        </ul>
      ) : null}

      {closed.length && view.showResults ? (
        <div className="flex flex-col gap-3">
          <h3 className="text-lead font-semibold">Past evaluations</h3>
          {closed.map((r, i) => (
            <details
              key={r.id}
              open={i === 0}
              data-print-open
              className="group rounded-xl border bg-card shadow-card"
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <ChevronRight
                  className="size-4 shrink-0 transition-transform group-open:rotate-90"
                  aria-hidden
                  data-print="hide"
                />
                <span className="min-w-0 flex-1 font-medium break-words">{r.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {closedMeta(r.closedAt, now)}
                </span>
              </summary>
              <ul className="divide-y border-t">
                {(r.results ?? []).map((p) => (
                  <li key={p.userId} className="flex flex-col gap-2 px-4 py-3" data-print="row">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="font-medium break-words">{p.name}</span>
                        {p.former ? <StatusPill>Former member</StatusPill> : null}
                      </span>
                      <span className="tabular text-sm">{p.text}</span>
                    </div>
                    {p.comments.length ? (
                      <ul className="flex flex-col gap-1.5">
                        {p.comments.map((c, j) => (
                          <li
                            key={j}
                            className="rounded-md bg-muted px-3 py-2 text-sm break-words whitespace-pre-line"
                          >
                            {c}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      ) : null}

      <StartRoundDialog
        projectId={projectId}
        open={startOpen}
        onOpenChange={onStartChange}
        defaultTitle={defaultTitle}
      />
      {open ? (
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={closeConfirmText(open.title)}
          confirmLabel="Close round"
          onConfirm={() => void run(() => closeRound({ roundId: open.id }))}
        />
      ) : null}
    </section>
  )
}
