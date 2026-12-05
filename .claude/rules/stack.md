---
paths:
  - "src/**"
  - "*.config.*"
  - "next.config.ts"
  - "package.json"
---

# Stack rules

Docs first: check the installed version's docs (`node_modules/next/dist/docs/`, next-devtools
`nextjs_docs`, library docs in `node_modules/<pkg>`), not memory.

## Traps hit (add every new one here)

- Next.js 16 uses `src/proxy.ts` (export `proxy`), not `middleware.ts`. Proxy does optimistic redirects only.
- Next.js 16.4 `create-next-app` enables `cacheComponents` + `partialPrefetching`. We turned both off:
  every page is signed-in, per-user data, so pages render per request. Don't use `"use cache"`.
- Tailwind v4 is configured in CSS (`@import "tailwindcss"`, `@theme`), no `tailwind.config.js`. Here it
  runs through the `@tailwindcss/turbopack` loader in `next.config.ts` (no PostCSS config).
- `LayoutProps`/`PageProps` globals come from `next typegen`; `pnpm typecheck` runs it first.
- shadcn here uses the Radix base (`radix-ui` package) and the `cn` package from shadcn (not clsx +
  tailwind-merge). Components in `src/components/ui/` are generated: re-add with the CLI, don't hand-edit
  unless needed.
- pnpm 12 blocks dependency build scripts; allow them in `pnpm-workspace.yaml` (`allowBuilds`).
- Zod 4: `z.email()`, `z.url()`, `z.uuid()` are top-level; `.error.issues` not `.errors`.
- shadcn button/input were made taller on touch screens (`pointer-coarse:h-11`) for 44 px targets; re-apply after re-adding them with the CLI.
- `pg` warns about `sslmode=require` semantics changing; harmless with Neon URLs (TLS still on).
- Node 24 `process.loadEnvFile` loads `.env.local` in scripts (`scripts/load-env.ts`); `@next/env` is not a direct dependency.
- Raw `sql` timestamps from pg come back as strings like `2026-11-18 00:59:00+00` that `new Date()` can't parse; return epoch ms (`extract(epoch …)*1000`) instead.
- Raw `sql` subqueries: Drizzle may print outer columns unqualified (`"id"`), silently matching the inner table. Write correlated subqueries with explicit aliases (`… from task t where t.assignee_id = "user"."id"`).
- Don't use dynamic `await import()` of server modules inside `"use server"` files: in Turbopack dev it caused an endless Fast Refresh rebuild + full-reload loop. Use static imports.
- Next 16 `cookies.set(name, "", { maxAge: 0 })` serializes without `Max-Age`, and Better Auth's `signOut({ asResponse: true })` Set-Cookie headers also lack it, so the cookie survives as an empty value. Delete cookies with `expires: new Date(0)`.
- The desktop built-in browser pane refuses `localhost`; `127.0.0.1` loads but needs `allowedDevOrigins: ["127.0.0.1"]` (hydration) and `http://127.0.0.1:3000` in Better Auth `trustedOrigins` (sign-in/out). Add both only for a look check, then revert.
- Stopping a background `pnpm dev` on Windows can leave the `next dev` child alive ("Another next dev server is already running"); end it with `taskkill /PID <pid> /F /T` (the PID is in that message).
- The demo is off locally; for a look check start `DEMO_ENABLED=true pnpm dev` (process env wins over `.env.local`, no file edit).
- Python heredocs through Git Bash write `\n` inside string literals as real newlines (broke TS strings and regexes twice). Write escapes with the Edit tool, or build them with `chr(10)`/`String.fromCharCode(10)`.
