import { attachDatabasePool } from "@vercel/functions"
import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"
import { env } from "@/env"
import * as schema from "./schema"

const globalForDb = globalThis as unknown as { pgPool?: Pool }

const pool =
  globalForDb.pgPool ??
  new Pool({
    connectionString: env.DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 10_000,
    // pg waits forever by default; a suspended or unreachable Neon should fail fast ("can't reach" screen).
    connectionTimeoutMillis: 8_000,
  })

if (process.env.NODE_ENV !== "production") globalForDb.pgPool = pool
attachDatabasePool(pool)

export const db = drizzle(pool, { schema, casing: "snake_case" })
export type Db = typeof db
export { schema }
