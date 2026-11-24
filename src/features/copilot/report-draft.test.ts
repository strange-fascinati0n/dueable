import { describe, expect, it } from "vitest"
import type { ReportData } from "@/features/reports/service"
import {
  buildReportFacts,
  checkDraft,
  codeSummary,
  factsText,
  HEADINGS,
  numbersCheck,
} from "./report-draft"

const now = new Date("2026-11-24T02:00:00Z")

function data(template: "adviser" | "funder"): ReportData {
  return {
    projectName: "Thesis Group 3",
    title: "November",
    range: { from: "2026-11-01", to: "2026-11-30" },
    template,
    preparedBy: "Carlo",
    asOf: now,
    summary: {
      doneInRange: 8,
      dueInRange: 10,
      dueOnTime: 7,
      completion: 40,
      doneNow: 12,
      totalNow: 30,
      overdueAtEnd: 4,
      phases: [
        {
          name: "Data gathering",
          startDate: "2026-11-01",
          endDate: "2026-11-30",
          status: "active",
        },
      ],
      milestones: [],
      nextMilestones: [],
      meetingsHeld: 3,
    },
    noActivity: false,
    deliverables: [
      {
        id: "d1",
        title: "Chapter 2",
        dueAt: now,
        counts: { onTime: 2, late: 1, missing: 1, approved: 2, needsRevision: 1, notDueYet: 0 },
        rows:
          template === "adviser"
            ? [
                {
                  userId: "ana",
                  name: "Ana (Ana Reyes)",
                  former: false,
                  status: "approved",
                  statusText: "Approved",
                  late: false,
                  submittedAt: now,
                  reviewText: "Approved Nov 20",
                },
              ]
            : [],
      },
    ],
    members:
      template === "adviser"
        ? [
            {
              userId: "ana",
              name: "Ana (Ana Reyes)",
              former: false,
              done: 3,
              onTime: "3 of 3",
              open: 2,
              overdue: 0,
              subs: "1 on time",
              peer: "4.6",
              meetings: "3/3",
            },
          ]
        : [],
    notes: { highlights: "secret leader note", problems: null, nextSteps: null },
  }
}

const extras = {
  doneTitles: ["Survey questions", "Pilot test"],
  next: [{ title: "Chapter 3 draft", dueDate: "2026-12-05" }],
}

describe("report facts per role/template", () => {
  it("adviser: per-person attendance only (no peer scores, review text, notes or full names)", () => {
    const text = factsText(buildReportFacts(data("adviser"), extras, now))
    expect(text).toContain("Attendance: Ana 3/3")
    expect(text).not.toContain("4.6")
    expect(text).not.toContain("Approved Nov 20")
    expect(text).not.toContain("secret leader note")
    expect(text).not.toContain("Ana Reyes")
    expect(text).toContain("returned for revision 1")
    expect(text).toContain("Next deadline: Chapter 3 draft (Dec 5)")
  })

  it("funder: no people's names at all", () => {
    const text = factsText(buildReportFacts(data("funder"), extras, now))
    expect(text).not.toMatch(/Ana/)
    expect(text).not.toContain("Attendance:")
    expect(text).toContain("Meetings held: 3")
  })
})

describe("number check", () => {
  const facts = factsText(buildReportFacts(data("adviser"), extras, now))
  const ok = {
    overview: "In November the group completed 8 tasks and is 40% complete.",
    accomplishments:
      "Survey questions and Pilot test were finished; 7 of 10 due tasks were on time.",
    inProgress: "Work continues in Data gathering.",
    risks: "Four tasks are overdue. Next: Chapter 3 draft on Dec 5.",
    meetings: "Three meetings were held.",
  }

  it("accepts prose whose numbers all come from the facts", () => {
    const draft = checkDraft(ok, facts)
    expect(draft).not.toBeNull()
    expect(HEADINGS.every((h) => draft!.includes(`${h}\n`))).toBe(true)
  })

  it("rejects an invented number (digits or words)", () => {
    expect(checkDraft({ ...ok, overview: "The group finished 9 tasks." }, facts)).toBeNull()
    expect(checkDraft({ ...ok, meetings: "Eleven meetings were held." }, facts)).toBeNull()
    expect(numbersCheck("75% done", facts)).toBe(false)
  })

  it("rejects malformed replies, empty sections and over-long drafts", () => {
    expect(checkDraft("nope", facts)).toBeNull()
    expect(checkDraft({ ...ok, risks: "" }, facts)).toBeNull()
    expect(checkDraft({ ...ok, overview: "word ".repeat(500) }, facts)).toBeNull()
  })
})

describe("code-only summary", () => {
  it("uses the fixed headings and only the facts' numbers", () => {
    const f = buildReportFacts(data("adviser"), extras, now)
    const text = codeSummary(f)
    expect(HEADINGS.every((h) => text.includes(h))).toBe(true)
    expect(numbersCheck(text, factsText(f))).toBe(true)
  })

  it("empty range reads sensibly", () => {
    const d = data("funder")
    d.summary = { ...d.summary, doneInRange: 0, dueInRange: 0, dueOnTime: 0, meetingsHeld: 0 }
    d.deliverables = []
    const text = codeSummary(buildReportFacts(d, { doneTitles: [], next: [] }, now))
    expect(text).toContain("No tasks were completed in the period.")
    expect(text).toContain("0 meetings held")
  })
})
