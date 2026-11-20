import { describe, expect, it } from "vitest"
import { parseAdminEmails, parseEnv } from "./env.schema"
import { authBaseUrl, contactEmail, roleAfterSignIn, roleForEmail } from "./server/auth-rules"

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

describe("env schema", () => {
  it("accepts a complete env", () => {
    expect(parseEnv(base).S3_REGION).toBe("auto")
  })
  it("fails clearly when a variable is missing, naming it without values", () => {
    const { GOOGLE_CLIENT_ID: _omit, ...rest } = base
    void _omit
    expect(() => parseEnv(rest)).toThrow(/GOOGLE_CLIENT_ID/)
    expect(() => parseEnv({ ...base, DATABASE_URL: "" })).toThrow(/DATABASE_URL/)
    try {
      parseEnv({ ...base, GOOGLE_CLIENT_SECRET: "" })
    } catch (e) {
      expect(String(e)).not.toContain("secret")
    }
  })
  it("DEV_PASSWORD_LOGIN=true is refused on Vercel production and preview", () => {
    expect(() =>
      parseEnv({ ...base, DEV_PASSWORD_LOGIN: "true", VERCEL_ENV: "production" }),
    ).toThrow(/DEV_PASSWORD_LOGIN/)
    expect(() => parseEnv({ ...base, DEV_PASSWORD_LOGIN: "true", VERCEL_ENV: "preview" })).toThrow(
      /DEV_PASSWORD_LOGIN/,
    )
    expect(parseEnv({ ...base, DEV_PASSWORD_LOGIN: "true" }).DEV_PASSWORD_LOGIN).toBe(true)
    expect(parseEnv({ ...base, VERCEL_ENV: "production" }).DEV_PASSWORD_LOGIN).toBe(false)
  })
})

describe("ADMIN_EMAILS sign-up rule", () => {
  it("listed email gets admin, others user (case/space-insensitive)", () => {
    const list = " Owner@Example.com , second@example.com"
    expect(roleForEmail("owner@example.com", list)).toBe("admin")
    expect(roleForEmail("SECOND@example.com ", list)).toBe("admin")
    expect(roleForEmail("ana@example.com", list)).toBe("user")
    expect(roleForEmail("ana@example.com", undefined)).toBe("user")
  })
  it("sign-in promotes newly listed emails but never demotes", () => {
    expect(roleAfterSignIn("user", "new@x.com", "new@x.com")).toBe("admin")
    expect(roleAfterSignIn("admin", "seed@x.com", "other@x.com")).toBe("admin")
    expect(roleAfterSignIn("user", "ana@x.com", "other@x.com")).toBe("user")
    expect(roleAfterSignIn(null, "ana@x.com", undefined)).toBe("user")
  })
  it("first address is the privacy contact", () => {
    expect(contactEmail("a@x.com, b@x.com")).toBe("a@x.com")
    expect(parseAdminEmails(",,")).toEqual([])
  })
})

describe("authBaseUrl", () => {
  it("prefers explicit URL, then Vercel URL, then localhost", () => {
    expect(authBaseUrl({ BETTER_AUTH_URL: "https://dueable.vercel.app" })).toBe(
      "https://dueable.vercel.app",
    )
    expect(authBaseUrl({ VERCEL_URL: "dueable-abc.vercel.app" })).toBe(
      "https://dueable-abc.vercel.app",
    )
    expect(authBaseUrl({})).toBe("http://localhost:3000")
  })
})
