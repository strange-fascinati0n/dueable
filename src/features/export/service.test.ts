import { describe, expect, it } from "vitest"
import {
  cleanFileName,
  csvCell,
  EXPORT_DAILY_LIMIT,
  exportFilePath,
  exportZipName,
  limitReached,
  MAX_FILE_BYTES,
  MAX_TOTAL_BYTES,
  MY_DATA_AREAS,
  MY_DATA_COLUMNS,
  myFilePath,
  myDataZipName,
  pickFiles,
  PROJECT_AREAS,
  PROJECT_COLUMNS,
  stamp,
  skippedToast,
  toCsv,
  uniqueNames,
} from "./service"

const MB = 1024 * 1024

describe("CSV", () => {
  it.each([
    ["=SUM(A1)", "'=SUM(A1)"],
    ["+639171234567", "'+639171234567"],
    ["-1", "'-1"],
    ["@cmd", "'@cmd"],
    ["\tx", "'\tx"],
    ["plain", "plain"],
  ])("escapes formula prefix %j", (input, out) => {
    expect(csvCell(input)).toBe(out)
  })

  it("numbers are not escaped (negative numbers stay numbers)", () => {
    expect(csvCell(-3)).toBe("-3")
    expect(csvCell(0)).toBe("0")
  })

  it("quotes commas, quotes and line breaks", () => {
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"')
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"')
    expect(csvCell("a\r\nb")).toBe('"a\r\nb"')
    expect(csvCell("=a,b")).toBe(`"'=a,b"`)
  })

  it("empty values and header-only tables", () => {
    expect(csvCell(null)).toBe("")
    expect(csvCell(undefined)).toBe("")
    expect(toCsv(["a", "b"], [])).toBe("a,b\r\n")
    expect(toCsv(["a", "b"], [{ a: 1, b: "x,y" }, { a: 2 }])).toBe('a,b\r\n1,"x,y"\r\n2,\r\n')
  })
})

describe("file names", () => {
  it("removes slashes and control characters", () => {
    expect(cleanFileName("a/b\\c:d*e?.pdf")).toBe("a b c d e .pdf")
    expect(cleanFileName("x\u0000\u001fy.docx")).toBe("x y.docx")
    expect(cleanFileName("../../etc")).toBe("etc")
    expect(cleanFileName("   ")).toBe("file")
  })

  it("caps at 120 characters and keeps the extension", () => {
    const n = cleanFileName(`${"a".repeat(200)}.pdf`)
    expect(n.length).toBe(120)
    expect(n.endsWith(".pdf")).toBe(true)
  })

  it("numbers duplicates (case-insensitive)", () => {
    expect(uniqueNames(["f/a.pdf", "f/A.pdf", "f/a.pdf", "g/a.pdf"])).toEqual([
      "f/a.pdf",
      "f/A (2).pdf",
      "f/a (3).pdf",
      "g/a.pdf",
    ])
    expect(uniqueNames(["x", "x"])).toEqual(["x", "x (2)"])
  })

  it("export paths and zip names", () => {
    expect(
      exportFilePath({ deliverable: "Ch. 1/Intro", person: "Ana", version: 2, fileName: "d.pdf" }),
    ).toBe("files/Ch. 1 Intro/Ana v2 d.pdf")
    expect(exportZipName("Thesis Group 3", "2026-12-06")).toBe("thesis-group-3-2026-12-06.zip")
    expect(exportZipName("Ñoño — Café!", "2026-12-06")).toBe("nono-cafe-2026-12-06.zip")
    expect(exportZipName("***", "2026-12-06")).toBe("project-2026-12-06.zip")
    expect(myDataZipName("2026-12-06")).toBe("dueable-my-data-2026-12-06.zip")
  })
})

describe("size cut-offs", () => {
  it("a file over 25 MB is skipped; exactly 25 MB is kept", () => {
    const { included, skipped } = pickFiles([
      { id: "a", path: "a", size: MAX_FILE_BYTES },
      { id: "b", path: "b", size: MAX_FILE_BYTES + 1 },
    ])
    expect(included.map((f) => f.id)).toEqual(["a"])
    expect(skipped.map((f) => [f.id, f.reason])).toEqual([["b", "Over 25 MB"]])
  })

  it("stops at 300 MB total, later small files still fit", () => {
    const files = Array.from({ length: 13 }, (_, i) => ({
      id: `f${i}`,
      path: `f${i}`,
      size: 24 * MB,
    }))
    files.push({ id: "small", path: "small", size: 1 * MB })
    const { included, skipped } = pickFiles(files)
    const total = included.reduce((s, f) => s + f.size, 0)
    expect(total).toBeLessThanOrEqual(MAX_TOTAL_BYTES)
    expect(included.length).toBe(13) // 12 × 24 MB + 1 MB
    expect(skipped.map((f) => f.id)).toEqual(["f12"])
    expect(skipped[0].reason).toBe("Export would be over 300 MB")
  })

  it("toast only when files were skipped", () => {
    expect(skippedToast(0)).toBeNull()
    expect(skippedToast(1)).toBe("1 file was too big; see files-not-included.csv.")
    expect(skippedToast(3)).toBe("3 files were too big; see files-not-included.csv.")
  })
})

describe("daily limit", () => {
  it("5 downloads a day: the 5th is allowed, the 6th refused", () => {
    expect(EXPORT_DAILY_LIMIT).toBe(5)
    expect(limitReached(4)).toBe(false)
    expect(limitReached(5)).toBe(true)
  })
})

describe("export contents", () => {
  it("project export never has ratings, Ask Dueable history or absence reasons", () => {
    for (const a of PROJECT_AREAS)
      expect(a).not.toMatch(/rating|peer|ask-dueable|assistant|absence|reason/)
    expect(PROJECT_AREAS).toContain("group-chat")
    expect(PROJECT_AREAS).toContain("members")
  })

  it("my data has ratings you gave only, no other people's areas", () => {
    expect(MY_DATA_AREAS).toContain("peer-ratings-i-gave")
    expect(MY_DATA_AREAS).not.toContain("members")
    for (const a of MY_DATA_AREAS) expect(a).not.toMatch(/ratings-(about|received)|email/)
  })
})

describe("export columns", () => {
  it("every area has columns; only the project members sheet has emails", () => {
    for (const a of PROJECT_AREAS) expect(PROJECT_COLUMNS[a].length).toBeGreaterThan(0)
    for (const a of MY_DATA_AREAS) expect(MY_DATA_COLUMNS[a].length).toBeGreaterThan(0)
    const withEmail = PROJECT_AREAS.filter((a) => PROJECT_COLUMNS[a].includes("email"))
    expect(withEmail).toEqual(["members"])
    for (const a of MY_DATA_AREAS) expect(MY_DATA_COLUMNS[a]).not.toContain("email")
  })

  it("attendance has status only, never a reason", () => {
    expect(PROJECT_COLUMNS.attendance).not.toContain("reason")
    expect(MY_DATA_COLUMNS["meetings-attended"]).not.toContain("reason")
  })

  it("my files go under project and deliverable folders", () => {
    expect(
      myFilePath({ project: "Thesis/3", deliverable: "Ch 1", version: 2, fileName: "a.pdf" }),
    ).toBe("files/Thesis 3/Ch 1/v2 a.pdf")
  })

  it("times are Manila", () => {
    expect(stamp(new Date("2026-12-06T16:30:00Z"))).toBe("2026-12-07 00:30")
    expect(stamp(null)).toBe("")
  })
})
