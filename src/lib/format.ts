// Formatting and Asia/Manila date helpers. Times are stored in UTC and shown in Manila (UTC+8, no DST).

export const TZ = "Asia/Manila"
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** Integer centavos → "₱31,387.00" (negative → "-₱5.00"). */
export function formatMoney(centavos: number): string {
  if (!Number.isInteger(centavos)) throw new Error("formatMoney expects integer centavos")
  const sign = centavos < 0 ? "-" : ""
  return sign + peso.format(Math.abs(centavos) / 100)
}

/** Manila calendar parts for an instant. */
export function manilaParts(date: Date) {
  const shifted = new Date(date.getTime() + MANILA_OFFSET_MS)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(), // 0 = Sunday
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  }
}

const pad = (n: number) => String(n).padStart(2, "0")

/** Manila calendar day "YYYY-MM-DD" for an instant. */
export function manilaDay(date: Date): string {
  const p = manilaParts(date)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}

/** Today in Manila as "YYYY-MM-DD". */
export function manilaToday(now: Date = new Date()): string {
  return manilaDay(now)
}

/** UTC instant of Manila midnight starting the given "YYYY-MM-DD". */
export function manilaMidnight(day: string): Date {
  const [y, m, d] = day.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d) - MANILA_OFFSET_MS)
}

/** Manila "YYYY-MM-DD" + "HH:MM" → UTC instant. */
export function manilaDateTime(day: string, time: string): Date {
  const [hh, mm] = time.split(":").map(Number)
  return new Date(manilaMidnight(day).getTime() + (hh * 60 + mm) * 60_000)
}

/** Manila "HH:MM" for an instant (for native time inputs). */
export function manilaTime(date: Date): string {
  const p = manilaParts(date)
  return `${pad(p.hour)}:${pad(p.minute)}`
}

/** Add whole days to a "YYYY-MM-DD" string. */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number)
  const t = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS)
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
}

/** Whole days from day a to day b (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((manilaMidnight(b).getTime() - manilaMidnight(a).getTime()) / DAY_MS)
}

/** Manila week Monday 00:00 → next Monday 00:00 (end exclusive), plus calendar days Mon..Sun. */
export function manilaWeekRange(now: Date = new Date()) {
  const today = manilaToday(now)
  const weekday = manilaParts(now).weekday
  const sinceMonday = (weekday + 6) % 7
  const startDay = addDays(today, -sinceMonday)
  const endDay = addDays(startDay, 6)
  return {
    startDay,
    endDay,
    start: manilaMidnight(startDay),
    end: manilaMidnight(addDays(startDay, 7)),
  }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

function dayParts(input: Date | string) {
  if (typeof input === "string") {
    const [y, m, d] = input.split("-").map(Number)
    return { year: y, month: m, day: d }
  }
  return manilaParts(input)
}

/** "Sep 17, 2026" (instant shown in Manila, or a "YYYY-MM-DD" calendar day). */
export function formatDate(input: Date | string): string {
  const p = dayParts(input)
  return `${MONTHS[p.month - 1]} ${p.day}, ${p.year}`
}

function time12(date: Date): string {
  const p = manilaParts(date)
  const h = p.hour % 12 === 0 ? 12 : p.hour % 12
  return `${h}:${pad(p.minute)} ${p.hour < 12 ? "AM" : "PM"}`
}

/** "4:00 PM" in Manila. */
export function formatTime(date: Date): string {
  return time12(date)
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

/** "Thu" for an instant, in Manila. */
export function formatWeekday(date: Date): string {
  return WEEKDAYS[manilaParts(date).weekday]
}

/** "Sep 17, 2026, 11:59 PM" in Manila. */
export function formatDateTime(date: Date): string {
  return `${formatDate(date)}, ${time12(date)}`
}

/** "Sep 17" (adds ", 2027" when not the current Manila year). */
export function formatShortDate(input: Date | string, now: Date = new Date()): string {
  const p = dayParts(input)
  const base = `${MONTHS[p.month - 1]} ${p.day}`
  return p.year === manilaParts(now).year ? base : `${base}, ${p.year}`
}

/** "Sep 17, 11:59 PM" (adds year when not the current Manila year). */
export function formatShortDateTime(date: Date, now: Date = new Date()): string {
  return `${formatShortDate(date, now)}, ${time12(date)}`
}

/** "just now" / "10 min ago" / "3 hr ago" / "Yesterday" / "Sep 17, 2026". */
export function formatRelative(date: Date, now: Date = new Date()): string {
  const diff = now.getTime() - date.getTime()
  if (diff < 60_000) return "just now"
  if (diff < 60 * 60_000) return `${Math.floor(diff / 60_000)} min ago`
  const today = manilaDay(now)
  const day = manilaDay(date)
  if (day === today) return `${Math.floor(diff / (60 * 60_000))} hr ago`
  if (day === addDays(today, -1)) return "Yesterday"
  return formatDate(date)
}

/** "2.1 GB" / "8 GB" / "1.2 MB" / "640 KB" / "12 B". */
export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1).replace(/\.0$/, "")} GB`
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "")} MB`
}
