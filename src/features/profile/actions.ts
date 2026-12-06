"use server"

import { eq } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { isAvatarKey, validateAvatarUpload } from "@/lib/upload-rules"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { assertNotDemo, assertWritable, requireActionUser } from "@/server/authz"
import { db } from "@/server/db"
import { user } from "@/server/db/schema"
import { createAvatarUploadUrl, headObjectSize } from "@/server/storage"
import { avatarKeyInUse } from "./queries"
import { nicknameInput, PHOTO_UPLOAD_ERROR } from "./service"

const uploadRequest = z.object({
  mimeType: z.enum(["image/webp", "image/jpeg"]),
  size: z.number().int().positive(),
})
const finalizeInput = z.object({ key: z.string().refine(isAvatarKey) })
const sourceInput = z.object({ source: z.enum(["google", "none"]) })

async function profileUser() {
  const me = await requireActionUser()
  assertNotDemo(me, "profile")
  assertWritable()
  return me
}

function refreshAll() {
  // Names and photos show on every page.
  revalidatePath("/", "layout")
}

/** Save (or clear) my nickname. Empty → show my Google name again. */
export async function updateNickname(input: { nickname: string }): Promise<ActionResult> {
  return runAction(async () => {
    const me = await profileUser()
    const r = nicknameInput.safeParse(input)
    if (!r.success) throw new ActionError(r.error.issues[0]?.message ?? "Please check the form.")
    await db.update(user).set({ nickname: r.data.nickname }).where(eq(user.id, me.id))
    refreshAll()
  })
}

/** Step 1 of a photo upload: a 5-minute presigned PUT for the cropped, re-encoded image. */
export async function requestAvatarUpload(
  input: z.input<typeof uploadRequest>,
): Promise<ActionResult<{ key: string; url: string; mimeType: string }>> {
  return runAction(async () => {
    await profileUser()
    const r = uploadRequest.safeParse(input)
    if (!r.success) throw new ActionError(PHOTO_UPLOAD_ERROR)
    const ticket = await createAvatarUploadUrl(r.data)
    if (!ticket.ok) throw new ActionError(PHOTO_UPLOAD_ERROR)
    return { key: ticket.key, url: ticket.url, mimeType: ticket.mimeType }
  })
}

/** Step 2: re-check the stored size, then make it my photo. The old object is kept. */
export async function finalizeAvatar(input: { key: string }): Promise<ActionResult> {
  return runAction(async () => {
    const me = await profileUser()
    const r = finalizeInput.safeParse(input)
    if (!r.success) throw new ActionError(PHOTO_UPLOAD_ERROR)
    const { key } = r.data
    if (await avatarKeyInUse(key)) throw new ActionError(PHOTO_UPLOAD_ERROR)
    const size = await headObjectSize(key)
    const mimeType = key.endsWith(".jpg") ? "image/jpeg" : "image/webp"
    if (!size || !validateAvatarUpload({ mimeType, size }).ok) {
      throw new ActionError(PHOTO_UPLOAD_ERROR)
    }
    await db.update(user).set({ avatarKey: key, avatarSource: "upload" }).where(eq(user.id, me.id))
    console.info("[profile] photo updated", me.id)
    refreshAll()
  })
}

/** "Use Google photo" or "Remove photo" (initials). The uploaded key stays for a later switch. */
export async function setAvatarSource(input: { source: "google" | "none" }): Promise<ActionResult> {
  return runAction(async () => {
    const me = await profileUser()
    const r = sourceInput.safeParse(input)
    if (!r.success) throw new ActionError("Please try again.")
    await db.update(user).set({ avatarSource: r.data.source }).where(eq(user.id, me.id))
    refreshAll()
  })
}
