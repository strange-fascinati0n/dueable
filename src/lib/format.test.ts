import { describe, expect, it } from "vitest"
import {
  formatDate,
  formatDateTime,
  formatFileSize,
  formatMoney,
  formatRelative,
  formatShortDate,
  manilaDateTime,
  manilaToday,
  manilaWeekRange,
} from "./format"

describe("formatMoney", () => {
  it("formats zero, negative and large centavos", () => {
    expect(formatMoney(0)).toBe("₱0.00")
    expect(formatMoney(3138700)).toBe("₱31,387.00")
    expect(formatMoney(-500)).toBe("-₱5.00")
    expect(formatMoney(123456789012)).toBe("₱1,234,567,890.12")
  })
  it("rejects non-integer input", () => {
    expect(() => formatMoney(1.5)).toThrow()
  })
})

describe("Manila dates", () => {
  it("formats an instant in Manila", () => {
    expect(formatDateTime(new Date("2026-09-17T15:59:00Z"))).toBe("Sep 17, 2026, 11:59 PM")
    expect(formatDate("2026-09-17")).toBe("Sep 17, 2026")
  })
  it("crosses the day at Manila midnight, not UTC midnight", () => {
    expect(manilaToday(new Date("2026-09-17T15:59:59Z"))).toBe("2026-09-17")
    expect(manilaToday(new Date("2026-09-17T16:00:00Z"))).toBe("2026-09-18")
    expect(formatDate(new Date("2026-09-17T16:00:00Z"))).toBe("Sep 18, 2026")
  })
  it("builds a Manila date-time instant", () => {
    expect(manilaDateTime("2026-09-17", "23:59").toISOString()).toBe("2026-09-17T15:59:00.000Z")
  })
  it("short date adds year only outside current year", () => {
    const now = new Date("2026-09-01T00:00:00Z")
    expect(formatShortDate("2026-09-17", now)).toBe("Sep 17")
    expect(formatShortDate("2027-01-05", now)).toBe("Jan 5, 2027")
  })
})

describe("manilaWeekRange", () => {
  it("Sunday 23:59 Manila still belongs to the week that started Monday", () => {
    const r = manilaWeekRange(new Date("2026-09-20T15:59:00Z"))
    expect(r.startDay).toBe("2026-09-14")
    expect(r.endDay).toBe("2026-09-20")
  })
  it("Monday 00:00 Manila starts a new week", () => {
    const r = manilaWeekRange(new Date("2026-09-20T16:00:00Z"))
    expect(r.startDay).toBe("2026-09-21")
    expect(r.start.toISOString()).toBe("2026-09-20T16:00:00.000Z")
    expect(r.end.toISOString()).toBe("2026-09-27T16:00:00.000Z")
  })
})

describe("formatRelative", () => {
  const now = new Date("2026-09-17T06:00:00Z")
  it("covers each band", () => {
    expect(formatRelative(new Date(now.getTime() - 30_000), now)).toBe("just now")
    expect(formatRelative(new Date(now.getTime() - 10 * 60_000), now)).toBe("10 min ago")
    expect(formatRelative(new Date(now.getTime() - 3 * 3600_000), now)).toBe("3 hr ago")
    expect(formatRelative(new Date("2026-09-16T02:00:00Z"), now)).toBe("Yesterday")
    expect(formatRelative(new Date("2026-09-10T02:00:00Z"), now)).toBe("Sep 10, 2026")
  })
})

describe("formatFileSize", () => {
  it("formats bytes", () => {
    expect(formatFileSize(12)).toBe("12 B")
    expect(formatFileSize(1_258_291)).toBe("1.2 MB")
  })
  it("covers 0 B, KB and GB (storage lines)", () => {
    expect(formatFileSize(0)).toBe("0 B")
    expect(formatFileSize(655_360)).toBe("640 KB")
    expect(formatFileSize(125_829_120)).toBe("120 MB")
    expect(formatFileSize(2.1 * 1024 ** 3)).toBe("2.1 GB")
    expect(formatFileSize(8 * 1024 ** 3)).toBe("8 GB")
  })
})
