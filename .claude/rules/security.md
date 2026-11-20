---
paths:
  - "src/server/**"
  - "src/app/api/**"
  - "**/actions.ts"
  - "src/proxy.ts"
---

# Security rules

- Every server action / route handler / protected page: `requireUser()` (consent included), then
  `requirePermission(projectId, "<feature>.<action>")` or `requireProjectRole()` + ownership rules from
  `service.ts`. Non-members → 404 (`notFound()`), never "forbidden" details.
- Archived project → refuse writes server-side (`assertProjectWritable`).
- Validate every input with Zod; ids are UUIDs; never trust client-sent roles, counts or file sizes.
- Uploads: `createUploadUrl()` checks extension + MIME + size + 8 GB app cap; key is
  `submissions/<uuid>.<ext>` (never user paths); finalize re-checks size via HEAD. Downloads only through
  `getDownloadUrl()` after a permission check; 5-minute presigned URLs; buckets private.
- No secrets or personal data (names, emails, file names, comments) in logs or error messages; log IDs.
  Public errors are generic, friendly sentences from the spec.
- Privacy visibility: emails → Leaders/Advisers only; submission files, reviews and review activity →
  submitter + Leaders + Advisers only.
