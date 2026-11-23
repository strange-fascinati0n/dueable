import { describe, expect, it } from "vitest"
import {
  AVATAR_MAX_BYTES,
  isAvatarKey,
  isStoredKey,
  isSubmissionKey,
  MAX_UPLOAD_BYTES,
  sanitizeFileName,
  STORAGE_CAP_BYTES,
  STORAGE_FULL_ERROR,
  UPLOAD_TYPE_ERROR,
  validateAvatarUpload,
  validateUpload,
} from "./upload-rules"

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const ok = { fileName: "Chapter 2.docx", mimeType: DOCX, size: 1000, storedBytes: 0 }

describe("validateUpload", () => {
  it("accepts allowed types", () => {
    expect(validateUpload(ok)).toMatchObject({ ok: true, ext: "docx" })
    expect(validateUpload({ ...ok, fileName: "a.JPEG", mimeType: "image/jpeg" })).toMatchObject({
      ok: true,
      ext: "jpg",
    })
    expect(validateUpload({ ...ok, fileName: "a.pdf", mimeType: "application/pdf" })).toMatchObject(
      { ok: true },
    )
  })
  it("rejects wrong type or mismatched MIME", () => {
    expect(
      validateUpload({ ...ok, fileName: "a.exe", mimeType: "application/x-msdownload" }),
    ).toEqual({ ok: false, error: UPLOAD_TYPE_ERROR })
    expect(validateUpload({ ...ok, fileName: "a.pdf", mimeType: "text/html" })).toEqual({
      ok: false,
      error: UPLOAD_TYPE_ERROR,
    })
    expect(validateUpload({ ...ok, fileName: "a.heic", mimeType: "image/heic" }).ok).toBe(false)
  })
  it("rejects double extensions that end in a bad type", () => {
    expect(validateUpload({ ...ok, fileName: "a.pdf.exe", mimeType: "application/pdf" }).ok).toBe(
      false,
    )
  })
  it("rejects oversize and empty files", () => {
    expect(validateUpload({ ...ok, size: MAX_UPLOAD_BYTES + 1 })).toEqual({
      ok: false,
      error: UPLOAD_TYPE_ERROR,
    })
    expect(validateUpload({ ...ok, size: 0 }).ok).toBe(false)
    expect(validateUpload({ ...ok, size: MAX_UPLOAD_BYTES }).ok).toBe(true)
  })
  it("refuses when the storage cap would be passed", () => {
    expect(validateUpload({ ...ok, storedBytes: STORAGE_CAP_BYTES - 999 })).toEqual({
      ok: false,
      error: STORAGE_FULL_ERROR,
    })
    expect(validateUpload({ ...ok, storedBytes: STORAGE_CAP_BYTES - 1000 }).ok).toBe(true)
  })
})

describe("sanitizeFileName", () => {
  it("strips path-like names", () => {
    expect(sanitizeFileName("../x.pdf")).toBe("x.pdf")
    expect(sanitizeFileName("C:\\a.pdf")).toBe("a.pdf")
    expect(sanitizeFileName("/etc/passwd")).toBe("passwd")
  })
  it("removes control and odd characters, leading dots", () => {
    expect(sanitizeFileName("..hidden\u0000.pdf")).toBe("hidden.pdf")
    expect(sanitizeFileName('a<b>:"c|?*.pdf')).toBe("abc.pdf")
    expect(sanitizeFileName("   ")).toBe("file")
  })
  it("path-like names still validate by their real extension", () => {
    expect(
      validateUpload({ ...ok, fileName: "../../x.pdf", mimeType: "application/pdf" }),
    ).toMatchObject({ ok: true, safeName: "x.pdf" })
  })
})

describe("isSubmissionKey", () => {
  it("only accepts generated keys", () => {
    expect(isSubmissionKey("submissions/0b9a3c1e-1d2f-4a5b-8c6d-7e8f9a0b1c2d.pdf")).toBe(true)
    expect(isSubmissionKey("submissions/../secret.pdf")).toBe(false)
    expect(isSubmissionKey("other/0b9a3c1e-1d2f-4a5b-8c6d-7e8f9a0b1c2d.pdf")).toBe(false)
  })
})

describe("avatar upload rule", () => {
  it("accepts re-encoded WebP and the JPEG fallback up to 300 KB", () => {
    expect(validateAvatarUpload({ mimeType: "image/webp", size: 20_000 })).toEqual({
      ok: true,
      ext: "webp",
      mimeType: "image/webp",
    })
    expect(validateAvatarUpload({ mimeType: "IMAGE/JPEG", size: AVATAR_MAX_BYTES })).toMatchObject({
      ok: true,
      ext: "jpg",
    })
  })
  it("refuses other types, empty and oversized files", () => {
    expect(validateAvatarUpload({ mimeType: "image/png", size: 1000 }).ok).toBe(false)
    expect(validateAvatarUpload({ mimeType: "image/svg+xml", size: 1000 }).ok).toBe(false)
    expect(validateAvatarUpload({ mimeType: "image/webp", size: 0 }).ok).toBe(false)
    expect(validateAvatarUpload({ mimeType: "image/webp", size: AVATAR_MAX_BYTES + 1 }).ok).toBe(
      false,
    )
    expect(validateAvatarUpload({ mimeType: "image/webp", size: 1.5 }).ok).toBe(false)
  })
  it("key format is avatars/<uuid>.webp|jpg only", () => {
    const id = "3f2b6c1e-8d4a-4f5b-9c7e-1a2b3c4d5e6f"
    expect(isAvatarKey(`avatars/${id}.webp`)).toBe(true)
    expect(isAvatarKey(`avatars/${id}.jpg`)).toBe(true)
    expect(isAvatarKey(`avatars/${id}.png`)).toBe(false)
    expect(isAvatarKey(`avatars/../submissions/${id}.webp`)).toBe(false)
    expect(isAvatarKey(`submissions/${id}.webp`)).toBe(false)
    expect(isStoredKey(`submissions/${id}.pdf`)).toBe(true)
    expect(isStoredKey(`avatars/${id}.webp`)).toBe(true)
    expect(isStoredKey(`other/${id}.webp`)).toBe(false)
  })
})
