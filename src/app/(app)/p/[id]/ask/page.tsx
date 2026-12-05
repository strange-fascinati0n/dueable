import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { env } from "@/env"
import { AskPage } from "@/features/assistant/components/ask-page"
import { assistantEnabled } from "@/features/assistant/service"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Ask AI" }

/** Ask Dueable as a full page: the same conversation as the panel (no bubble here). */
export default async function AskAiPage({ params }: PageProps<"/p/[id]/ask">) {
  const { id } = await params
  await requirePermission(id, "assistant.ask")
  if (!assistantEnabled(env)) notFound()
  return <AskPage />
}
