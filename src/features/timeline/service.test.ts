import { describe, expect, it } from "vitest"
import { manilaToday } from "@/lib/format"
import { createMilestoneInput, END_BEFORE_START, phaseFields } from "./schema"
import {
  applyPhaseDrag,
  barGeometry,
  phaseMovedText,
  phaseStatus,
  phaseTooltip,
  pxToDays,
  sortPhases,
  timelineRange,
  weekTicks,
} from "./service"

const now = new Date("2026-11-21T04:00:00Z")

describe("phase status at Manila midnight", () => {
  it("Upcoming / Active / Done", () => {
    expect(phaseStatus("2026-11-22", "2026-11-30", "2026-11-21")).toBe("upcoming")
    expect(phaseStatus("2026-11-21", "2026-11-21", "2026-11-21")).toBe("active")
    expect(phaseStatus("2026-11-01", "2026-11-20", "2026-11-21")).toBe("done")
  })
  it("flips at Manila midnight, not UTC midnight", () => {
    // 23:59 Manila on Nov 21 = 15:59 UTC; 00:00 Manila Nov 22 = 16:00 UTC Nov 21
    const before = manilaToday(new Date("2026-11-21T15:59:00Z"))
    const after = manilaToday(new Date("2026-11-21T16:00:00Z"))
    expect(phaseStatus("2026-11-01", "2026-11-21", before)).toBe("active")
    expect(phaseStatus("2026-11-01", "2026-11-21", after)).toBe("done")
    expect(phaseStatus("2026-11-22", "2026-11-30", after)).toBe("active")
  })
})

describe("validation", () => {
  it("end ≥ start", () => {
    const r = phaseFields.safeParse({
      name: "Writing",
      startDate: "2026-12-02",
      endDate: "2026-12-01",
    })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0].message).toBe(END_BEFORE_START)
    expect(
      phaseFields.safeParse({ name: "Writing", startDate: "2026-12-01", endDate: "2026-12-01" })
        .success,
    ).toBe(true)
  })
  it("messages for missing name and date", () => {
    expect(
      phaseFields.safeParse({ name: " ", startDate: "2026-12-01", endDate: "2026-12-01" }).error
        ?.issues[0].message,
    ).toBe("Give the phase a name.")
    const m = createMilestoneInput.safeParse({
      projectId: "00000000-0000-4000-8000-000000000000",
      name: "",
      date: "",
    })
    expect(m.error?.issues.map((i) => i.message)).toEqual([
      "Give the milestone a name.",
      "Pick a date.",
    ])
  })
})

describe("range and bar math", () => {
  it("covers at least the current month, Monday-snapped, −7/+14 days", () => {
    const r = timelineRange([], "2026-11-21")
    expect(r.start).toBe("2026-10-19") // Nov 1 − 7 = Oct 25 (Sun) → Mon Oct 19
    expect(r.end).toBe("2026-12-14")
    const wide = timelineRange(["2026-10-01", "2027-02-06"], "2026-11-21")
    expect(wide.start).toBe("2026-09-21")
    expect(wide.end).toBe("2027-02-20")
  })
  it("offset and span, clamped to the range", () => {
    expect(barGeometry("2026-11-01", "2026-11-30", "2026-10-19", "2026-12-14")).toEqual({
      offset: 13,
      span: 30,
      clippedStart: false,
      clippedEnd: false,
    })
    expect(barGeometry("2026-10-01", "2026-10-20", "2026-10-19", "2026-12-14")).toEqual({
      offset: 0,
      span: 2,
      clippedStart: true,
      clippedEnd: false,
    })
    expect(barGeometry("2027-01-01", "2027-01-05", "2026-10-19", "2026-12-14")).toBeNull()
  })
  it("week ticks are Mondays", () => {
    expect(weekTicks("2026-10-19", "2026-11-02").map((t) => t.day)).toEqual([
      "2026-10-19",
      "2026-10-26",
      "2026-11-02",
    ])
  })
})

describe("drag", () => {
  const p = { startDate: "2026-11-01", endDate: "2026-11-30" }
  it("move keeps length", () => {
    expect(applyPhaseDrag(p, "move", 2)).toEqual({ startDate: "2026-11-03", endDate: "2026-12-02" })
  })
  it("resize never makes end < start", () => {
    expect(applyPhaseDrag(p, "end", -40)).toEqual({
      startDate: "2026-11-01",
      endDate: "2026-11-01",
    })
    expect(applyPhaseDrag(p, "start", 40)).toEqual({
      startDate: "2026-11-30",
      endDate: "2026-11-30",
    })
    expect(applyPhaseDrag(p, "start", -3).startDate).toBe("2026-10-29")
  })
  it("snaps px to days", () => {
    expect(pxToDays(47, 24)).toBe(2)
    expect(pxToDays(-11, 24)).toBe(0)
  })
})

describe("text and order", () => {
  it("moved toast and tooltip", () => {
    expect(phaseMovedText("Data gathering", "2026-11-03", "2026-12-02", now)).toBe(
      "Moved Data gathering to Nov 3 – Dec 2",
    )
    expect(
      phaseTooltip(
        { id: "p", name: "Data gathering", startDate: "2026-11-01", endDate: "2026-11-30" },
        "2026-11-21",
        now,
      ),
    ).toBe("Data gathering · Nov 1 – Nov 30 · Active")
  })
  it("phases by start date, then name", () => {
    const ps = sortPhases([
      { id: "b", name: "B", startDate: "2026-11-01", endDate: "2026-11-02" },
      { id: "a", name: "A", startDate: "2026-11-01", endDate: "2026-11-02" },
      { id: "z", name: "Z", startDate: "2026-10-01", endDate: "2026-10-02" },
    ])
    expect(ps.map((x) => x.id)).toEqual(["z", "a", "b"])
  })
})
