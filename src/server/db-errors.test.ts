import { describe, expect, it } from "vitest"
import { dbErrorCode, isDbUnavailable } from "./db-errors"

const withCode = (code: string, message = "x") => Object.assign(new Error(message), { code })

describe("isDbUnavailable", () => {
  it.each([
    withCode("ECONNREFUSED"),
    withCode("ETIMEDOUT"),
    withCode("ENOTFOUND"),
    withCode("08006"),
    withCode("57P01"),
    withCode("53300"),
    new Error("timeout exceeded when trying to connect"),
    new Error("Connection terminated unexpectedly"),
    new Error("Your project has exceeded the compute time quota."),
    new Error("The endpoint has been disabled. Enable it using Neon API and retry."),
  ])("is a connection problem: %s", (err) => {
    expect(isDbUnavailable(err)).toBe(true)
  })

  it("looks through Drizzle's wrapper (.cause)", () => {
    const wrapped = new Error("Failed query: select 1", { cause: withCode("ECONNREFUSED") })
    expect(isDbUnavailable(wrapped)).toBe(true)
    expect(dbErrorCode(wrapped)).toBe("ECONNREFUSED")
  })

  it.each([
    withCode("23505", "duplicate key value violates unique constraint"),
    withCode("42P01", "relation does not exist"),
    new TypeError("Cannot read properties of undefined"),
    new Error("Something else"),
    null,
    undefined,
    "string error",
  ])("is an ordinary error: %s", (err) => {
    expect(isDbUnavailable(err)).toBe(false)
  })
})
