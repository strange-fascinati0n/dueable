import { eq } from "drizzle-orm"
import { NextResponse } from "next/server"
import { z } from "zod"
import { canSeeSubmission } from "@/features/submissions/service"
import { getSession } from "@/server/authz"
import { db } from "@/server/db"
import { deliverable, projectMember, submission, submissionVersion } from "@/server/db/schema"
import { getDownloadUrl } from "@/server/storage"
import { and, isNull } from "drizzle-orm"

/**
 * Permission check, then a 302 to a 5-minute presigned GET. `?inline=1` for image/PDF previews,
 * otherwise attachment with the original file name. Non-viewers get a plain 404.
 */
export async function GET(req: Request, { params }: { params: Promise<{ versionId: string }> }) {
  const notFound = () =>
    new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } })
  const { versionId } = await params
  if (!z.uuid().safeParse(versionId).success) return notFound()
  const session = await getSession()
  if (!session || !session.user.consentedAt) return notFound()

  const [row] = await db
    .select({
      version: submissionVersion,
      submitterId: submission.submitterId,
      projectId: deliverable.projectId,
    })
    .from(submissionVersion)
    .innerJoin(submission, eq(submission.id, submissionVersion.submissionId))
    .innerJoin(deliverable, eq(deliverable.id, submission.deliverableId))
    .where(eq(submissionVersion.id, versionId))
  if (!row || row.version.kind !== "file" || !row.version.fileKey) return notFound()

  const [m] = await db
    .select({ role: projectMember.role })
    .from(projectMember)
    .where(
      and(
        eq(projectMember.projectId, row.projectId),
        eq(projectMember.userId, session.user.id),
        isNull(projectMember.removedAt),
      ),
    )
  if (!m || !canSeeSubmission({ id: session.user.id, role: m.role }, row.submitterId))
    return notFound()

  const mime = row.version.mimeType ?? "application/octet-stream"
  const wantsInline = new URL(req.url).searchParams.get("inline") === "1"
  const inline = wantsInline && (mime.startsWith("image/") || mime === "application/pdf")
  const url = await getDownloadUrl(row.version.fileKey, {
    fileName: row.version.fileName ?? "file",
    mimeType: mime,
    inline,
  })
  return NextResponse.redirect(url, {
    status: 302,
    headers: { "Cache-Control": "no-store, private" },
  })
}
