import { randomUUID } from "node:crypto"
import {
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { env } from "@/env"
import {
  isAvatarKey,
  isStoredKey,
  isSubmissionKey,
  validateAvatarUpload,
  validateUpload,
} from "@/lib/upload-rules"

const PRESIGN_SECONDS = 5 * 60

const globalForS3 = globalThis as unknown as { s3?: S3Client }
const s3 =
  globalForS3.s3 ??
  new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: true,
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
    // R2 doesn't support the newer default checksum headers on presigned PUTs.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  })
if (process.env.NODE_ENV !== "production") globalForS3.s3 = s3

export type UploadTicket =
  | { ok: true; key: string; url: string; safeName: string; mimeType: string }
  | { ok: false; error: string }

/**
 * Validate type/size/app cap server-side, then issue a 5-minute presigned PUT for a
 * generated key `submissions/<uuid>.<ext>` (never a user path). Caller must check permission first.
 */
export async function createUploadUrl(input: {
  fileName: string
  mimeType: string
  size: number
  storedBytes: number
}): Promise<UploadTicket> {
  const check = validateUpload(input)
  if (!check.ok) return check
  const key = `submissions/${randomUUID()}.${check.ext}`
  const url = await getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      ContentType: check.mimeType,
      ContentLength: input.size,
    }),
    { expiresIn: PRESIGN_SECONDS },
  )
  return { ok: true, key, url, safeName: check.safeName, mimeType: check.mimeType }
}

/**
 * Profile photo: the browser already cropped and re-encoded it (WebP, or JPEG where WebP encoding
 * isn't available) to ≤ 300 KB. Generated key `avatars/<uuid>.<ext>`, 5-minute presigned PUT.
 */
export async function createAvatarUploadUrl(input: {
  mimeType: string
  size: number
}): Promise<{ ok: true; key: string; url: string; mimeType: string } | { ok: false }> {
  const check = validateAvatarUpload(input)
  if (!check.ok) return check
  const key = `avatars/${randomUUID()}.${check.ext}`
  const url = await getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      ContentType: check.mimeType,
      ContentLength: input.size,
    }),
    { expiresIn: PRESIGN_SECONDS },
  )
  return { ok: true, key, url, mimeType: check.mimeType }
}

/** Presigned GET for a profile photo (inline). Only call after the avatar visibility check. */
export async function getAvatarUrl(key: string): Promise<string> {
  if (!isAvatarKey(key)) throw new Error("Invalid avatar key")
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      ResponseCacheControl: "private, max-age=300",
    }),
    { expiresIn: PRESIGN_SECONDS },
  )
}

/** Size of an uploaded object (finalize re-check), or null if missing. */
export async function headObjectSize(key: string): Promise<number | null> {
  if (!isStoredKey(key)) return null
  try {
    const res = await s3.send(new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: key }))
    return res.ContentLength ?? null
  } catch {
    return null
  }
}

/**
 * 5-minute presigned GET. Only call after a permission check. Attachment disposition with the
 * original (sanitized) file name, except inline image/PDF previews.
 */
export async function getDownloadUrl(
  key: string,
  opts: { fileName: string; mimeType: string; inline?: boolean },
): Promise<string> {
  if (!isSubmissionKey(key)) throw new Error("Invalid file key")
  const ascii = opts.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "")
  const disposition = `${opts.inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(opts.fileName)}`
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      ResponseContentDisposition: disposition,
      ResponseContentType: opts.mimeType,
    }),
    { expiresIn: PRESIGN_SECONDS },
  )
}

/** Server-side upload (seed only). */
export async function putObject(key: string, body: Uint8Array, contentType: string) {
  if (!isStoredKey(key)) throw new Error("Invalid file key")
  await s3.send(
    new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: body, ContentType: contentType }),
  )
}

export async function storageHealthy(): Promise<boolean> {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }))
    return true
  } catch {
    return false
  }
}
