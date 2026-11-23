import { NextResponse } from "next/server"
import { z } from "zod"
import { getAvatarTarget, sharesActiveProject } from "@/features/profile/queries"
import { canSeeAvatar } from "@/features/profile/service"
import { getSession } from "@/server/authz"
import { getAvatarUrl } from "@/server/storage"

/**
 * Uploaded profile photo. Signed-in viewer must be the person or share a project with them (both
 * active members); then a 302 to a 5-minute presigned GET, cached privately for 4 minutes.
 * Everyone else gets a plain 404 (the avatar falls back to initials).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ userId: string }> }) {
  const notFound = () =>
    new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } })
  const { userId } = await params
  if (!z.uuid().safeParse(userId).success) return notFound()
  const session = await getSession()
  if (!session || !session.user.consentedAt || session.user.deletedAt) return notFound()

  const target = await getAvatarTarget(userId)
  if (!target || target.avatarSource !== "upload" || !target.avatarKey) return notFound()
  const viewerId = session.user.id
  const allowed = canSeeAvatar({
    viewerId,
    targetId: userId,
    targetDeleted: Boolean(target.deletedAt),
    sharesActiveProject: viewerId === userId ? true : await sharesActiveProject(viewerId, userId),
  })
  if (!allowed) return notFound()

  const url = await getAvatarUrl(target.avatarKey)
  return NextResponse.redirect(url, {
    status: 302,
    headers: { "Cache-Control": "private, max-age=240" },
  })
}
