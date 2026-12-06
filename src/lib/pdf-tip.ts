// "Download PDF" opens the browser's own print dialog; this tip says how to save from it.
export const PDF_TIP_IOS = "Tap Share, then Save to Files."
export const PDF_TIP_PRINTER = 'Choose "Save as PDF" as the printer.'

/** iPhone/iPad (iPadOS reports "Macintosh" but has touch) vs Android and desktop. */
export function pdfTip(userAgent: string, maxTouchPoints = 0): string {
  const ios =
    /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
  return ios ? PDF_TIP_IOS : PDF_TIP_PRINTER
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
const PDF_PAGES = [
  new RegExp(`^/p/${UUID}/?$`), // Home
  new RegExp(`^/p/${UUID}/meetings/${UUID}/?$`),
  new RegExp(`^/p/${UUID}/reports/(${UUID}|view)/?$`),
  new RegExp(`^/p/${UUID}/insights/?$`),
]

/** Command bar: pages with a Download PDF button (not while editing; peer results not for Members). */
export function hasPdf(
  pathname: string,
  search: URLSearchParams,
  role: "leader" | "member" | "adviser" | undefined,
): boolean {
  if (!PDF_PAGES.some((r) => r.test(pathname))) return false
  if (search.get("edit") === "1") return false
  if (/\/insights\/?$/.test(pathname) && search.get("tab") === "peer" && role === "member") {
    return false
  }
  return true
}
