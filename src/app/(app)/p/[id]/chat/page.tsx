import type { Metadata } from "next"
import { z } from "zod"
import { ChatView } from "@/features/chat/components/chat-view"
import { getLatestPage, getPageAround, listChatPeople, markRead } from "@/features/chat/queries"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Chat" }

export default async function ChatPage({ params, searchParams }: PageProps<"/p/[id]/chat">) {
  const { id } = await params
  const sp = await searchParams
  const ctx = await requirePermission(id, "chat.view")
  const target = z.uuid().safeParse(sp.m)
  const serverNow = new Date().getTime()
  const [around, people] = await Promise.all([
    target.success ? getPageAround(id, target.data) : Promise.resolve(null),
    listChatPeople(id),
  ])
  const page = around ?? (await getLatestPage(id))
  await markRead(ctx.user.id, id)

  return (
    <ChatView
      key={around ? target.data : "latest"}
      projectId={id}
      me={{ id: ctx.user.id, role: ctx.role }}
      archived={Boolean(ctx.project.archivedAt)}
      initial={page}
      people={people}
      highlight={around && target.success ? target.data : null}
      serverNow={serverNow}
    />
  )
}
