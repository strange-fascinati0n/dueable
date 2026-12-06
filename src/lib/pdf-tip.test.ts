import { describe, expect, it } from "vitest"
import { PDF_TIP_IOS, PDF_TIP_PRINTER, pdfTip } from "./pdf-tip"

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"
const IPAD_DESKTOP_MODE =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15"
const ANDROID =
  "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

describe("pdfTip", () => {
  it("iPhone and iPad (including iPadOS desktop mode) → Share, Save to Files", () => {
    expect(pdfTip(IPHONE, 5)).toBe(PDF_TIP_IOS)
    expect(pdfTip(IPAD_DESKTOP_MODE, 5)).toBe(PDF_TIP_IOS)
  })
  it("Android → Save as PDF printer", () => {
    expect(pdfTip(ANDROID, 5)).toBe(PDF_TIP_PRINTER)
  })
  it("desktop (Mac without touch, Windows) → Save as PDF printer", () => {
    expect(pdfTip(IPAD_DESKTOP_MODE, 0)).toBe(PDF_TIP_PRINTER)
    expect(pdfTip(WINDOWS)).toBe(PDF_TIP_PRINTER)
  })
})
