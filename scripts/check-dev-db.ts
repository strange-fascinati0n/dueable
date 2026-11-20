import { loadLocalEnv } from "./load-env"
import { assertDevDb } from "./assert-dev-db"

loadLocalEnv()
assertDevDb()
console.log("✔ dev database confirmed")
