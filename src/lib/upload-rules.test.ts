import { describe, expect, it } from "vitest"
import {
  isSubmissionKey,
  MAX_UPLOAD_BYTES,
  sanitizeFileName,
  STORAGE_CAP_BYTES,
  STORAGE_FULL_ERROR,
  UPLOAD_TYPE_ERROR,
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
