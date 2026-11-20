# Ops

Never put secret values in this file. Secrets live only in Vercel env vars and in
`~/.config/webapp-bootstrap/*.env` on the owner's machine.

## Resources

| Resource                         | Name                                                                                                     | Region / plan          | Dashboard                                                            | Feeds env vars                                                                    |
| -------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| GitHub repo                      | `strange-fascinati0n/dueable` (private)                                                                  | Free                   | https://github.com/strange-fascinati0n/dueable                       | —                                                                                 |
| Vercel project                   | `dueable` (team `pul4ng-k4rtily4`)                                                                       | `sin1`, Hobby, Node 24 | https://vercel.com/pul4ng-k4rtily4/dueable                           | all                                                                               |
| Production URL                   | https://dueable.vercel.app                                                                               | —                      | Vercel → Domains                                                     | `BETTER_AUTH_URL` (production)                                                    |
| Neon project                     | `dueable-db` (`still-hill-91859634`), via Vercel Marketplace                                             | AWS Singapore, Free    | Vercel → Storage → dueable-db → Open in Neon                         | `DATABASE_URL`, `DATABASE_URL_UNPOOLED`                                           |
| Neon branch `main` (default)     | endpoint `ep-plain-glade-a1q6e45d`                                                                       |                        |                                                                      | Production (integration-managed)                                                  |
| Neon branch `preview`            | endpoint `ep-bold-shape-a1deooiv`                                                                        |                        |                                                                      | Preview (added by hand)                                                           |
| Neon branch `dev`                | endpoint `ep-soft-rice-a170ljoa`                                                                         |                        |                                                                      | Development + `DEV_DATABASE_ENDPOINT`                                             |
| R2 bucket                        | `dueable-files`                                                                                          | APAC, Free (10 GB)     | Cloudflare → R2                                                      | `S3_*` production                                                                 |
| R2 bucket                        | `dueable-files-dev`                                                                                      | APAC                   | Cloudflare → R2                                                      | `S3_*` preview + development                                                      |
| R2 token `dueable-r2-production` | account-owned, Object Read+Write on `dueable-files` only                                                 |                        | Cloudflare → Manage account → API tokens                             | `S3_ACCESS_KEY_ID` (= token id), `S3_SECRET_ACCESS_KEY` (= sha256 of token value) |
| R2 token `dueable-r2-dev`        | Object Read+Write on `dueable-files-dev` only                                                            |                        | same                                                                 | same, preview + development                                                       |
| Google Cloud project             | `dueable` (`dueable-515314`)                                                                             | —                      | https://console.cloud.google.com/auth/clients?project=dueable-515314 | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (all envs)                             |
| Google OAuth client              | "Dueable web" (Web application), consent screen External, **In production**, scopes openid/email/profile |                        |                                                                      |                                                                                   |

Google OAuth client URIs: origins `http://localhost:3000`, `https://dueable.vercel.app`; redirect URIs
`http://localhost:3000/api/auth/callback/google`, `https://dueable.vercel.app/api/auth/callback/google`.
Previews sign in through production via Better Auth `oAuthProxy`.

R2 CORS: `dueable-files` allows `https://dueable.vercel.app`; `dueable-files-dev` allows
`http://localhost:3000` and `https://dueable-*-pul4ng-k4rtily4.vercel.app` (PUT/GET/HEAD).

Vercel Deployment Protection: Standard (previews need Vercel login; production public).

## Env vars per environment (names only)

| Name                                                                                | Production                   | Preview               | Development             |
| ----------------------------------------------------------------------------------- | ---------------------------- | --------------------- | ----------------------- |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED`                                             | Neon main (integration)      | Neon `preview` branch | Neon `dev` branch       |
| `DEV_DATABASE_ENDPOINT`                                                             | —                            | —                     | ✓                       |
| `BETTER_AUTH_SECRET`                                                                | own value                    | own value             | own value               |
| `BETTER_AUTH_URL`                                                                   | `https://dueable.vercel.app` | — (uses `VERCEL_URL`) | `http://localhost:3000` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                                          | ✓                            | ✓                     | ✓                       |
| `ADMIN_EMAILS`                                                                      | ✓                            | ✓                     | ✓                       |
| `DEV_PASSWORD_LOGIN`                                                                | — (forbidden)                | — (forbidden)         | `true`                  |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | `dueable-files`              | `dueable-files-dev`   | `dueable-files-dev`     |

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
- **Neon Free:** 0.5 GB storage per branch (1 GB project), limited compute hours; compute is 0.25 CU and
  scales to zero. Keep few branches (`main`, `preview`, `dev`).
- **Cloudflare R2:** 10 GB storage, 1 M Class A / 10 M Class B ops per month free. App refuses uploads at
  8 GB total (`fileSize` sum).
- **GitHub Actions:** 2,000 min/month for private repos; CI is ~3 min per push.
- **Google Cloud:** sign-in (openid/email/profile) is free. Billing account is "Paid" since 2026-11-20 (accidental
  upgrade); no billable services are used. Recommended: a $1 budget alert.

## Deploy, rollback, launch

Filled in Phase 7.
