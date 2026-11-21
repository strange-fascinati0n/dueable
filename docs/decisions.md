# Decisions

Newest last. Format: `- **<n> · <topic>** (<source>): <value>`

- **1 · Name / slug** (owner): Dueable / `dueable`.
- **2 · Purpose** (owner): free contest prototype; every service on a free tier.
- **3 · Users** (owner, recommended): public; anyone with a Google account can sign up and create or join projects.
- **4 · Sign-in** (owner, recommended): Google only (openid, email, profile; consent screen "In production"); dev-only email+password for seeded test users.
- **5 · Roles** (owner, recommended): global `admin` (via `ADMIN_EMAILS`) / `user`; per project Leader (one or more), Member, Adviser.
- **6 · Admins** (owner): `ADMIN_EMAILS` is a comma-separated list, first = Privacy Notice contact. Checked on sign-up and on every sign-in, promote-only: adding an email later (env var + redeploy) makes that account admin next time it signs in. Removing an admin is done deliberately (DB/admin), not automatically.
- **7 · Uploads** (owner, recommended): PDF, DOCX, PPTX, XLSX, PNG, JPG, WEBP ≤ 25 MB, private bucket, or a Drive link; app-wide stop at 8 GB stored.
- **8 · Privacy (minors)** (owner, recommended): privacy section, consent screen, notice flagged for RA 10173 check.
- **9 · MVP scope** (owner, recommended): Projects & members, Tasks, Submission hub, Home + command bar.
- **10 · Deliverables** (owner, recommended): each assigned member submits their own; late allowed, flagged.
- **11 · Review** (owner, recommended): Leaders and Advisers can Approve / Needs revision.
- **12 · Task Done** (owner, recommended): Members move own tasks up to For review; only Leaders mark Done.
- **13 · Progress** (owner, recommended): done tasks ÷ all active (non-archived) tasks; 0 tasks → none.
- **14 · Board order** (default): automatic (overdue, due date, priority, number); drag only between columns; phone uses status tabs + "Move to…".
- **15 · Dates** (default): task due = Manila calendar day (`date`); deliverable due = `timestamptz`, default 11:59 PM Manila; native inputs.
- **16 · Look** (owner/default): doc palette, Inter, wordmark with indigo check badge, Lucide icons; light + dark following system.
- **17 · Hosting** (default): Vercel Hobby `sin1`, Neon Free (AWS Singapore), Cloudflare R2; domain `dueable.vercel.app` or Vercel's assigned one.
- **18 · Formats** (default): integer centavos "₱31,387.00"; UTC stored, Asia/Manila shown "Sep 17, 2026".
- **19 · Ship path** (default): straight to production until launch; preview on request or for risky changes; at launch flip to preview-first and wipe production test data.
- **20 · Rendering** (default): `cacheComponents` and `partialPrefetching` turned off (create-next-app 16.4 turns them on). Every page is signed-in, per-user data, so request-time rendering is simpler and avoids caching personal data.
- **21 · shadcn base** (default): Radix base, Nova preset, recoloured with the doc palette.
- **22 · Activity** (default): one `activity` table (type + subject ids + small JSON payload); review entries filtered by viewer at read time.
- **23 · Week** (default): "this week" = Monday 00:00 to Sunday 23:59 Asia/Manila.
- **24 · Archived project** (default): every write action checks `archivedAt` server-side, including comments and subtasks; only Leader "Restore" is allowed.
- **25 · Storage cap** (default): computed as the sum of `submission_version.fileSize` in the database (no bucket listing).
- **26 · Join rate limit** (default): counted from a `join_attempt` log table (10 per user per 10 min); Better Auth's DB rate limiter covers sign-in.
- **27 · Preview database** (default): Vercel's Neon connection would not allow a branch per preview (option disabled), so the integration is Production-only and all previews share one Neon `preview` branch (env vars added by hand). Previews never touch the production database.
- **28 · Preview auth URL** (default): `BETTER_AUTH_URL` is set for production and development only; previews use `https://$VERCEL_URL`, and Google sign-in goes through production via `oAuthProxy`.
- **29 · Dev quick sign-in** (default): the dev-only "Dev sign-in" card also lists the seeded test users as one-click buttons; the server reads their passwords from `.env.local`, so they never pass through the browser or chat. Same flag as the password form (`DEV_PASSWORD_LOGIN`, refused on Vercel).
- **30 · Leaving a project** (default): leaving (like being removed) unassigns that person's tasks; changing someone to Adviser also unassigns their tasks, since Advisers can't hold tasks.
- **31 · Archived deliverables** (default): Leaders/Advisers reach them via an "Archived" link under Submissions; Members only see deliverables assigned to them.
- **32 · Assigned Leaders** (default): a Leader picked under "Selected people" submits from their own row in the people list.
- **33 · Task panel** (default): a modal side sheet (board dimmed behind it); due-date inputs use the browser native format.
- **34 · Calendar moves** (default): task date drags reuse `updateTask` (same rights as the task panel, no new activity); deadline drags use a new `moveDeliverableDeadline` (Leaders, confirm, keeps the Manila time of day, logs `deadline_moved` visible to everyone, no Undo). Editing a deadline in the Submissions form still logs nothing.
- **35 · Calendar views** (default): weeks Mon–Sun Manila; Done tasks hidden unless "Show done"; "Everyone · Me" filter; Members see all tasks but only their own deliverables; chips you can't move aren't draggable (the panel's "Only … or a Leader can edit this task." is read to screen readers instead of a toast); "+N more" popover items are click-only; phones get a week strip + 14-day agenda, no drag.
- **36 · Timeline** (default): third view on Calendar (no nav item); phases are accent bars with status by icon + text (no colours); milestone dates are their own (link to a deliverable is click-through only); range covers all items and scrolls, so the Timeline header has "Today" but no month arrows; with nothing planned the empty state holds the Add buttons (no doubled header buttons).
