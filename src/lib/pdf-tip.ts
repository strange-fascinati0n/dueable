// "Download PDF" opens the browser's own print dialog; this tip says how to save from it.
export const PDF_TIP_IOS = "Tap Share, then Save to Files."
export const PDF_TIP_PRINTER = 'Choose "Save as PDF" as the printer.'

/** iPhone/iPad (iPadOS reports "Macintosh" but has touch) vs Android and desktop. */
export function pdfTip(userAgent: string, maxTouchPoints = 0): string {
  const ios =
    /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
  return ios ? PDF_TIP_IOS : PDF_TIP_PRINTER
}
