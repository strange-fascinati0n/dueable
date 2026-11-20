import { sql } from "drizzle-orm"
import { db } from "@/server/db"
import { storageHealthy } from "@/server/storage"

export const dynamic = "force-dynamic"

export async function GET() {
  const [dbOk, storage] = await Promise.all([
    db
      .execute(sql`select 1`)
      .then(() => true)
      .catch(() => false),
    storageHealthy(),
  ])
  const ok = dbOk && storage
  return Response.json(
    { ok, db: dbOk, storage },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  )
}
