import { describe, expect, it } from "vitest"
import {
  appendDecisions,
  extractMessages,
  type ExtractPerson,
  matchOwner,
  MAX_ITEMS,
  MAX_TITLE,
  parseExtract,
  resolveDue,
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

describe("reply validation", () => {
  it("malformed JSON → null", () => {
    expect(parseExtract("not json", people, today)).toBeNull()
    expect(parseExtract({ actionItems: "x" }, people, today)).toBeNull()
  })

  it("accepts a fenced JSON string", () => {
    const r = parseExtract(
      '```json\n{"decisions":["Use Google Forms"],"actionItems":[{"title":"Draft survey","owner":"Ana","due":"Friday"}]}\n```',
      people,
      today,
    )
    expect(r).toEqual({
      decisions: ["Use Google Forms"],
      items: [{ title: "Draft survey", assigneeId: "ana", hint: null, dueDate: "2026-11-27" }],
    })
  })

  it("> 20 items cut to 20; long titles shortened; empty and duplicate dropped", () => {
    const many = Array.from({ length: 25 }, (_, i) => ({ title: `Task ${i}`, owner: "", due: "" }))
    const r = parseExtract(
      {
        decisions: ["A", "a", ""],
        actionItems: [
          { title: "", owner: "Ana", due: "" },
          { title: "x".repeat(300), owner: "", due: "" },
          { title: "Task 0", owner: "", due: "" },
          ...many,
        ],
      },
      people,
      today,
    )!
    expect(r.decisions).toEqual(["A"])
    expect(r.items).toHaveLength(MAX_ITEMS)
    expect(r.items[0].title.length).toBe(MAX_TITLE)
    expect(r.items.filter((i) => i.title === "Task 0")).toHaveLength(1)
  })

  it("unknown owner becomes Unassigned with a hint; bad due becomes empty", () => {
    const r = parseExtract(
      { decisions: [], actionItems: [{ title: "Book the room", owner: "Jun", due: "last week" }] },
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

describe("prompt and minutes", () => {
  it("prompt has today's date and members' names; notes capped at 10,000 chars", () => {
    const m = extractMessages("x".repeat(12_000), people, today)
    expect(m[0].content).toContain("Today is 2026-11-24")
    expect(m[0].content).toContain("Benz (Benedicto Villanueva)")
    expect(m[1].content.length).toBeLessThan(10_030)
  })

  it("appends decisions under 'Decisions:'", () => {
    expect(appendDecisions("Talked.", ["Use Forms", " "])).toBe(
      "Talked.\n\nDecisions:\n- Use Forms",
    )
    expect(appendDecisions("", ["A"])).toBe("Decisions:\n- A")
    expect(appendDecisions("Same", [])).toBe("Same")
  })
})
