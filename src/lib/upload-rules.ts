// Pure upload validation, shared by createUploadUrl() and the finalize action.

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024
export const STORAGE_CAP_BYTES = 8 * 1024 * 1024 * 1024

export const ALLOWED_TYPES: Record<string, readonly string[]> = {
  pdf: ["application/pdf"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  webp: ["image/webp"],
}

/** For <input accept>. Listing image types lets iPhone Safari convert HEIC to JPEG. */
export const ACCEPT_ATTR = [
  ".pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.webp",
  ...new Set(Object.values(ALLOWED_TYPES).flat()),
].join(",")

export const UPLOAD_TYPE_ERROR =
  "Dueable accepts PDF, Word, PowerPoint, Excel or image files up to 25 MB."
export const STORAGE_FULL_ERROR =
  "Storage is full for this prototype. Submit a Google Drive link instead."

export type UploadCheck =
  { ok: true; ext: string; mimeType: string; safeName: string } | { ok: false; error: string }

/** Display-only file name: strip any path, control chars and odd characters; keep ≤120 chars. */
export function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ""
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
  const trimmed = cleaned.length > 120 ? cleaned.slice(cleaned.length - 120) : cleaned
  return trimmed || "file"
}

/** Lowercase extension of the last segment, or "" if none. */
export function extensionOf(name: string): string {
  const base = sanitizeFileName(name)
  const dot = base.lastIndexOf(".")
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : ""
}

export function validateUpload(input: {
  fileName: string
  mimeType: string
  size: number
  storedBytes: number
}): UploadCheck {
  const ext = extensionOf(input.fileName)
  const allowed = ALLOWED_TYPES[ext]
  if (!allowed || !allowed.includes(input.mimeType.toLowerCase())) {
    return { ok: false, error: UPLOAD_TYPE_ERROR }
  }
  if (!Number.isInteger(input.size) || input.size <= 0 || input.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: UPLOAD_TYPE_ERROR }
  }
  if (input.storedBytes + input.size > STORAGE_CAP_BYTES) {
    return { ok: false, error: STORAGE_FULL_ERROR }
  }
  return {
    ok: true,
    ext: ext === "jpeg" ? "jpg" : ext,
    mimeType: input.mimeType.toLowerCase(),
    safeName: sanitizeFileName(input.fileName),
  }
}

/** Is this object key one we generated? `submissions/<uuid>.<ext>` only. */
export function isSubmissionKey(key: string): boolean {
  return /^submissions\/[0-9a-f-]{36}\.(pdf|docx|pptx|xlsx|png|jpg|webp)$/.test(key)
}
