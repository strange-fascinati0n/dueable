import { describe, expect, it } from "vitest"
import {
  extractMessages,
  type ExtractPerson,
  matchOwner,
  MAX_ITEMS,
  MAX_MINUTES_WORDS,
  MAX_TITLE,
  parseExtract,
  resolveDue,
  savedMinutesText,
} from "./extract"

const today = "2026-11-24" // Tuesday
const people: ExtractPerson[] = [
  { userId: "ana", name: "Ana", fullName: "Ana Reyes" },
  { userId: "benz", name: "Benz", fullName: "Benedicto Villanueva" },
  { userId: "jose", name: "José", fullName: "José Rizal Santos" },
  { userId: "ana2", name: "Ana M.", fullName: "Ana Marquez" },
]

describe("owner matching", () => {
  it("nickname or full name, case- and accent-insensitive", () => {
    expect(matchOwner("benz", people).assigneeId).toBe("benz")
    expect(matchOwner("Benedicto Villanueva", people).assigneeId).toBe("benz")
    expect(matchOwner("jose", people).assigneeId).toBe("jose")
    expect(matchOwner("Kuya Benz", people).assigneeId).toBe("benz")
    expect(matchOwner("Villanueva", people).assigneeId).toBe("benz")
  })

  it("exact nickname wins over a partial match", () => {
    expect(matchOwner("Ana", people).assigneeId).toBe("ana")
  })

  it("ambiguous → unassigned with a hint", () => {
    expect(matchOwner("Reyes Marquez", people)).toEqual({
      assigneeId: null,
      hint: "No match for 'Reyes Marquez'",
    })
    const twins = [...people, { userId: "x", name: "Benz", fullName: "Benz Cruz" }]
    expect(matchOwner("Benz", twins)).toEqual({
      assigneeId: null,
      hint: "More than one person matches 'Benz'",
    })
  })

  it("absent → unassigned with 'No match' hint; empty owner → no hint", () => {
    expect(matchOwner("Jun", people)).toEqual({ assigneeId: null, hint: "No match for 'Jun'" })
    expect(matchOwner("", people)).toEqual({ assigneeId: null, hint: null })
  })
})

describe("due resolution", () => {
  it("weekdays: next occurrence, English and Filipino", () => {
    expect(resolveDue("Friday", today)).toBe("2026-11-27")
    expect(resolveDue("by Biyernes", today)).toBe("2026-11-27")
    expect(resolveDue("Tuesday", today)).toBe("2026-12-01")
    expect(resolveDue("next Friday", today)).toBe("2026-11-27")
  })

  it("today, bukas, next week, in N days, ISO and month names", () => {
    expect(resolveDue("today", today)).toBe(today)
    expect(resolveDue("bukas", today)).toBe("2026-11-25")
    expect(resolveDue("next week", today)).toBe("2026-12-01")
    expect(resolveDue("in 3 days", today)).toBe("2026-11-27")
    expect(resolveDue("2026-12-05", today)).toBe("2026-12-05")
    expect(resolveDue("Dec 5", today)).toBe("2026-12-05")
    expect(resolveDue("5 December", today)).toBe("2026-12-05")
    expect(resolveDue("Jan 10", today)).toBe("2027-01-10")
  })

  it("past dates, > 120 days, invalid or vague → empty", () => {
    expect(resolveDue("2026-11-20", today)).toBeNull()
    expect(resolveDue("2027-06-01", today)).toBeNull()
    expect(resolveDue("2026-02-30", today)).toBeNull()
    expect(resolveDue("soon", today)).toBeNull()
    expect(resolveDue("", today)).toBeNull()
    expect(resolveDue("in 121 days", today)).toBeNull()
    expect(resolveDue("in 120 days", today)).toBe("2027-03-24")
  })
})

const NL = String.fromCharCode(10)
const notes = `Napag-usapan ang survey. Ana gagawa ng Google Form by Friday.
Decided: 30 respondents per section. Chapter 2 draft due Dec 12.`
const ok = (over: Record<string, unknown> = {}) => ({
  summary: "The team planned the survey.",
  discussion: "- Survey plan\n- Chapter 2 draft",
  decisions: [],
  actionItems: [],
  ...over,
})

describe("reply validation", () => {
  it("malformed JSON → null (manual fallback)", () => {
    expect(parseExtract("not json", notes, people, today)).toBeNull()
    expect(parseExtract({ actionItems: "x" }, notes, people, today)).toBeNull()
    // Summary and discussion are required now.
    expect(parseExtract({ decisions: [], actionItems: [] }, notes, people, today)).toBeNull()
    expect(parseExtract(ok({ summary: "   " }), notes, people, today)).toBeNull()
  })

  it("accepts a fenced JSON string and builds Summary / Discussion minutes", () => {
    const r = parseExtract(
      '```json\n{"summary":"Planned the survey.","discussion":"- Use Google Forms","decisions":["Use Google Forms"],"actionItems":[{"title":"Draft survey","owner":"Ana","due":"Friday"}]}\n```',
      notes,
      people,
      today,
    )
    expect(r).toEqual({
      minutes: "Summary\nPlanned the survey.\n\nDiscussion\n- Use Google Forms",
      decisions: ["Use Google Forms"],
      items: [{ title: "Draft survey", assigneeId: "ana", hint: null, dueDate: "2026-11-27" }],
    })
  })

  it("markdown and headings are stripped from the prose", () => {
    const r = parseExtract(ok({ summary: "## **Planned** the survey." }), notes, people, today)!
    expect(r.minutes.startsWith("Summary" + NL + "Planned the survey.")).toBe(true)
  })

  it("over 600 words → null", () => {
    const long = Array.from({ length: MAX_MINUTES_WORDS + 1 }, () => "word").join(" ")
    expect(parseExtract(ok({ discussion: long }), notes, people, today)).toBeNull()
  })

  it("a number not in the notes rejects the draft; numbers from the notes pass", () => {
    expect(
      parseExtract(ok({ decisions: ["30 respondents per section"] }), notes, people, today),
    ).not.toBeNull()
    expect(
      parseExtract(ok({ decisions: ["Chapter 2 is due Dec 12"] }), notes, people, today),
    ).not.toBeNull()
    expect(
      parseExtract(ok({ decisions: ["40 respondents per section"] }), notes, people, today),
    ).toBeNull()
    expect(parseExtract(ok({ summary: "Five people came." }), notes, people, today)).toBeNull()
  })

  it("> 20 items cut to 20; long titles shortened; empty and duplicate dropped", () => {
    // Letters, not digits: numbers that aren't in the notes would reject the draft.
    const many = Array.from({ length: 25 }, (_, i) => ({
      title: `Task ${String.fromCharCode(65 + i)}`,
      owner: "",
      due: "",
    }))
    const r = parseExtract(
      ok({
        decisions: ["A", "a", ""],
        actionItems: [
          { title: "", owner: "Ana", due: "" },
          { title: "x".repeat(300), owner: "", due: "" },
          { title: "Task", owner: "", due: "" },
          { title: "task", owner: "", due: "" },
          ...many,
        ],
      }),
      notes,
      people,
      today,
    )!
    expect(r.decisions).toEqual(["A"])
    expect(r.items).toHaveLength(MAX_ITEMS)
    expect(r.items[0].title.length).toBe(MAX_TITLE)
    expect(r.items.filter((i) => i.title.toLowerCase() === "task")).toHaveLength(1)
  })

  it("unknown owner becomes Unassigned with a hint; bad due becomes empty", () => {
    const r = parseExtract(
      ok({ actionItems: [{ title: "Book the room", owner: "Jun", due: "last week" }] }),
      notes,
      people,
      today,
    )!
    expect(r.items[0]).toEqual({
      title: "Book the room",
      assigneeId: null,
      hint: "No match for 'Jun'",
      dueDate: null,
    })
  })
})

describe("prompt", () => {
  it("has the meeting date, today and members' names; notes capped at 10,000 chars", () => {
    const m = extractMessages("x".repeat(12_000), people, today, "2026-11-23")
    expect(m[0].content).toContain("The meeting was on 2026-11-23. Today is 2026-11-24")
    expect(m[0].content).toContain("Benz (Benedicto Villanueva)")
    expect(m[1].content.length).toBeLessThan(10_030)
  })
})

describe("Save all toast", () => {
  it("names what was saved", () => {
    expect(savedMinutesText(2, 3)).toBe("Saved minutes, 2 decisions and 3 tasks.")
    expect(savedMinutesText(1, 0)).toBe("Saved minutes and 1 decision.")
    expect(savedMinutesText(0, 1)).toBe("Saved minutes and 1 task.")
    expect(savedMinutesText(0, 0)).toBe("Saved minutes.")
  })
})
