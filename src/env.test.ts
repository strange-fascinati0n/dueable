import { describe, expect, it } from "vitest"
import { parseAdminEmails, parseEnv } from "./env.schema"
import {
  authBaseUrl,
  branchUrl,
  contactEmail,
  isReservedEmail,
  roleAfterSignIn,
  roleForEmail,
  sessionAllowed,
} from "./server/auth-rules"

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
  it("trims pasted Cloudflare values (a stray newline would break the API URL)", () => {
    const e = parseEnv({
      ...base,
      CLOUDFLARE_ACCOUNT_ID: " abc123\n",
      CLOUDFLARE_AI_TOKEN: "tok \r\n",
    })
    expect(e.CLOUDFLARE_ACCOUNT_ID).toBe("abc123")
    expect(e.CLOUDFLARE_AI_TOKEN).toBe("tok")
  })
  it("sign-in trusts the branch address on previews only", () => {
    expect(branchUrl({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "app-git-x.vercel.app" })).toBe(
      "https://app-git-x.vercel.app",
    )
    expect(
      branchUrl({ VERCEL_ENV: "production", VERCEL_BRANCH_URL: "app-git-main.vercel.app" }),
    ).toBeNull()
    expect(branchUrl({ VERCEL_ENV: "preview" })).toBeNull()
  })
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

describe("DEMO_ENABLED", () => {
  it("is optional and off by default", () => {
    expect(parseEnv(base).DEMO_ENABLED).toBe(false)
    expect(parseEnv({ ...base, DEMO_ENABLED: "" }).DEMO_ENABLED).toBe(false)
    expect(parseEnv({ ...base, DEMO_ENABLED: "false" }).DEMO_ENABLED).toBe(false)
  })
  it("turns on with true or 1, and is allowed on production", () => {
    expect(parseEnv({ ...base, DEMO_ENABLED: "true" }).DEMO_ENABLED).toBe(true)
    expect(parseEnv({ ...base, DEMO_ENABLED: "1", VERCEL_ENV: "production" }).DEMO_ENABLED).toBe(
      true,
    )
  })
  it("rejects other values, naming the variable", () => {
    expect(() => parseEnv({ ...base, DEMO_ENABLED: "yes" })).toThrow(/DEMO_ENABLED/)
  })
})

describe("account guards on sign-in", () => {
  it("synthetic emails are reserved", () => {
    expect(isReservedEmail("leader@demo.invalid")).toBe(true)
    expect(isReservedEmail("deleted-1@deleted.invalid")).toBe(true)
    expect(isReservedEmail("ana@gmail.com")).toBe(false)
  })
  it("no sessions for deleted accounts; demo sessions only while enabled", () => {
    expect(sessionAllowed({ deletedAt: new Date() }, true)).toBe(false)
    expect(sessionAllowed({ isDemo: true }, false)).toBe(false)
    expect(sessionAllowed({ isDemo: true }, true)).toBe(true)
    expect(sessionAllowed({}, false)).toBe(true)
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
