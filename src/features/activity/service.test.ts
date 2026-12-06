import { describe, expect, it } from "vitest"
import { DELETED_NAME } from "@/features/account/service"
import { activityLogSentence, LOG_ONLY_TYPES, type LogEntry } from "./service"

const e = (over: Partial<LogEntry>): LogEntry => ({
  type: "role_changed",
  actorName: "Carlo",
  subjectName: "Ana",
  payload: {},
  ...over,
})

describe("activityLogSentence", () => {
  it.each<[Partial<LogEntry>, string]>([
    [{ payload: { from: "member", role: "leader" } }, "Carlo changed Ana from Member to Leader"],
    [{ payload: { role: "leader" } }, "Carlo changed Ana's role to Leader"],
    [{ payload: {} }, "Carlo changed Ana's role"],
    [{ type: "member_removed", subjectName: "Ben" }, "Carlo removed Ben"],
    [{ type: "member_left", actorName: "Ben" }, "Ben left the project"],
    [
      { type: "member_joined", actorName: "Ana", payload: { role: "member" } },
      "Ana joined as Member",
    ],
    [{ type: "member_joined", actorName: "Ana" }, "Ana joined the project"],
    [{ type: "project_archived" }, "Carlo archived the project"],
    [{ type: "project_restored" }, "Carlo restored the project"],
    [{ type: "invite_reset" }, "Carlo made a new invite link (the old one stopped working)"],
    [{ type: "invite_turned_on" }, "Carlo turned the invite link on"],
    [{ type: "invite_turned_off" }, "Carlo turned the invite link off"],
    [
      { type: "project_exported", payload: { choice: "data_and_files" } },
      "Carlo exported the project (data and files)",
    ],
    [
      { type: "project_exported", payload: { choice: "data" } },
      "Carlo exported the project (data only)",
    ],
    [{ type: "member_left", actorName: DELETED_NAME }, "Deleted user left the project"],
    [{ type: "member_removed", subjectName: null }, "Carlo removed someone"],
    [{ payload: { from: "boss", role: "leader" } }, "Carlo changed Ana's role to Leader"],
  ])("%#", (over, text) => expect(activityLogSentence(e(over))).toBe(text))

  it("log-only types stay off Home", () => {
    expect(LOG_ONLY_TYPES.has("project_archived")).toBe(true)
    expect(LOG_ONLY_TYPES.has("project_exported")).toBe(true)
    expect(LOG_ONLY_TYPES.has("role_changed")).toBe(false)
  })
})
