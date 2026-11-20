// Feature seed data. Each MVP feature extends seedFeatures().
import type { Db } from "../src/server/db"

export type SeedIds = Record<"ADMIN" | "STAFF" | "MEMBER2" | "ADVISER" | "NEW", string>

export async function seedFeatures(_db: Db, _ids: SeedIds): Promise<void> {
  void _db
  void _ids
}
