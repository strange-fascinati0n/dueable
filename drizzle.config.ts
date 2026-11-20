import { loadLocalEnv } from "./scripts/load-env"
import { defineConfig } from "drizzle-kit"

loadLocalEnv()

// Migrations use the direct (unpooled) connection.
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema/index.ts",
  out: "./drizzle",
  casing: "snake_case",
  dbCredentials: { url: url ?? "" },
  strict: true,
  verbose: false,
})
