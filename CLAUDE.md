# Dueable

One calm, fast workspace where a project leader assigns tasks, collects deliverables and sees progress
(student thesis groups, school orgs, small NGOs). Free contest prototype: every service stays on a free tier.
Next.js 16 · Better Auth (Google) · Drizzle + Neon Postgres · Cloudflare R2 · Vercel (`sin1`).

Docs index (read only what the task needs, Grep first): `docs/plan.md` (brief, privacy, roadmap, MVP spec,
progress), `docs/decisions.md`, `docs/ops.md` (resources, deploy, rotate, limits). @AGENTS.md

## Commands

- `pnpm dev` · `pnpm typecheck` · `pnpm test` · `pnpm check` (lint+types+tests) · `pnpm verify` (check+build)
- `pnpm db:generate` → read SQL → `pnpm db:migrate`; `pnpm db:seed`; `pnpm db:studio`. `db:migrate` and
  `db:seed` refuse any database but `dev`; Vercel's build runs `db:migrate:deploy`.
- `pnpm env:check` prints which env vars are set/missing (never values).

## Folders

- `src/app/` routes and layouts only; thin
- `src/components/ui/` shadcn (generated) · `src/components/` shared shell, nav, theme, pills, empty states
- `src/features/<x>/` `components/`, `actions.ts`, `queries.ts`, `schema.ts` (Zod), `service.ts` (pure rules), `*.test.ts`
- `src/server/` `auth.ts`, `permissions.ts`, `authz.ts`, `storage.ts`, `db/` (schema/, index.ts)
- `src/lib/` `format.ts`, `utils.ts` · `src/env.ts` validated env
- `drizzle/` generated migrations (never edit applied ones) · `scripts/` env check, dev-DB guard, seed

## Code rules

- Pure business logic in `features/<x>/service.ts`; actions/routes stay thin.
- `requirePermission()` (or `requireProjectRole()` + `can()`) on every protected page, action and route
  handler; add new actions to `src/server/permissions.ts` and its test. Project-scoped checks via
  `project_member`. Non-members get 404. UI hides what `can()` denies; the server enforces.
- Zod at every boundary (form, action input, route params, env).
- Money integer centavos; time stored UTC, shown Asia/Manila; task due dates are Manila calendar days (`date`).
- UUID keys; human codes are locked columns (task `number`, `inviteCode`). Archive, don't delete.
- No Vercel-only APIs beyond `attachDatabasePool`. No new dependency without a one-line reason.
- Migrations additive only; never edit applied ones; never `drizzle-kit push`.
- Privacy: emails only to Leaders/Advisers of a shared project; submission files, reviews and review
  activity only to submitter + Leaders + Advisers; no personal data (names, emails, file names, comments)
  in logs or error messages, log IDs only. Stay on free tiers.

## UI rules

- Colours/fonts as tokens in `globals.css` only; shadcn first; loading/empty/error states everywhere.
- Status = icon + text (never colour alone). Native date/time/file/share controls.
- Works at 390 px and desktop, light and dark; touch targets ≥44 px (look check covers it; owner rechecks
  on production/preview).

## Work rhythm

- Plan against the real code first: read the files the prompt names and every component of the changed screens. The plan covers: slices; per changed screen, now → after (no doubled controls); the case table (text and controls per role and record kind); the ripple (other places that show, email, export or reset the same data); where prompt and code disagree. One approval, then build straight through.
- Local branch (`feat/<slug>`, `fix/<slug>`), never pushed (see Ship).
- Run commands that ask permission (`pnpm add`) right after approval, while I'm at the keyboard.
- Per slice: `pnpm check` (lint, types, unit tests), then commit.
- Read each needed file once, Grep/Glob first; trim long output (`| tail -n 40`); summarize, don't paste files or diffs to me.
- When screens change: one look check per changed screen on localhost at 390 px and desktop (dark mode if colours change), with the case table's roles and record kinds. Fix doubled/missing controls, overflow, cut-off text, wrong wording. No saved screenshots; skip for logic-only work. Page errors come from next-devtools `get_errors`.
- Failing check: fix the cause, re-run only that check. After 3 different failed fixes, stop and tell me.
- End: one docs commit (one line in `docs/plan.md`: what shipped, migration, owner to-dos; decisions only for choices I'd care about; other docs only where facts changed). Stop the dev server (it shares `.next`), run `pnpm verify` once, ship.
- After compaction: re-read `docs/plan.md` and continue from the first unfinished slice.

## Tests (unit only)

- Pure functions where mistakes are costly: money/totals, permissions, status rules and ID codes, Asia/Manila date boundaries, upload validation, which text/control shows per case.
- No browser, database or network; mock external services. No tests of screens, styling or pass-through code. No e2e, screenshot scripts or DB test setups unless I ask.

## Ship (until launch: straight to production)

I test on production (https://dueable.vercel.app); test data is wiped before launch. The `git push` prompt is my OK.

Production path (default):

1. After `pnpm verify` passes and all is committed: `git push origin HEAD:main` (fast-forward). If rejected: `git rebase origin/main`, `pnpm check`, push again.
2. Poll `vercel ls --prod 2>&1` every 20 s (max 10 min) for that commit's deployment; don't wait for CI. Then `curl` production `/api/health` and the feature's main route.
3. `git switch main && git pull --ff-only && git branch -d <branch>`.
4. Report what shipped and a short checklist of production URLs (phone and dark mode included; never localhost unless dev-only tooling). Last line: "Safe to close" (or what's still running).

Failed build: production keeps the old deployment; fix and push again. Broken production: `vercel rollback` (asks), then fix forward.

Preview path: only if I say "preview first" or the plan flags a data-changing migration, auth, money/prices/payments, env vars or infra. Push the branch, wait for its preview, `vercel curl <url>/api/health`, send link + checklist, stop. On "merge": steps 1–4, then delete the remote branch and its Neon preview branch.

Never touch production data (my own testing is mine). No other push, merge or deploy.

## Don't touch

Applied `drizzle/` files · `.env*` (never read; only `.env.example`) · `pnpm-lock.yaml` by hand.
