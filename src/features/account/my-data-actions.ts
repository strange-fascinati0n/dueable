"use server"

import { and, eq, inArray } from "drizzle-orm"
import { z } from "zod"
import { exportStarted, exportsToday, logExport } from "@/features/export/queries"
import {
  EXPORT_TEXT,
  LINK_BATCH,
  limitReached,
  MY_DATA_AREAS,
  MY_DATA_COLUMNS,
  myDataZipName,
  myFilePath,
  PHOTO_ID,
  pickFiles,
  type Row,
  type SkippedFile,
  stamp,
  uniqueNames,
} from "@/features/export/service"
import { manilaToday } from "@/lib/format"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { assertNotDemo, requireActionUser } from "@/server/authz"
import { db } from "@/server/db"
import { submission, submissionVersion } from "@/server/db/schema"
import { getAvatarUrl, getDownloadUrl } from "@/server/storage"
import { aboutYou, myDataPage, myFiles } from "./my-data-queries"

const partInput = z.object({
  area: z.enum(MY_DATA_AREAS),
  offset: z.number().int().min(0).max(10_000_000),
})
const linksInput = z.object({
  ids: z
    .array(z.union([z.uuid(), z.literal(PHOTO_ID)]))
    .min(1)
    .max(LINK_BATCH),
})

export type MyDataPlan = {
  zipName: string
  about: Record<string, string | null>
  areas: { area: (typeof MY_DATA_AREAS)[number]; columns: readonly string[] }[]
  files: { id: string; path: string; size: number }[]
  skipped: SkippedFile[]
}

async function me() {
  const user = await requireActionUser()
  assertNotDemo(user, "account.export")
  return user
}

/** Start "Download my data" (counts toward today's 5 downloads; not in any Activity log). */
export async function startMyData(): Promise<ActionResult<MyDataPlan>> {
  return runAction(async () => {
    const user = await me()
    const now = new Date()
    const day = manilaToday(now)
    if (limitReached(await exportsToday(user.id, day))) throw new ActionError(EXPORT_TEXT.limit)
    const [about, uploads] = await Promise.all([aboutYou(user.id), myFiles(user.id)])
    if (!about) throw new ActionError(EXPORT_TEXT.failed)

    const paths = uniqueNames(uploads.map((f) => myFilePath(f)))
    const candidates = uploads.map((f, i) => ({ id: f.versionId, path: paths[i], size: f.size }))
    if (about.avatarSource === "upload" && about.avatarKey) {
      const ext = about.avatarKey.endsWith(".jpg") ? "jpg" : "webp"
      // Photos are at most 300 KB (upload rule).
      candidates.unshift({ id: PHOTO_ID, path: `profile-photo.${ext}`, size: 300 * 1024 })
    }
    const picked = pickFiles(candidates)

    await logExport({ userId: user.id, projectId: null, choice: "my_data", day })
    console.info("[export] my data", user.id)
    return {
      zipName: myDataZipName(day),
      about: {
        name: about.name,
        nickname: about.nickname,
        email: about.email,
        google_photo_url: about.image,
        photo_shown: about.avatarSource ?? "google",
        account_created: stamp(about.createdAt),
        privacy_notice_accepted: stamp(about.consentedAt),
        downloaded: stamp(now),
      },
      areas: MY_DATA_AREAS.map((area) => ({ area, columns: MY_DATA_COLUMNS[area] })),
      files: picked.included,
      skipped: picked.skipped,
    }
  })
}

async function assertStarted(userId: string) {
  if (!(await exportStarted(userId, null, new Date())))
    throw new ActionError(EXPORT_TEXT.notStarted)
}

export async function loadMyDataPart(
  input: unknown,
): Promise<ActionResult<{ rows: Row[]; next: number | null }>> {
  return runAction(async () => {
    const parsed = partInput.safeParse(input)
    if (!parsed.success) throw new ActionError(EXPORT_TEXT.failed)
    const user = await me()
    await assertStarted(user.id)
    return myDataPage(user.id, parsed.data.area, parsed.data.offset)
  })
}

/** 5-minute links for your own uploads (submitter = you) and your uploaded photo. */
export async function myFileLinks(
  input: unknown,
): Promise<ActionResult<{ id: string; url: string }[]>> {
  return runAction(async () => {
    const parsed = linksInput.safeParse(input)
    if (!parsed.success) throw new ActionError(EXPORT_TEXT.failed)
    const user = await me()
    await assertStarted(user.id)
    const out: { id: string; url: string }[] = []
    const versionIds = parsed.data.ids.filter((id) => id !== PHOTO_ID)
    if (parsed.data.ids.includes(PHOTO_ID)) {
      const about = await aboutYou(user.id)
      if (about?.avatarSource === "upload" && about.avatarKey)
        out.push({ id: PHOTO_ID, url: await getAvatarUrl(about.avatarKey) })
    }
    if (versionIds.length) {
      const rows = await db
        .select({
          id: submissionVersion.id,
          fileKey: submissionVersion.fileKey,
          fileName: submissionVersion.fileName,
          mimeType: submissionVersion.mimeType,
        })
        .from(submissionVersion)
        .innerJoin(submission, eq(submission.id, submissionVersion.submissionId))
        .where(
          and(
            inArray(submissionVersion.id, versionIds),
            eq(submission.submitterId, user.id),
            eq(submissionVersion.kind, "file"),
          ),
        )
      for (const r of rows) {
        if (!r.fileKey) continue
        out.push({
          id: r.id,
          url: await getDownloadUrl(r.fileKey, {
            fileName: r.fileName ?? "file",
            mimeType: r.mimeType ?? "application/octet-stream",
          }),
        })
      }
    }
    return out
  })
}
