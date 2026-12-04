"use client"

import { CircleOff, Ellipsis, Pencil } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { useAction } from "@/components/use-action"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { setProposalWithdrawn } from "../proposal-actions"
import { PROPOSAL_WITHDRAWN, WITHDRAW_CONFIRM } from "../proposals"

/** Desktop: [Edit] + ⋯ (Withdraw proposal). Phone: ⋯ (Edit, Withdraw proposal). */
export function ProposalMenu({ projectId, proposalId }: { projectId: string; proposalId: string }) {
  const { run, pending } = useAction()
  const [confirm, setConfirm] = useState(false)
  const editHref = `/p/${projectId}/meetings/proposals/${proposalId}?edit=1`

  function withdraw() {
    setConfirm(false)
    run(() => setProposalWithdrawn({ projectId, proposalId, withdrawn: true }), {
      onSuccess: () =>
        toast(PROPOSAL_WITHDRAWN, {
          duration: 5000,
          action: {
            label: "Undo",
            onClick: () =>
              run(() => setProposalWithdrawn({ projectId, proposalId, withdrawn: false })),
          },
        }),
    })
  }

  return (
    <div className="flex shrink-0 items-center gap-1">
      <Button asChild variant="outline" className="hidden md:inline-flex">
        <Link href={editHref}>
          <Pencil aria-hidden /> Edit
        </Link>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="More proposal actions" disabled={pending}>
            <Ellipsis aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          <DropdownMenuItem asChild className="md:hidden">
            <Link href={editHref}>
              <Pencil aria-hidden /> Edit
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirm(true)}>
            <CircleOff aria-hidden /> Withdraw proposal
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={WITHDRAW_CONFIRM}
        confirmLabel="Withdraw"
        destructive
        onConfirm={withdraw}
      />
    </div>
  )
}
