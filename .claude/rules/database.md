---
paths:
  - "src/server/db/**"
  - "drizzle/**"
  - "**/queries.ts"
  - "drizzle.config.ts"
---

# Database rules

- Change schema in `src/server/db/schema/*` → `pnpm db:generate` → **read the generated SQL** → confirm
  it is additive (new tables/columns/indexes; new NOT NULL columns have defaults) → `pnpm db:migrate`
  (dev branch only; the script refuses anything else).
- Production migrates only via the Vercel build (`pnpm db:migrate:deploy && pnpm build`). Never run it
  locally. Never `drizzle-kit push`. Never edit an applied migration file.
- Backfills / data-changing migrations take the preview path (see CLAUDE.md "Ship").
- Non-additive change (drop/rename/type change) → stop and propose expand-then-contract.
- Naming: tables singular snake_case (`task_comment`), columns camelCase in TS mapped to snake_case in SQL
  (drizzle `casing: "snake_case"`). UUID primary keys (`defaultRandom()`), `createdAt`/`updatedAt`
  timestamptz on every table. Archive with `archivedAt`/`removedAt`; don't delete rows.
- Queries live in `features/<x>/queries.ts`; always scope by `projectId` and filter `archivedAt is null`
  unless showing archives.
