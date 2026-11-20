import { existsSync } from "node:fs"

/** Load .env.local then .env (Node built-in). Existing process.env values win. */
export function loadLocalEnv() {
  for (const file of [".env.local", ".env"]) {
    if (existsSync(file)) process.loadEnvFile(file)
  }
}
