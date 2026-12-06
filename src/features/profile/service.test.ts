import { describe, expect, it } from "vitest"
import { DELETED_NAME } from "@/features/account/service"
import {
  avatarUrl,
  avatarVersion,
  canSeeAvatar,
  checkPickedPhoto,
  displayName,
  fullNameLine,
  initials,
  NICKNAME_INVALID,
  NICKNAME_TOO_LONG,
  nicknameInput,
  PHOTO_TOO_BIG,
  PHOTO_TYPE_ERROR,
  profileView,
  seesFullNames,
  visibleLength,
} from "./service"

const BEN = "Benedicto Santiago Villanueva-Dela Cruz III"
const KEY = "avatars/3f2b6c1e-8d4a-4f5b-9c7e-1a2b3c4d5e6f.webp"

describe("displayName", () => {
  it("nickname wins on normal screens", () => {
    expect(displayName({ name: BEN, nickname: "Benz" })).toBe("Benz")
  })
  it("empty or missing nickname → Google name", () => {
    expect(displayName({ name: BEN, nickname: null })).toBe(BEN)
    expect(displayName({ name: BEN, nickname: "  " })).toBe(BEN)
    expect(displayName({ name: BEN })).toBe(BEN)
  })
  it("full (Leader/Adviser grading screens) → Nickname (Full name)", () => {
    expect(displayName({ name: BEN, nickname: "Benz" }, { full: true })).toBe(`Benz (${BEN})`)
  })
  it("full with the same name (case/space differences) shows it once", () => {
    expect(displayName({ name: "Ana Reyes", nickname: "ana reyes " }, { full: true })).toBe(
      "ana reyes",
    )
  })
  it("full without nickname → Google name", () => {
    expect(displayName({ name: BEN, nickname: null }, { full: true })).toBe(BEN)
  })
  it("deleted user stays Deleted user", () => {
    expect(displayName({ name: DELETED_NAME, nickname: "Benz" }, { full: true })).toBe(DELETED_NAME)
  })
})

describe("full name line + who sees it", () => {
  it("only Leaders and Advisers", () => {
    expect(seesFullNames("leader")).toBe(true)
    expect(seesFullNames("adviser")).toBe(true)
    expect(seesFullNames("member")).toBe(false)
    expect(seesFullNames(null)).toBe(false)
  })
  it("second line only when the nickname differs", () => {
    expect(fullNameLine({ name: BEN, nickname: "Benz" }, "leader")).toBe(BEN)
    expect(fullNameLine({ name: BEN, nickname: "Benz" }, "member")).toBeNull()
    expect(fullNameLine({ name: BEN, nickname: null }, "adviser")).toBeNull()
    expect(fullNameLine({ name: "Ana", nickname: "Ana" }, "leader")).toBeNull()
    expect(fullNameLine({ name: DELETED_NAME, nickname: null }, "leader")).toBeNull()
  })
})

describe("nickname validation", () => {
  const parse = (nickname: string) => nicknameInput.safeParse({ nickname })
  it("trims and collapses spaces", () => {
    expect(parse("  Benz   B ").data).toEqual({ nickname: "Benz B" })
  })
  it("empty → null (use the Google name)", () => {
    expect(parse("   ").data).toEqual({ nickname: null })
  })
  it("40 characters ok, 41 refused", () => {
    expect(parse("a".repeat(40)).success).toBe(true)
    const r = parse("a".repeat(41))
    expect(r.success).toBe(false)
    expect(r.error?.issues[0].message).toBe(NICKNAME_TOO_LONG)
  })
  it("emoji count as one character each", () => {
    expect(visibleLength("Benz 👨‍👩‍👧‍👦🇵🇭")).toBe(7)
    expect(parse("😀".repeat(40)).success).toBe(true)
    expect(parse("😀".repeat(41)).success).toBe(false)
  })
  it("refuses control characters", () => {
    const r = parse("Be\u0000nz")
    expect(r.success).toBe(false)
    expect(r.error?.issues[0].message).toBe(NICKNAME_INVALID)
  })
})

describe("avatarUrl", () => {
  const base = { id: "u1", image: "https://lh3.googleusercontent.com/a/x" }
  it("uploaded photo goes through the checked route with a version", () => {
    expect(avatarUrl({ ...base, avatarSource: "upload", avatarKey: KEY })).toBe(
      `/api/avatar/u1?v=${avatarVersion(KEY)}`,
    )
    expect(avatarVersion(KEY)).toBe("3f2b6c1e")
  })
  it("Google photo by default; none → initials", () => {
    expect(avatarUrl({ ...base, avatarSource: "google" })).toBe(base.image)
    expect(avatarUrl({ ...base })).toBe(base.image)
    expect(avatarUrl({ ...base, avatarSource: "none" })).toBeNull()
    expect(avatarUrl({ id: "u1", image: null, avatarSource: "google" })).toBeNull()
  })
  it("upload without a key → initials", () => {
    expect(avatarUrl({ ...base, avatarSource: "upload", avatarKey: null })).toBeNull()
  })
})

describe("canSeeAvatar", () => {
  const v = { viewerId: "a", targetId: "b", targetDeleted: false, sharesActiveProject: false }
  it("self", () => expect(canSeeAvatar({ ...v, targetId: "a" })).toBe(true))
  it("shared active project", () =>
    expect(canSeeAvatar({ ...v, sharesActiveProject: true })).toBe(true))
  it("removed member / no shared project", () => expect(canSeeAvatar(v)).toBe(false))
  it("hidden photo: others never, the person always", () => {
    expect(canSeeAvatar({ ...v, sharesActiveProject: true, hidden: true })).toBe(false)
    expect(canSeeAvatar({ ...v, targetId: "a", hidden: true })).toBe(true)
  })
  it("deleted target", () =>
    expect(canSeeAvatar({ ...v, sharesActiveProject: true, targetDeleted: true })).toBe(false))
})

describe("picked photo + account buttons", () => {
  it("type and 5 MB checks", () => {
    expect(checkPickedPhoto({ type: "image/jpeg", size: 1000 })).toBeNull()
    expect(checkPickedPhoto({ type: "image/heic", size: 1000 })).toBe(PHOTO_TYPE_ERROR)
    expect(checkPickedPhoto({ type: "image/png", size: 5 * 1024 * 1024 + 1 })).toBe(PHOTO_TOO_BIG)
  })
  it("Google photo → Change + Remove", () => {
    expect(profileView({ image: "g", avatarSource: "google" })).toEqual({
      showUseGoogle: false,
      showRemove: true,
      changeLabel: "Change photo",
    })
  })
  it("upload → Use Google photo shows when there is one", () => {
    expect(profileView({ image: "g", avatarSource: "upload", avatarKey: KEY }).showUseGoogle).toBe(
      true,
    )
    expect(profileView({ image: null, avatarSource: "upload", avatarKey: KEY }).showUseGoogle).toBe(
      false,
    )
  })
  it("no photo → Upload photo, no Remove", () => {
    expect(profileView({ image: "g", avatarSource: "none" })).toEqual({
      showUseGoogle: true,
      showRemove: false,
      changeLabel: "Upload photo",
    })
    expect(profileView({ image: null, avatarSource: "google" }).changeLabel).toBe("Upload photo")
  })
})

describe("initials", () => {
  it("first and last word", () => {
    expect(initials("Ana Reyes")).toBe("AR")
    expect(initials("Benz")).toBe("B")
    expect(initials("  ")).toBe("?")
  })
  it("never splits an emoji (server and browser render the same)", () => {
    expect(initials("Carlo 🎉🎉")).toBe("C🎉")
    expect(initials("👨‍👩‍👧 family")).toBe("👨‍👩‍👧F")
  })
})
