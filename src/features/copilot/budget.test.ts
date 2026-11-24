import { describe, expect, it } from "vitest"
import { APP_DAILY_NEURONS } from "@/features/assistant/service"
import { capFor, copilotBlocked, refreshesLeft } from "./budget"

const base = { isDemo: false, enabled: true, used: 0, appNeurons: 0 }

describe("co-pilot caps", () => {
  it("per project per Manila day: risk 4 (1 + 3 refreshes), extract 10, draft 5", () => {
    expect([capFor("risk", false), capFor("extract", false), capFor("draft", false)]).toEqual([
      4, 10, 5,
    ])
  })

  it("demo: risk 2 (1 + 1), extract 3, draft 2", () => {
    expect([capFor("risk", true), capFor("extract", true), capFor("draft", true)]).toEqual([
      2, 3, 2,
    ])
  })

  it("blocks at the feature cap, at the shared app budget, and when AI is off", () => {
    expect(copilotBlocked({ ...base, feature: "extract", used: 9 })).toBeNull()
    expect(copilotBlocked({ ...base, feature: "extract", used: 10 })).toBe("project")
    expect(copilotBlocked({ ...base, feature: "extract", isDemo: true, used: 3 })).toBe("project")
    expect(copilotBlocked({ ...base, feature: "draft", appNeurons: APP_DAILY_NEURONS })).toBe("app")
    expect(copilotBlocked({ ...base, feature: "risk", enabled: false })).toBe("off")
  })

  it("refreshes left exclude the automatic first call", () => {
    expect(refreshesLeft(false, 0)).toBe(3)
    expect(refreshesLeft(false, 1)).toBe(3)
    expect(refreshesLeft(false, 4)).toBe(0)
    expect(refreshesLeft(true, 1)).toBe(1)
    expect(refreshesLeft(true, 2)).toBe(0)
  })
})
