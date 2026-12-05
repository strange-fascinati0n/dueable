import { describe, expect, it } from "vitest"
import { DECISION_REQUIRED, DECISION_TOO_LONG, decisionText, MAX_DECISION } from "./schema"

describe("decision text", () => {
  it("trims and makes one line", () => {
    expect(decisionText.parse("  Use Google Forms  ")).toBe("Use Google Forms")
    expect(decisionText.parse("Use\nGoogle   Forms\r\n")).toBe("Use Google Forms")
  })

  it("1–300 characters", () => {
    expect(decisionText.parse("x".repeat(MAX_DECISION))).toHaveLength(300)
    const long = decisionText.safeParse("x".repeat(MAX_DECISION + 1))
    expect(long.success).toBe(false)
    expect(long.error?.issues[0].message).toBe(DECISION_TOO_LONG)
    const empty = decisionText.safeParse(" \n ")
    expect(empty.error?.issues[0].message).toBe(DECISION_REQUIRED)
  })
})
