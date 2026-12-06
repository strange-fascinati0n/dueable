# Ops

Never put secret values in this file. Secrets live only in Vercel env vars and in
`~/.config/webapp-bootstrap/*.env` on the owner's machine.

## Resources

| Resource                         | Name                                                                                                                                                                                          | Region / plan          | Dashboard                                                            | Feeds env vars                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| GitHub repo                      | `strange-fascinati0n/dueable` (private)                                                                                                                                                       | Free                   | https://github.com/strange-fascinati0n/dueable                       | —                                                                                 |
| Vercel project                   | `dueable` (team `pul4ng-k4rtily4`)                                                                                                                                                            | `sin1`, Hobby, Node 24 | https://vercel.com/pul4ng-k4rtily4/dueable                           | all                                                                               |
| Production URL                   | https://dueable.vercel.app                                                                                                                                                                    | —                      | Vercel → Domains                                                     | `BETTER_AUTH_URL` (production)                                                    |
| Neon project                     | `dueable-db` (`still-hill-91859634`), via Vercel Marketplace                                                                                                                                  | AWS Singapore, Free    | Vercel → Storage → dueable-db → Open in Neon                         | `DATABASE_URL`, `DATABASE_URL_UNPOOLED`                                           |
| Neon branch `main` (default)     | endpoint `ep-plain-glade-a1q6e45d`                                                                                                                                                            |                        |                                                                      | Production (integration-managed)                                                  |
| Neon branch `preview`            | endpoint `ep-bold-shape-a1deooiv`                                                                                                                                                             |                        |                                                                      | Preview (added by hand)                                                           |
| Neon branch `dev`                | endpoint `ep-soft-rice-a170ljoa`                                                                                                                                                              |                        |                                                                      | Development + `DEV_DATABASE_ENDPOINT`                                             |
| R2 bucket                        | `dueable-files`                                                                                                                                                                               | APAC, Free (10 GB)     | Cloudflare → R2                                                      | `S3_*` production                                                                 |
| R2 bucket                        | `dueable-files-dev`                                                                                                                                                                           | APAC                   | Cloudflare → R2                                                      | `S3_*` preview + development                                                      |
| R2 token `dueable-r2-production` | account-owned, Object Read+Write on `dueable-files` only                                                                                                                                      |                        | Cloudflare → Manage account → API tokens                             | `S3_ACCESS_KEY_ID` (= token id), `S3_SECRET_ACCESS_KEY` (= sha256 of token value) |
| R2 token `dueable-r2-dev`        | Object Read+Write on `dueable-files-dev` only                                                                                                                                                 |                        | same                                                                 | same, preview + development                                                       |
| R2 bucket                        | `dueable-backups` (private; lifecycle rule `expire-28-days`: objects deleted after 28 days)                                                                                                   | APAC                   | Cloudflare → R2                                                      | — (GitHub secrets `BACKUP_R2_*`)                                                  |
| R2 token `dueable-r2-backups`    | account-owned, Object Read+Write on `dueable-backups` only                                                                                                                                    |                        | Cloudflare → Manage account → API tokens                             | `BACKUP_R2_ACCESS_KEY_ID` (= token id), `BACKUP_R2_SECRET_ACCESS_KEY` (= sha256)  |
| GitHub Actions secrets           | `BACKUP_DATABASE_URL` (production **direct** URL), `BACKUP_R2_ACCESS_KEY_ID`, `BACKUP_R2_SECRET_ACCESS_KEY`, `BACKUP_R2_ENDPOINT`, `BACKUP_PASSPHRASE` (also in the owner's password manager) | —                      | GitHub → repo → Settings → Secrets and variables → Actions           | `backup.yml`, `restore-drill.yml`                                                 |
| Google Cloud project             | `dueable` (`dueable-515314`)                                                                                                                                                                  | —                      | https://console.cloud.google.com/auth/clients?project=dueable-515314 | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (all envs)                             |
| Google OAuth client              | "Dueable web" (Web application), consent screen External, **In production**, scopes openid/email/profile                                                                                      |                        |                                                                      |                                                                                   |

Google OAuth client URIs: origins `http://localhost:3000`, `https://dueable.vercel.app`; redirect URIs
`http://localhost:3000/api/auth/callback/google`, `https://dueable.vercel.app/api/auth/callback/google`.
Previews sign in through production via Better Auth `oAuthProxy`.

R2 CORS: `dueable-files` allows `https://dueable.vercel.app`; `dueable-files-dev` allows
`http://localhost:3000` and `https://dueable-*-pul4ng-k4rtily4.vercel.app` (PUT/GET/HEAD).

Vercel Deployment Protection: Standard (previews need Vercel login; production public).

## Env vars per environment (names only)

| Name                                                                                | Production                         | Preview               | Development                                                  |
| ----------------------------------------------------------------------------------- | ---------------------------------- | --------------------- | ------------------------------------------------------------ |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED`                                             | Neon main (integration)            | Neon `preview` branch | Neon `dev` branch                                            |
| `DEV_DATABASE_ENDPOINT`                                                             | —                                  | —                     | ✓                                                            |
| `BETTER_AUTH_SECRET`                                                                | own value                          | own value             | own value                                                    |
| `BETTER_AUTH_URL`                                                                   | `https://dueable.vercel.app`       | — (uses `VERCEL_URL`) | `http://localhost:3000`                                      |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                                          | ✓                                  | ✓                     | ✓                                                            |
| `ADMIN_EMAILS`                                                                      | ✓                                  | ✓                     | ✓                                                            |
| `DEV_PASSWORD_LOGIN`                                                                | — (forbidden)                      | — (forbidden)         | `true`                                                       |
| `DEMO_ENABLED`                                                                      | `true`                             | `true`                | `true` (Vercel); add to `.env.local` to see the demo locally |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_TOKEN` (optional; Ask Dueable)              | ✓                                  | ✓                     | optional (hidden when missing)                               |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | `dueable-files`                    | `dueable-files-dev`   | `dueable-files-dev`                                          |
| `READ_ONLY` (optional; `1` = Read-only mode)                                        | unset (on only during maintenance) | unset                 | unset                                                        |

## Add or remove an admin

1. Vercel → dueable → Settings → Environment Variables → `ADMIN_EMAILS` (Production) → edit: comma-separated
   list, first address is the Privacy Notice contact. Or: `vercel env rm ADMIN_EMAILS production` then
   `vercel env add ADMIN_EMAILS production`.
2. Redeploy (Deployments → ⋯ → Redeploy, or the next push).
3. The person signs out and in again; the role is re-applied on every sign-in.

## Rotate keys (secret-free commands; values are piped, never printed)

Load bootstrap creds inside the command: `set -a; . ~/.config/webapp-bootstrap/cloudflare.env; set +a`.

- **R2 token:** `PUT https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/tokens/<token-id>/value`
  returns a new value; `S3_SECRET_ACCESS_KEY` = sha256(hex) of it; pipe into
  `vercel env add S3_SECRET_ACCESS_KEY <env> --force`. Key id stays the same. Redeploy.
- **Google client secret:** Google Cloud → Clients → Dueable web → Add secret; paste into
  `~/.config/webapp-bootstrap/dueable-google.env`; pipe into `vercel env add GOOGLE_CLIENT_SECRET <env> --force`
  for all three envs; redeploy; then disable the old secret in Google.
- **Better Auth secret:** `node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))" | vercel env add BETTER_AUTH_SECRET production --force`; redeploy (signs everyone out).
- **Neon password:** Vercel → Storage → dueable-db → Rotate Secrets (production vars update automatically);
  then rebuild preview/dev URLs from the new password (swap the endpoint id as in the table above).

## Free-tier watch list

- **Vercel Hobby:** non-commercial use only; 100 GB-hrs functions / bandwidth limits; check Usage monthly.
  Chat polling (decision 65) is the biggest invocation source: ~12 requests/min per open, visible chat;
  if invocations near the limit, raise `POLL_MS` in `src/features/chat/service.ts`.
- **Neon Free:** 0.5 GB storage per branch (1 GB project), limited compute hours; compute is 0.25 CU and
  scales to zero. Keep few branches (`main`, `preview`, `dev`).
- **Cloudflare R2:** 10 GB storage, 1 M Class A / 10 M Class B ops per month free. App refuses uploads at
  8 GB total (`fileSize` sum).
- **Cloudflare Workers AI:** 10,000 neurons/day free (resets 00:00 UTC); the app stops itself at 8,500
  (`assistant_daily`). Never add a payment method for Workers AI.
- **GitHub Actions:** 2,000 min/month for private repos; CI is ~3 min per push; the weekly backup ~1 min
  (≈ 4–5 min/month); a restore drill ~2 min each time it is run.
- **R2 backups:** 4 weekly dumps of ~40 KB each today (grows with the database, ≤ 0.5 GB per branch on Neon Free),
  far under 10 GB. Uploaded files are not copied: a second copy would use most of the free 10 GB.
- **Google Cloud:** sign-in (openid/email/profile) is free. Billing account is "Paid" since 2026-11-20 (accidental
  upgrade); no billable services are used. Recommended: a $1 budget alert.

## Deploy (see CLAUDE.md "Ship")

- **Default until launch: straight to production.** `pnpm verify` → `git push origin HEAD:main` → Vercel builds
  in `sin1`, running `pnpm db:migrate:deploy && pnpm build` (production migrates during the build). Poll
  `vercel ls --prod`, then `curl https://dueable.vercel.app/api/health`.
- **Preview path** (on request, or for data-changing migrations, auth, money, env vars, infra): push the branch;
  the preview build migrates the shared Neon `preview` branch; check with `vercel curl <url>/api/health`.
- CI (GitHub Actions) runs lint, typecheck, tests and build with `SKIP_ENV_VALIDATION=1`; deploys don't wait.

## Roll back

Vercel → Deployments → previous production deployment → **Instant Rollback** (or `vercel rollback`). Old code
keeps working on the newer schema because migrations are additive only. Then fix forward.

## Turn the shared demo off / on

1. Off: `vercel env rm DEMO_ENABLED production` (and `preview` if wanted), then redeploy. The "Try the demo"
   button disappears, the demo endpoint answers "The demo is closed right now." and open demo sessions are
   signed out on their next page load.
2. On: `printf true | vercel env add DEMO_ENABLED production`, then redeploy.
3. The demo data rebuilds itself on the first demo sign-in of each Manila day (no cron). After a production wipe it
   is recreated on the next demo sign-in.

## Google Calendar (optional, per Leader)

- Scope `https://www.googleapis.com/auth/calendar.events` (sensitive) is requested only when a Leader clicks
  "Connect Google Calendar"; normal sign-in stays openid/email/profile.
- Google Cloud (same project and OAuth client): Calendar API enabled; scope listed under Google Auth Platform →
  Data access. Redirect URI unchanged (`/api/auth/callback/google`).
- Status: **unverified** — connecting Leaders see Google's warning (Advanced → continue) and at most 100 users can
  grant it. Verification (free, days–weeks) is still to start.
- Revoke: the Leader clicks Disconnect on `/account` (revokes at Google, clears tokens), or removes Dueable at
  https://myaccount.google.com/connections. Deleting the account also revokes it.
- Logs: `[google-calendar] failed <op> <meetingId> <status>` only; tokens never logged.

## Ask Dueable (Cloudflare Workers AI)

- Turn off: remove `CLOUDFLARE_ACCOUNT_ID` or `CLOUDFLARE_AI_TOKEN` in Vercel (Production/Preview) and redeploy;
  the bubble, the "Ask AI" nav item, `/p/[id]/ask` and the command items disappear. Turn on: add both and redeploy.
- Estimate per question (decision 88): ≈3,850 input tokens (40 tasks, 20 decisions, 2 × 800-char minutes, 6
  saved turns) + 200 output ≈ 106 neurons for a full project; seeded projects ≈ 70. ≈ 80 questions/day app-wide
  under the 8,500 stop.
- History: `assistant_message` (per person per project). Old rows (90+ days) are deleted lazily: the person's own
  on opening, app-wide after the UTC day's first question. Nothing to do by hand.
- Token: Cloudflare dashboard → My Profile → API Tokens → Create Token → "Workers AI" template (Workers AI Read +
  Edit), scoped to the one account. Account ID: dashboard → Workers & Pages → right column.
- Rotate: create a new token, `vercel env rm CLOUDFLARE_AI_TOKEN production` then `vercel env add CLOUDFLARE_AI_TOKEN
production` (paste when asked; same for preview), redeploy, then delete the old token in Cloudflare.
- Watch usage: Cloudflare dashboard → AI → Workers AI (neurons per day); the app's own counter is the
  `assistant_daily` table (questions, neurons per UTC day). Hitting 8,500 shows "resting until tomorrow".
- Logs: `[assistant] model call failed <status> <cf-ray> <Cloudflare error codes>` only; no questions, answers or
  tokens. Env values are trimmed (a pasted space or newline used to break the API URL: HTTP 404).
- Previews: sign-in works on both the deployment address and the branch address (`VERCEL_BRANCH_URL`).
- Co-pilot (same token): neuron estimate per call ≈ risk brief 55 (≈1,200 in + 300 out tokens), meeting
  extract up to ≈160 (10,000-char notes ≈ 3,500 in + 900 out), report draft ≈ 85 (≈1,500 in + 600 out). Per
  busy project per day at the caps: 4 × 55 + 10 × 160 + 5 × 85 ≈ 2,250 worst case; typical ≈ 200 (one
  brief, one extract, one draft). All of it counts toward the same 8,500/day stop (`assistant_daily.neurons`,
  `copilot_calls`; per project in `copilot_usage`). Logs: `[copilot] … fell back …` + project/meeting id only.

## Account deletion

Self-service at `/account` → Delete my account. One transaction: name → "Deleted user", email →
`deleted-<id>@deleted.invalid`, photo removed, sessions and Google link deleted, memberships ended, open tasks
unassigned; comments, submissions, files (R2 untouched) and reviews stay. Logs only `[account] deleted <id>`.
Refused while the person is the only Leader of an active project. Nothing to do by hand. Ask Dueable usage counts (`assistant_usage`) and saved history (`assistant_message`) are deleted too, and so are privacy settings (`user_preference`) and the download log (`export_log`).

## Privacy settings and exports

- `user_preference` (one row per person who changed a setting) and `export_log` (one row per download start,
  5 per person per Manila day). Nothing runs on the server for ZIPs: no Vercel time or bandwidth beyond small
  JSON pages; files go from R2 to the browser (R2 egress is free). Nothing to do by hand.
- Logs: none with names or file names; export failures show only in the person's browser.

## Profile photos

Stored in the existing private R2 bucket under `avatars/<uuid>.webp` (or `.jpg`), ≤ 300 KB each, next to
`submissions/`. Changing or removing a photo keeps the old object (orphans); to clean up later, delete
`avatars/` keys not referenced by any `user.avatar_key`. Account deletion clears the reference. Logs only
`[profile] photo updated <user id>`.

## At launch (before contest judging)

1. Wipe production test data (owner decision: a reviewed one-off on the production branch, or reset the Neon
   `main` branch) and empty the `dueable-files` bucket.
2. Switch the default ship path to **preview first** in CLAUDE.md.
3. Check the Privacy Notice against RA 10173.

## Dev database and seed

- `pnpm db:migrate` / `pnpm db:seed` only run against the Neon `dev` branch (guard: `DEV_DATABASE_ENDPOINT`).
- The seed creates 5 test users (passwords in `.env.local` as `SEED_*`), 4 projects, tasks in every state and
  deliverables with real sample files (PDF, PNG, DOCX) in `dueable-files-dev`. The local dev sign-in card lists
  the seeded users as one-click buttons.
- It also builds the shared demo (same code as "Try the demo") and one already-deleted account with a done task
  and a comment in Thesis Group 3 (shown as "Deleted user").

## Backups and restore

**What:** `.github/workflows/backup.yml` dumps the production database every **Sunday 02:00 Manila**
(`0 18 * * 6` UTC; also "Run workflow" by hand) with `pg_dump` 18 over the **direct** (unpooled) URL, custom
format, schema `neon_auth` left out (Neon-managed, unused, owned by another role). The dump is encrypted with
`gpg --symmetric` AES256 (`BACKUP_PASSPHRASE`) and uploaded as `dueable-<YYYY-MM-DD>.dump.gpg` to the private
R2 bucket `dueable-backups`; a lifecycle rule deletes objects after 28 days (4 weekly copies). Production is
only read. No dump, URL or passphrase is printed (only the file name and size).

**Not backed up:** uploaded files in `dueable-files` (stored once; a copy would use most of R2's free 10 GB).
A restored database may point to a file that was deleted later; R2 objects are never deleted by the app.

**Why weekly dumps matter:** Neon Free keeps only **6 hours** of its own restore history (point-in-time
restore) and at most 10 branches. A mistake found the next day can only be undone from these dumps.

**Failure email:** GitHub emails the person who last changed the `schedule` line when a scheduled run fails,
if github.com → (photo) → Settings → Notifications → System → **Actions** has Email ticked and "Only notify
for failed workflows" on.

**Check a backup (restore drill, ~2 min, safe):**

1. Owner or Claude: Neon → dueable-db → Branches → New branch `restore-test` from `main` (or Neon MCP
   `create_branch`). Copy its compute endpoint id (`ep-…`) from the branch page.
2. GitHub → Actions → **Restore drill** → Run workflow → endpoint = that `ep-…` (or `gh workflow run
restore-drill.yml -f endpoint=ep-…`). It refuses the main, preview and dev endpoints.
3. It downloads the newest backup, decrypts it, runs `pg_restore --clean --if-exists --no-owner --no-acl
--single-transaction --exit-on-error` into that branch and prints a table of row counts (user, project,
   task, submission_version, meeting, chat_message) against production. ✗ only means "differs": expected if
   people changed data after the backup.
4. Delete the `restore-test` branch (keeps us under 10 branches).

First drill: 2026-12-06, all 6 tables ✓, ~3 min from start to table (backup 54 s, restore job 1 m 52 s).

**Restore for real (production is broken or data was lost):**

1. Owner: turn **Read-only on** (see "If Dueable is down") so nothing new is written during the switch.
2. Claude or owner: restore the chosen backup into a **new Neon branch** (`restored-<date>`), never straight
   into `main`. The drill (steps 1–3 above) restores the newest file; for an older one, restore by
   hand: download the object from Cloudflare → R2 → `dueable-backups`, then
   `gpg --decrypt dueable-<date>.dump.gpg > d.dump` (passphrase from the password manager) and
   `pg_restore --clean --if-exists --no-owner --no-acl --single-transaction -d "<restored branch direct URL>" d.dump`
   (PostgreSQL 18 client tools).
3. Check counts (drill table) and open a few pages against the branch if needed.
4. Owner switches production to it, one of:
   - **Restore `main` from the restored branch** (preferred: keeps every URL and Vercel's integration-managed
     env vars): Neon → dueable-db → Branches → `main` → **Restore** → source **another branch** →
     `restored-<date>`, its latest state → Restore. Neon keeps the old state as a `main_old_…` branch.
   - Or point Vercel Production `DATABASE_URL` / `DATABASE_URL_UNPOOLED` at the restored branch's pooled and
     direct URLs (integration-managed: the integration may overwrite them later, so move back to `main` soon).
5. Redeploy production (Deployments → ⋯ → Redeploy), check `/api/health`, then **Read-only off**.
6. Delete leftover branches (`restored-<date>`, `main_old_…`) once all is well.

## If Dueable is down

**Who notices:** the owner, users ("Dueable can't reach its database right now…" screen), or the optional
UptimeRobot monitor. `/api/health` returns `{ ok, db, storage }` (503 when either is down).

1. **Look first:** https://www.vercel-status.com, https://neonstatus.com, https://www.cloudflarestatus.com;
   Neon → dueable-db → Monitoring/usage (compute hours, storage quota), Vercel → Usage.
2. **Read-only on** (pauses every change; reads keep working; banner on every signed-in page: "Read-only for
   maintenance. You can look around; changes are paused."):
   - Dashboard: Vercel → dueable → Settings → Environment Variables → Add → Key `READ_ONLY`, Value `1`,
     Environment Production → Save → Deployments → latest production → ⋯ → Redeploy.
   - CLI: `printf 1 | vercel env add READ_ONLY production` then `vercel redeploy dueable.vercel.app`.
   - What it does: every write action (`WRITE_ACTIONS`: tasks, uploads, chat, meetings, reports, co-pilot, …),
     Ask Dueable, create/join project, profile, privacy settings, account delete, admin and Google Calendar
     disconnect answer "Dueable is read-only for a short while. You can look, but changes are paused."
     Background writes (due reminders, mark-as-read, the daily risk brief, the demo's daily rebuild) are skipped.
     Sign-in, sign-out, consent and downloads still work.
3. **Fix or restore** (see "Backups and restore"). If Neon hit a Free limit, it resumes at the next monthly
   reset or after usage is reduced.
4. **Read-only off:** `vercel env rm READ_ONLY production` (or delete it in the dashboard), redeploy. The banner
   disappears on the next page load; that is how users learn it is over.

**UptimeRobot (optional, owner):** uptimerobot.com → sign up (free) → Add New Monitor → HTTP(s) → URL
`https://dueable.vercel.app/api/health`, interval 5 minutes → Create. Status pages → Add status page → pick
the monitor → copy its public URL; send it to Claude to link from the down screen and `/security`.

## Later (via Ops prompts)

Custom domain; Vercel Pro only if Dueable becomes commercial (Hobby is non-commercial);
Neon compute/storage limits; pruning preview data; Google sensitive-scope verification for `calendar.events`;
moving off Vercel if ever needed.
