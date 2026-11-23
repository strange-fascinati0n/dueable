import { NextResponse } from "next/server"
import { getChanges, markRead } from "@/features/chat/queries"
import { pollQuery } from "@/features/chat/schema"
import { ActionError } from "@/server/action"
import { requireProjectAction } from "@/server/project-access"

const headers = { "Cache-Control": "no-store" }

/**
 * Chat polling (every 5 s while the chat is open and visible): messages created, edited or removed
 * after `after` (epoch ms). Non-members get a plain 404; a signed-out or ended session gets 401 with
 * where to go. Marks the chat read when others' messages arrive. Logs nothing but errors (IDs only).
 */
export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  const parsed = pollQuery.safeParse({
    projectId,
    after: new URL(req.url).searchParams.get("after") ?? "0",
  })
  if (!parsed.success) return NextResponse.json({ error: "not_found" }, { status: 404, headers })

  let userId: string
  try {
    const ctx = await requireProjectAction(parsed.data.projectId, "chat.view")
    userId = ctx.user.id
  } catch (e) {
    if (e instanceof ActionError && e.redirectTo && e.redirectTo !== "/projects") {
      return NextResponse.json({ redirectTo: e.redirectTo }, { status: 401, headers })
    }
    return NextResponse.json({ error: "not_found" }, { status: 404, headers })
  }

  try {
    const changes = await getChanges(parsed.data.projectId, parsed.data.after)
    if (changes.messages.some((m) => m.authorId !== userId && !m.removedAt)) {
      await markRead(userId, parsed.data.projectId)
    }
    return NextResponse.json(changes, { headers })
  } catch (e) {
    console.error("[chat] poll failed", e instanceof Error ? e.name : "unknown")
    return NextResponse.json({ error: "failed" }, { status: 500, headers })
  }
}
