/** Shown only on paper: the page title, then e.g. "Home · As of Dec 6, 2026, 3:42 PM". */
export function PrintHeader({ title, line }: { title: string; line: string }) {
  return (
    <div className="hidden flex-col gap-0.5 print:flex" data-print="header">
      <p className="text-title font-semibold break-words">{title}</p>
      <p className="text-sm">{line}</p>
    </div>
  )
}
