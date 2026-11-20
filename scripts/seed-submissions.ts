// Submission hub seed (filled in by Feature 3).
import type { Db } from "../src/server/db"
import type { SeedIds } from "./seed-data"

export async function wipeSubmissions(_db: Db, _projectIds: string[]) {
  void _db
  void _projectIds
}

export async function seedSubmissions(
  _db: Db,
  _ids: SeedIds,
  _p: { thesisId: string; cleanupId: string },
) {
  void _db
  void _ids
  void _p
}
