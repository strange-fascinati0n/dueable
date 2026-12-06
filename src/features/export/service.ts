// Pure rules for project exports and "Download my data": CSV, file names, size limits, zip names.
// The ZIP itself is built in the browser (zip-client.ts) so nothing large passes through Vercel.
import { manilaParts } from "@/lib/format"

/** Exports + "Download my data" per person per Manila day (shared count). */
export const EXPORT_DAILY_LIMIT = 5
export const MAX_FILE_BYTES = 25 * 1024 * 1024
export const MAX_TOTAL_BYTES = 300 * 1024 * 1024
/** Rows per data page (each JSON response stays far below Vercel's 4.5 MB). */
export const PAGE_ROWS = 1000
/** File links handed out per call (5-minute links, asked for just before fetching). */
export const LINK_BATCH = 25
/** A started export may load its pages and links for this long. */
export const EXPORT_WINDOW_MS = 2 * 60 * 60 * 1000

export const EXPORT_TEXT = {
  limit: "You've used today's 5 downloads. Try again tomorrow.",
  ready: "Export ready.",
  saveFailed: "Your browser couldn't save the file. Try Chrome or a computer.",
  failed: "The download stopped. Please try again.",
  notStarted: "That download has ended. Start it again.",
  notIncludedFile: "files-not-included.csv",
} as const

export function limitReached(countToday: number): boolean {
  return countToday >= EXPORT_DAILY_LIMIT
}

/** "3 files were too big; see files-not-included.csv." (null when every file is in). */
export function skippedToast(skipped: number): string | null {
  if (skipped <= 0) return null
  return `${skipped} ${skipped === 1 ? "file was" : "files were"} too big; see ${EXPORT_TEXT.notIncludedFile}.`
}

export type ExportChoice = "data" | "data_and_files"
export const EXPORT_CHOICE_LABELS: Record<ExportChoice, string> = {
  data: "Data only (spreadsheets)",
  data_and_files: "Data and files (spreadsheets + uploads)",
}
/** Activity log wording: "exported the project (data and files)". */
export const EXPORT_CHOICE_SENTENCE: Record<ExportChoice, string> = {
  data: "data only",
  data_and_files: "data and files",
}

/** Project export areas, one CSV each. Never peer ratings, Ask Dueable history or absence reasons. */
export const PROJECT_AREAS = [
  "members",
  "tasks",
  "checklist-items",
  "comments",
  "deliverables",
  "submissions",
  "reviews",
  "meetings",
  "attendance",
  "decisions",
  "action-items",
  "phases",
  "milestones",
  "reports",
  "group-chat",
] as const
export type ProjectArea = (typeof PROJECT_AREAS)[number]

/** "Download my data" areas: only what the person made or was given. */
export const MY_DATA_AREAS = [
  "projects",
  "tasks",
  "comments",
  "submissions",
  "reviews-of-my-submissions",
  "meetings-attended",
  "decisions-i-made",
  "meetings-i-created",
  "chat-messages",
  "peer-ratings-i-gave",
  "ask-dueable-history",
] as const
export type MyDataArea = (typeof MY_DATA_AREAS)[number]

// ---------- CSV ----------

export type Cell = string | number | boolean | null | undefined
export type Row = Record<string, Cell>

/**
 * One CSV cell. Text that a spreadsheet would run as a formula (starts with = + - @, tab or CR)
 * gets a leading apostrophe; quotes, commas and line breaks are quoted.
 */
export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return ""
  let s = typeof value === "string" ? value : String(value)
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** CSV text (CRLF lines) with a header row; columns fixed so empty areas still have headers. */
export function toCsv(columns: readonly string[], rows: readonly Row[]): string {
  const lines = [columns.map(csvCell).join(",")]
  for (const r of rows) lines.push(columns.map((c) => csvCell(r[c])).join(","))
  return `${lines.join("\r\n")}\r\n`
}

// ---------- names ----------

const MAX_NAME = 120

/** Safe file/folder name: no slashes, control or reserved characters; ≤ 120 chars, extension kept. */
export function cleanFileName(name: string, fallback = "file"): string {
  let s = name
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  s = s.replace(/^[.\s]+/, "").trim()
  if (!s) s = fallback
  if (s.length <= MAX_NAME) return s
  const dot = s.lastIndexOf(".")
  const ext = dot > 0 && s.length - dot <= 10 ? s.slice(dot) : ""
  return `${s.slice(0, MAX_NAME - ext.length).trimEnd()}${ext}`
}

/** Number repeated paths: "a.pdf", "a (2).pdf", "a (3).pdf" (case-insensitive, like phones/Windows). */
export function uniqueNames(paths: readonly string[]): string[] {
  const seen = new Set<string>()
  return paths.map((p) => {
    let candidate = p
    let n = 2
    while (seen.has(candidate.toLowerCase())) {
      const slash = p.lastIndexOf("/")
      const dot = p.lastIndexOf(".")
      const cut = dot > slash + 1 ? dot : p.length
      candidate = `${p.slice(0, cut)} (${n})${p.slice(cut)}`
      n++
    }
    seen.add(candidate.toLowerCase())
    return candidate
  })
}

/** "thesis-group-3" from "Thesis Group 3"; "project" when nothing usable is left. */
export function slugify(name: string): string {
  const s = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "")
  return s || "project"
}

export function exportZipName(projectName: string, day: string): string {
  return `${slugify(projectName)}-${day}.zip`
}

export function myDataZipName(day: string): string {
  return `dueable-my-data-${day}.zip`
}

/** Export path of one uploaded version: files/<deliverable>/<person> v<N> <file name>. */
export function exportFilePath(f: {
  deliverable: string
  person: string
  version: number
  fileName: string
}): string {
  const folder = cleanFileName(f.deliverable, "deliverable")
  return `files/${folder}/${cleanFileName(`${f.person} v${f.version} ${f.fileName}`)}`
}

// ---------- which files fit ----------

export type FileCandidate = { id: string; path: string; size: number }
export type SkippedFile = FileCandidate & { reason: string }

export const SKIP_REASONS = {
  tooBig: "Over 25 MB",
  totalFull: "Export would be over 300 MB",
  failed: "Couldn't download",
} as const

/**
 * Files in list order (oldest first) until 300 MB; a single file over 25 MB, or one that would
 * pass the total, goes to files-not-included.csv instead (phones run out of memory).
 */
export function pickFiles(files: readonly FileCandidate[]): {
  included: FileCandidate[]
  skipped: SkippedFile[]
} {
  const included: FileCandidate[] = []
  const skipped: SkippedFile[] = []
  let total = 0
  for (const f of files) {
    if (f.size > MAX_FILE_BYTES) skipped.push({ ...f, reason: SKIP_REASONS.tooBig })
    else if (total + f.size > MAX_TOTAL_BYTES)
      skipped.push({ ...f, reason: SKIP_REASONS.totalFull })
    else {
      included.push(f)
      total += f.size
    }
  }
  return { included, skipped }
}

export const NOT_INCLUDED_COLUMNS = ["file", "size_bytes", "reason"] as const
export function notIncludedRows(skipped: readonly SkippedFile[]): Row[] {
  return skipped.map((s) => ({ file: s.path, size_bytes: s.size, reason: s.reason }))
}

/** "Preparing… 3 of 12 files" / "Preparing…". */
export function progressText(done: number, total: number): string {
  return total > 0 ? `Preparing… ${done} of ${total} files` : "Preparing…"
}

// ---------- columns ----------

/** CSV columns per project export area (fixed so empty areas still open with headers). */
export const PROJECT_COLUMNS: Record<ProjectArea, readonly string[]> = {
  members: ["name", "nickname", "email", "role", "joined", "left"],
  tasks: [
    "number",
    "title",
    "description",
    "status",
    "priority",
    "assignee",
    "due_date",
    "created_by",
    "created",
    "completed",
  ],
  "checklist-items": ["task_number", "item", "done", "done_at"],
  comments: ["task_number", "author", "comment", "created"],
  deliverables: ["title", "instructions", "due", "assigned_to", "created"],
  submissions: [
    "deliverable",
    "person",
    "version",
    "kind",
    "file_name",
    "file_size_bytes",
    "link",
    "note",
    "submitted",
    "status",
  ],
  reviews: ["deliverable", "person", "version", "reviewer", "decision", "comment", "reviewed"],
  meetings: [
    "title",
    "starts",
    "ends",
    "location",
    "meeting_link",
    "agenda",
    "minutes",
    "cancelled",
  ],
  attendance: ["meeting", "meeting_starts", "person", "status", "checked_in"],
  decisions: ["meeting", "decision", "created_by", "ai_assisted"],
  "action-items": ["meeting", "item", "owner", "due_date", "task_number"],
  phases: ["name", "start_date", "end_date"],
  milestones: ["name", "date", "deliverable"],
  reports: [
    "title",
    "template",
    "start_date",
    "end_date",
    "summary",
    "highlights",
    "problems",
    "next_steps",
    "created_by",
    "created",
  ],
  "group-chat": ["author", "message", "sent", "edited"],
}

/** CSV columns per "Download my data" area. No other person's email anywhere. */
export const MY_DATA_COLUMNS: Record<MyDataArea, readonly string[]> = {
  projects: ["project", "role", "joined", "left", "project_archived"],
  tasks: ["project", "number", "title", "status", "due_date", "you_are", "completed"],
  comments: ["project", "task_number", "comment", "created"],
  submissions: [
    "project",
    "deliverable",
    "version",
    "kind",
    "file_name",
    "file_size_bytes",
    "link",
    "note",
    "submitted",
    "status",
  ],
  "reviews-of-my-submissions": [
    "project",
    "deliverable",
    "version",
    "reviewer",
    "decision",
    "comment",
    "reviewed",
  ],
  "meetings-attended": ["project", "meeting", "starts", "status", "checked_in"],
  "decisions-i-made": ["project", "meeting", "decision", "created"],
  "meetings-i-created": ["project", "title", "starts", "ends", "location", "agenda", "minutes"],
  "chat-messages": ["project", "message", "sent", "edited"],
  "peer-ratings-i-gave": ["project", "round", "person", "score", "comment"],
  "ask-dueable-history": ["project", "from", "text", "time"],
}

/** "2026-12-06 14:30" in Manila time; "" for none. */
export function stamp(d: Date | null | undefined): string {
  if (!d) return ""
  const p = manilaParts(d)
  const two = (n: number) => String(n).padStart(2, "0")
  return `${p.year}-${two(p.month)}-${two(p.day)} ${two(p.hour)}:${two(p.minute)}`
}

/** "Download my data" path of one of your uploads: files/<project>/<deliverable>/v<N> <file name>. */
export function myFilePath(f: {
  project: string
  deliverable: string
  version: number
  fileName: string
}): string {
  const p = cleanFileName(f.project, "project")
  const d = cleanFileName(f.deliverable, "deliverable")
  return `files/${p}/${d}/${cleanFileName(`v${f.version} ${f.fileName}`)}`
}

/** Pseudo file id for your uploaded profile photo in "Download my data". */
export const PHOTO_ID = "photo"
