// Tiny shared sort for sortable tables (Your projects › Overview, Home › Table).
export type SortDir = "asc" | "desc"

/**
 * Sorts a copy by `value`; empty values (null) always go last whatever the direction; ties keep
 * the `tie` order (usually by name).
 */
export function sortBy<T>(
  rows: T[],
  value: (row: T) => number | string | null,
  dir: SortDir,
  tie: (a: T, b: T) => number = () => 0,
): T[] {
  const sign = dir === "asc" ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = value(a)
    const y = value(b)
    if (x === null || y === null) {
      if (x === y) return tie(a, b)
      return x === null ? 1 : -1
    }
    const c =
      typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y), "en", { sensitivity: "base" })
    return c !== 0 ? c * sign : tie(a, b)
  })
}
