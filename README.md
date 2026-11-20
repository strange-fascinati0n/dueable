# Dueable

Group projects, done together. One calm, fast workspace where a project leader assigns tasks, collects
deliverables and sees progress — for student thesis groups, school orgs, small NGOs and grant-funded teams.
Free contest prototype; every service runs on a free tier.

Production: https://dueable.vercel.app

## Setup (local)

1. Node 24 (`.nvmrc`) and pnpm (`corepack enable`).
2. `pnpm install`
3. `vercel link` then `vercel env pull .env.local --environment=development` (dev database branch, dev bucket,
   dev Google client settings). `pnpm env:check` lists anything missing.
4. `pnpm db:migrate` then `pnpm db:seed` (both refuse any database except the Neon `dev` branch).
5. `pnpm dev` → http://localhost:3000 (dev sign-in with the seeded `SEED_*` users from `.env.local`).

## Scripts

| Script                      | What                                               |
| --------------------------- | -------------------------------------------------- |
| `dev`, `build`, `start`     | Next.js                                            |
| `lint`, `typecheck`, `test` | ESLint, `tsc`, Vitest (unit only)                  |
| `check` / `verify`          | lint+types+tests / check+build                     |
| `db:generate`               | create a SQL migration from `src/server/db/schema` |
| `db:migrate`                | apply migrations to the **dev** branch only        |
| `db:migrate:deploy`         | used by the Vercel build only                      |
| `db:seed`                   | dev test data (dev branch only)                    |
| `db:studio`                 | Drizzle Studio on the dev branch                   |
| `env:check`                 | which env vars are set/missing (never values)      |

## Architecture

- **Next.js 16** App Router (TypeScript strict), Tailwind v4, shadcn/ui (Radix), next-themes, Sonner, Lucide.
- **Auth:** Better Auth with Google (redirect flow), admin plugin (ban/unban), sessions in Postgres;
  dev-only email+password for seeded users.
- **Data:** Drizzle ORM + `pg` on Neon Postgres (Singapore), pool attached with `attachDatabasePool`.
- **Files:** Cloudflare R2 (private buckets) via S3 presigned PUT/GET (5 minutes).
- **Layout:** `src/app` (routes, thin) · `src/features/<feature>` (components, actions, queries, Zod
  schemas, pure `service.ts` rules + tests) · `src/server` (auth, permissions, authz, storage, db) ·
  `src/lib` (formats, utils) · `drizzle/` migrations · `scripts/` (env check, dev-DB guard, seed).
- **Access:** `src/server/permissions.ts` maps project role → actions; every protected page, action and
  route handler calls `requirePermission()`.

## Deploy

Push to `main` → Vercel builds in `sin1`, runs `pnpm db:migrate:deploy` (production database) and then
`pnpm build`. Previews get their own Neon branch. Details, rollback and key rotation: `docs/ops.md`.

Docs: `docs/plan.md` (spec + progress), `docs/decisions.md`, `docs/ops.md`.
