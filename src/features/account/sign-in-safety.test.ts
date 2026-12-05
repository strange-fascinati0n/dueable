import { describe, expect, it } from "vitest"
import {
  deviceLabel,
  deviceSubline,
  isFreshSignIn,
  isSafeReturnPath,
  parseDevice,
  reconfirmText,
  shouldAlertNewDevice,
  signedOutOthersToast,
} from "./service"

const UA = {
  iphoneSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  ipadSafari:
    "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  androidChrome:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
  samsung:
    "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36",
  winEdge:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0",
  winChrome:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  macFirefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:127.0) Gecko/20100101 Firefox/127.0",
  iphoneChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0 Mobile/15E148 Safari/604.1",
}

describe("deviceLabel", () => {
  it.each([
    [UA.iphoneSafari, "Safari on iPhone", "phone"],
    [UA.ipadSafari, "Safari on iPad", "tablet"],
    [UA.androidChrome, "Chrome on Android", "phone"],
    [UA.samsung, "Samsung Internet on Android", "phone"],
    [UA.winEdge, "Edge on Windows", "computer"],
    [UA.winChrome, "Chrome on Windows", "computer"],
    [UA.macFirefox, "Firefox on Mac", "computer"],
    [UA.iphoneChrome, "Chrome on iPhone", "phone"],
  ])("%#: %s", (ua, label, kind) => {
    expect(deviceLabel(ua)).toBe(label)
    expect(parseDevice(ua).kind).toBe(kind)
  })

  it("empty, null and junk → Unknown device", () => {
    expect(deviceLabel("")).toBe("Unknown device")
    expect(deviceLabel(null)).toBe("Unknown device")
    expect(deviceLabel("curl/8.0 💥 <script>")).toBe("Unknown device")
  })

  it("unknown browser on a known OS", () => {
    expect(deviceLabel("SomeBot/1.0 (Windows NT 10.0)")).toBe("Unknown browser on Windows")
  })

  it("same type on two laptops shares a key; phone and computer differ", () => {
    expect(parseDevice(UA.winChrome).key).toBe("chrome|windows|computer")
    expect(parseDevice(UA.winChrome).key).not.toBe(parseDevice(UA.androidChrome).key)
  })
})

describe("isFreshSignIn", () => {
  const signedIn = new Date("2026-12-05T07:00:00Z")
  const at = (m: number, s: number) => new Date(signedIn.getTime() + (m * 60 + s) * 1000)
  it("9:59 fresh, 10:00 and 10:01 not", () => {
    expect(isFreshSignIn(signedIn, at(9, 59))).toBe(true)
    expect(isFreshSignIn(signedIn, at(10, 0))).toBe(false)
    expect(isFreshSignIn(signedIn, at(10, 1))).toBe(false)
  })
})

describe("shouldAlertNewDevice", () => {
  it("first sign-in ever → no bell", () => {
    expect(shouldAlertNewDevice({ isDemo: false, knownKeys: [], key: "a" })).toBe(false)
  })
  it("known key → no bell", () => {
    expect(shouldAlertNewDevice({ isDemo: false, knownKeys: ["a"], key: "a" })).toBe(false)
  })
  it("new key → bell", () => {
    expect(shouldAlertNewDevice({ isDemo: false, knownKeys: ["a"], key: "b" })).toBe(true)
  })
  it("demo → none", () => {
    expect(shouldAlertNewDevice({ isDemo: true, knownKeys: ["a"], key: "b" })).toBe(false)
  })
})

describe("isSafeReturnPath", () => {
  it.each([
    ["/account?reconfirm=delete", true],
    ["/p/123/members?reconfirm=role&user=x&role=leader", true],
    ["https://evil.example/", false],
    ["//evil.example/x", false],
    ["/\\evil.example", false],
    ["account", false],
    ["/a\nb", false],
  ])("%s → %s", (p, ok) => expect(isSafeReturnPath(p)).toBe(ok))
})

describe("texts", () => {
  it("reconfirm sentences", () => {
    expect(reconfirmText("archive", "Thesis Group 3")).toBe(
      "Before you archive Thesis Group 3, pick your Google account again. This stops someone using your unlocked phone or laptop.",
    )
    expect(reconfirmText("role", "Ana")).toMatch(/^Before you change Ana's role, pick/)
    expect(reconfirmText("delete")).toMatch(/^Before you delete your account, pick/)
  })
  it("toasts and sublines", () => {
    expect(signedOutOthersToast(2)).toBe("Signed out of 2 other devices.")
    expect(signedOutOthersToast(1)).toBe("Signed out of 1 other device.")
    const f = (d: Date) => d.toISOString().slice(0, 10)
    const row = { createdAt: new Date("2026-11-28"), updatedAt: new Date("2026-12-02") }
    expect(deviceSubline({ ...row, current: true }, f)).toBe("This device · Active today")
    expect(deviceSubline({ ...row, current: false }, f)).toBe(
      "Last active 2026-12-02 · Signed in 2026-11-28",
    )
  })
})
