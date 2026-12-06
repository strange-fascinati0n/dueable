import { describe, expect, it } from "vitest"
import { parseEnv } from "@/env.schema"
import { ACTIONS, WRITE_ACTIONS } from "@/server/permissions"
import { isReadOnly, READ_ONLY_ERROR, readOnlyRefusal } from "./service"

const base = {
  DATABASE_URL: "postgresql://u:p@ep-x-pooler.ap-southeast-1.aws.neon.tech/db",
  BETTER_AUTH_SECRET: "x".repeat(40),
  GOOGLE_CLIENT_ID: "id.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "secret",
  ADMIN_EMAILS: "owner@example.com",
  S3_ENDPOINT: "https://acc.r2.cloudflarestorage.com",
  S3_BUCKET: "dueable-files-dev",
  S3_ACCESS_KEY_ID: "k",
  S3_SECRET_ACCESS_KEY: "s",
}

describe("isReadOnly", () => {
  it.each([
    ["1", true],
    ["true", true],
    ["0", false],
    ["false", false],
    [undefined, false],
    ["", false],
  ])("READ_ONLY=%s → %s", (value, expected) => {
    expect(isReadOnly(parseEnv({ ...base, READ_ONLY: value }))).toBe(expected)
  })
  it("rejects other values instead of guessing", () => {
    expect(() => parseEnv({ ...base, READ_ONLY: "yes" })).toThrow(/READ_ONLY/)
  })
})

describe("readOnlyRefusal", () => {
  it.each([...WRITE_ACTIONS])("blocks %s when on", (action) => {
    expect(readOnlyRefusal(true, action)).toBe(READ_ONLY_ERROR)
  })
  it("blocks Ask Dueable when on (it saves history and spends AI budget)", () => {
    expect(readOnlyRefusal(true, "assistant.ask")).toBe(READ_ONLY_ERROR)
  })
  it("never blocks reads", () => {
    const reads = ACTIONS.filter((a) => !WRITE_ACTIONS.has(a) && a !== "assistant.ask")
    expect(reads).toContain("task.view")
    expect(reads).toContain("project.export")
    for (const a of reads) expect(readOnlyRefusal(true, a)).toBeNull()
  })
  it("blocks nothing when off", () => {
    for (const a of ACTIONS) expect(readOnlyRefusal(false, a)).toBeNull()
  })
  it("covers uploads, chat and the AI co-pilot", () => {
    for (const a of [
      "submission.submitOwn",
      "chat.send",
      "copilot.extract",
      "task.create",
    ] as const) {
      expect(readOnlyRefusal(true, a)).toBe(READ_ONLY_ERROR)
    }
  })
})
