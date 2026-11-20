import { createEnv } from "@t3-oss/env-nextjs"
import { z } from "zod"
import { refineEnv, serverShape } from "./env.schema"

export const env = createEnv({
  server: serverShape,
  client: {},
  experimental__runtimeEnv: {},
  emptyStringAsUndefined: true,
  skipValidation: Boolean(process.env.SKIP_ENV_VALIDATION),
  createFinalSchema: (shape) => refineEnv(z.object(shape)),
  onValidationError: (issues) => {
    const names = issues.map((i) => i.path?.map(String).join(".") ?? "?").join(", ")
    throw new Error(`Invalid environment variables: ${names}. Run \`pnpm env:check\`.`)
  },
})
