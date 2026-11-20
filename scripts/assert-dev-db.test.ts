import { describe, expect, it } from "vitest"
import { checkDevDb } from "./assert-dev-db"

const dev = "ep-soft-rice-a170ljoa"
const devUrl = `postgresql://u:p@${dev}-pooler.ap-southeast-1.aws.neon.tech/db`
const devDirect = `postgresql://u:p@${dev}.ap-southeast-1.aws.neon.tech/db`
const prodUrl = "postgresql://u:p@ep-plain-glade-a1q6e45d-pooler.ap-southeast-1.aws.neon.tech/db"

describe("checkDevDb", () => {
  it("accepts the dev branch (pooled and direct)", () => {
    expect(
      checkDevDb({
        DEV_DATABASE_ENDPOINT: dev,
        DATABASE_URL: devUrl,
        DATABASE_URL_UNPOOLED: devDirect,
      }),
    ).toEqual({ ok: true })
  })
  it("refuses a non-dev database", () => {
    expect(checkDevDb({ DEV_DATABASE_ENDPOINT: dev, DATABASE_URL: prodUrl }).ok).toBe(false)
    expect(
      checkDevDb({
        DEV_DATABASE_ENDPOINT: dev,
        DATABASE_URL: devUrl,
        DATABASE_URL_UNPOOLED: prodUrl,
      }).ok,
    ).toBe(false)
  })
  it("refuses when DEV_DATABASE_ENDPOINT is missing", () => {
    expect(checkDevDb({ DATABASE_URL: devUrl }).ok).toBe(false)
  })
  it("refuses on Vercel", () => {
    expect(checkDevDb({ DEV_DATABASE_ENDPOINT: dev, DATABASE_URL: devUrl, VERCEL: "1" }).ok).toBe(
      false,
    )
    expect(
      checkDevDb({ DEV_DATABASE_ENDPOINT: dev, DATABASE_URL: devUrl, VERCEL_ENV: "preview" }).ok,
    ).toBe(false)
  })
  it("refuses a missing or invalid URL", () => {
    expect(checkDevDb({ DEV_DATABASE_ENDPOINT: dev }).ok).toBe(false)
    expect(checkDevDb({ DEV_DATABASE_ENDPOINT: dev, DATABASE_URL: "not a url" }).ok).toBe(false)
  })
})
