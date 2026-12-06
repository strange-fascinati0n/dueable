# Dueable plan

## Progress

- [x] Phase 0 · Preflight (2026-11-20)
- [x] Phase 1 · Plan approved (2026-11-20)
- [x] Phase 2 · Scaffold, gates, agent files (2026-11-20)
- [x] Phase 3 · Provision (GitHub, Vercel, Neon, R2, Google OAuth, env vars) (2026-11-20)
- [x] Phase 4 · Foundations (env, DB, auth, permissions, storage, health, formats, shell, seed) (2026-11-20; migration 0000 auth tables)
- [x] Phase 5 · First deploy (2026-11-20; https://dueable.vercel.app, health ok, owner signed in as admin)
- [x] Phase 6 · MVP (built 2026-11-21)
  - [x] 1. Projects & members
  - [x] 2. Tasks
  - [x] 3. Submission hub
  - [x] 4. Home dashboard + command bar
  - [x] Look check (2026-11-21) · ship
- [x] Phase 7 · Wrap-up docs (2026-11-21)

Shipped log (one line each: what, date live, migrations, owner to-dos):

- MVP (Projects & members, Tasks, Submission hub, Home + command bar) · ships on owner's push OK · migrations
  0001–0003 (additive) · to-dos: check Privacy Notice against RA 10173; test Member/Adviser with a second Google
  account.
- Calendar & timeline (month/week calendar with drag to reschedule + Undo, deadline move with confirm,
  phone week strip + agenda; phases & milestones timeline with move/resize; nav, More sheet, command bar
  "Calendar"/"Add phase", Home "Open calendar"; also fixes the command bar crashing on open) · 2026-11-21 ·
  migration 0004 (additive: `phase`, `milestone`) · to-dos: on production add phases to a real project and
  try a drag on a tablet (long-press).
- Ops: weekly encrypted backups (GitHub Actions → R2 `dueable-backups`, 28 days), Restore drill workflow (first drill
  2026-12-06 all ✓, ~3 min), Read-only mode (`READ_ONLY=1`), "can't reach its database" screen, docs/ops.md
  "Backups and restore" + "If Dueable is down" · no migration · to-dos: passphrase in password manager; confirm
  GitHub Actions failure emails; optional UptimeRobot.

## Brief

Dueable is one calm, fast workspace where a project leader assigns tasks, collects deliverables and sees
progress, for student thesis groups, school orgs, small NGOs and grant-funded teams who report to an adviser
or funder. It is a **free prototype for a contest**: every service must stay on a free tier.

Real example: "Thesis Group 3" (Grade 12 / college). Leader Carlo creates the project from the Thesis
template, shares an invite link in the group chat, Ana and Ben join as Members, and Prof. Maria Cruz is made
Adviser. Carlo assigns "Write Chapter 2 – Review of Related Literature" to Ana, creates the deliverable
"Chapter 2 draft" due Sep 17, 2026, 11:59 PM; Ana uploads a .docx, Prof. Cruz marks it "Needs revision"
with a comment, Ana uploads v2, it gets Approved.

Jobs: (1) create a project and invite people by link; (2) assign and track tasks on a board; (3) collect
deliverables and review them; (4) see at a glance what needs doing now.

Main entities: Project, ProjectMember (role), Task (+ checklist items, comments, links), Deliverable
(+ assignees), Submission (+ versions, reviews), Activity.

MVP = Google sign-in → consent → create or join a project → task board/list with side panel → submission
hub with upload, preview and review → role-aware Home dashboard → command bar; works at 390 px and desktop,
light and dark, live on production.

Design source: quick as Linear, clear as Notion, friendly as Trello; nothing on screen that doesn't help
someone act. A member should know what to do next within five seconds.

- Shared demo + Delete my account ("Try the demo" on sign-in → 2-hour session as Demo Leader of "Demo · Thesis
  Group", reset lazily once per Manila day, banner with Exit demo, invites/uploads/settings off in the demo;
  `/account` with Delete my account (type DELETE, sole-Leader block list) that anonymizes to "Deleted user" and
  keeps group work; Account item in the profile menu and More sheet; Privacy Notice "Demo" and "Deleting your
  account") · preview first · migration 0007 (additive: `user.deleted_at`, `user.is_demo`, `project.is_demo`,
  `project.demo_reset_day`) · to-dos: `DEMO_ENABLED=true` is set on Production/Preview (remove to close the demo);
  run the demo/deletion checklist on the preview; re-check the Privacy Notice against RA 10173.
- Reports (`/p/<id>/reports`, Leaders/Advisers only: saved reports with title, Manila-day range, Adviser or
  Funder template and Leader's notes; numbers computed live with "Figures as of …"; quick reports for This/Last
  week/month or a custom range; new/edit form with live preview; Archive + Undo; Print / Save as PDF on A4 with
  repeated header/footer and page numbers; Reports in sidebar, More sheet and command bar) · production ·
  migration 0008 (additive: `report` table) · to-dos: print a report to PDF from desktop Chrome and from dark
  mode, and from the phone share sheet.
- Meetings (`/p/<id>/meetings`: one-off meetings with time, place and/or link, agenda, "I'm here" check-in
  15 min before start to the end (Present until +10 min, then Late; Absent computed after the end; Leaders
  correct; Advisers listed separately), minutes, action items → tasks, cancel/restore with Undo, duplicate to
  next week; optional per-Leader Google Calendar connect on `/account` that creates a Meet link + an event on
  their own calendar with no invites; meetings on Calendar, Home Upcoming, Insights/Reports "Meetings" 5/6,
  bell kinds scheduled/changed/cancelled/today; Meetings in sidebar, More sheet and command bar) · preview first ·
  migration 0009 (additive: `meeting`, `meeting_attendance`, `meeting_action_item`, `notification.meeting_id`) ·
  to-dos: in Google Cloud enable the Calendar API and add the `calendar.events` scope to Data access; run the
  Meetings checklist on the preview (normal sign-in shows no warning; Connect, Meet link, edit/cancel sync,
  Disconnect); start Google verification of the scope later (≤100 users until then).
- Ask Dueable (read-only AI assistant on project pages: top-bar button + command bar "Ask Dueable: …"; answers
  from the role-filtered project data rebuilt on the server, in the user's language, with up to 3 allowlisted
  links; Cloudflare Workers AI Llama 4 Scout on the free allocation; 20 questions/person/Manila day, demo 5 per
  session + 30/day, app-wide 8,500 neurons/UTC day; no chat stored) · preview first · migration 0010 (additive:
  `assistant_usage`, `assistant_daily`) · to-dos: create a Cloudflare API token (Workers AI template: Read +
  Edit), set `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_AI_TOKEN` on Preview and Production, run the assistant
  checklist on the preview, then watch Workers AI usage for a week.
- Profile: nickname (1–40 characters, optional) + profile photo set on `/account` and shown app-wide
  (upload JPG/PNG/WebP ≤ 5 MB, square crop + zoom in the browser, re-encoded to 256×256 WebP/JPEG ≤ 300 KB,
  private bucket `avatars/<uuid>`, served by `/api/avatar/[userId]` only to people sharing a project; "Use
  Google photo", "Remove photo"); Leaders/Advisers see "Nickname (Full name)" on Insights, peer results and
  reports and the Google name under the nickname on Members · migration 0011 (additive: `user.nickname`,
  `avatar_key`, `avatar_source`) · to-dos: run the profile checklist on production (phone photo, second
  account, dark mode, 390 px).
- Project chat (one group chat per project at `/p/[id]/chat` for Leaders, Members and Advisers: plain text
  ≤ 2,000 characters, links, `#N` task links, @mentions → bell, edit 15 min, remove own / Leader removes any,
  "Load earlier", unread badge on Chat (sidebar after Calendar; phone bar Home · Tasks · Chat · More, Submit
  moved to the top of More); 5 s polling while open and visible, paused when hidden or idle 10 min; archived
  = read-only; demo 15 messages, reset daily) · 2026-11-24 · migration 0012 (additive: `chat_message`,
  `chat_read`) · to-dos: run the chat checklist on production with a second Google account (phone + desktop,
  dark mode); after a week, check Vercel Usage (function invocations) and Neon compute hours.
- Five areas + Home summary (sidebar Home · Work · Calendar · Chat · Insights · Team for every role; phone
  bar Home · Work · Chat · More with Calendar, Insights, Team and "Submit" (only when something is due) in
  More; tab links per area: Work = Tasks · Deliverables, Calendar = Month · Week · Timeline · Meetings (phone
  Agenda · Timeline · Meetings), Insights = Contribution · Peer evaluation · Reports (Members: Your
  contribution · Peer evaluation), Team = Members · Settings (Leaders); command bar "Area › Tab"; Home: Needs
  your attention + Work/Calendar/Chat/Insights/Team cards + collapsed Recent activity; all old URLs kept,
  Peer evaluation is `/insights?tab=peer`) · 2026-11-24 · no migration · to-dos: run the nav/Home checklist on
  production (each role, phone 390, dark mode, old bookmarks and bell links).
- AI co-pilot (three helpers beside Ask Dueable, same Workers AI model and token; suggestions only, a Leader
  confirms every change): delay early warning (code rules → Home "Delay risks" item + Insights "Delay risks"
  with Refresh, Reassign with confirm, Dismiss for today; Advisers read-only; Members only their own load
  line), meeting notes → decisions + action items ("Find action items" → review sheet → tasks in To do +
  "Decisions:" in the minutes), report "Draft summary with AI" (facts by code, numbers checked, "Summary
  drafted with AI and reviewed by …" in view/print); code-only fallback when AI rests · 2026-11-24 ·
  migration 0013 (additive: `risk_brief`, `risk_dismissal`, `copilot_usage`, `task.source_meeting_id`,
  `report.summary`/`summary_ai_assisted`/`summary_by_id`, `assistant_daily.copilot_calls`) · built in a cloud
  session without the dev DB: no localhost look check · to-dos: run the co-pilot checklist on production
  (each role, phone 390, dark mode), watch Workers AI neurons for a week.
- Fix: decisions added by "Find action items" now show in the minutes box at once, and "Save minutes" can no
  longer overwrite them with the old text (first localhost check of the co-pilot, with the dev AI mock) ·
  2026-11-25 · no migration · to-dos: on production, add decisions from a meeting and confirm they stay
  after editing the minutes.
- Home dashboard (decision 75): stat cards with week-over-week chips (Open, Overdue, To review / My
  deliverables, On time), weekly chart (Tasks/Submissions, 8 Manila weeks, tap tooltips), status ring, team
  workload top 5 with on time, Needs your attention (top 5 + See all, delay risks inside), Coming up (7 days +
  chat), rate banner, New task / Invite in the title row; each card loads and fails on its own; the five area
  cards are gone; the demo gets 4 more finished tasks · 2026-12-03 · no migration · to-dos: run the Home
  checklist on production (demo as Leader, a Member, a new empty project, an archived project; iPhone and
  Android tap tooltip / See all / toggle; dark mode).

## Privacy (minors: some members may be senior high students under 18)

- Minimum data: from Google only name, email, profile photo. No birthdate, phone, school ID or address fields anywhere.
- Emails are shown only to Leaders and Advisers of a shared project; Members see names and photos only.
- Submission files and review comments: visible only to the submitter and the project's Leaders and Advisers. Files in a private bucket; downloads via presigned GET valid 5 minutes, issued only after a permission check.
- Activity entries about reviews are shown only to the submitter, Leaders and Advisers.
- No personal data (names, emails, file names, comments) in logs or error messages; log IDs only.
- Sign-in safety (decisions 80–83): only the browser and device type from the browser's user agent are shown
  (never IP addresses), and only to the person themself. "Inactive 60+ days" and the last active day are
  shown only to the project's Leaders; the Activity log is Leaders only.
- First sign-in shows a consent screen (see Projects & members) and stores `consentedAt`; nothing else is reachable until accepted.
- `/privacy` page: plain-language Privacy Notice draft covering what is collected, why, who sees it, where it is stored (Vercel, Neon, Cloudflare R2; Singapore region), how long (until the project is archived and the prototype ends), and contact (`ADMIN_EMAILS` first address). Marked at the top with an HTML comment: **"Draft — owner must check against the Philippine Data Privacy Act of 2012 (RA 10173) before real use."**
- Google Calendar is optional and per Leader (decision 54): only the meeting title, time and a link back go to Google; no agenda, minutes, attendance, names, emails or invites. Disconnect revokes the grant.
- Ask Dueable (decisions 57–59, 88) sends Cloudflare Workers AI only the question, the person's last 6 saved messages and the role-filtered project data (titles, dates, statuses, names, numbers, meeting decisions and the minutes of the 2 latest ended meetings, links and emails stripped); never emails, files/file names, comments, chat, reviews, peer ratings, meeting places/links or can't-attend reasons. Questions and answers are stored for 90 days, visible only to that person (no admin UI), cleared any time ("Clear my history") and deleted when they leave, are removed or delete their account; never logged. The demo saves nothing.
- AI co-pilot (decisions 70–74) sends only each helper's listed fields: risk facts (task numbers, titles,
  statuses, due dates, display names, open-item counts, computed level and candidates); meeting notes +
  members' names + today's date, only when a Leader clicks "Find action items"; the report's own numbers
  and titles. Never emails, files/file names, comments, reviews, peer ratings or meeting places/links. No
  prompts or replies stored except today's risk brief and summaries a Leader saves.
- Project chat (decisions 63–66) is visible to everyone active in that project; removed messages keep
  their row but their text is never sent to anyone again; chat text never goes to Ask Dueable, logs or
  notifications (the bell says only who mentioned you, in which project).
- Profile photos (decision 61) are re-encoded in the browser (no EXIF/location), stored privately and served only to the person and people who share a project; Google names are never overwritten by nicknames.
- Your privacy settings (decisions 89–91): Hide my photo (initials for everyone else, everywhere), Keep my tasks
  out of the AI (your tasks, name and numbers are left out of every AI call; free text such as pasted notes,
  decisions and minutes can still mention you; project totals still count your work), and 6 bell groups that
  can be turned off (new sign-in alerts can't). Download my data gives only your own rows and files; a Leader's
  project export includes members' emails and group chat, never peer ratings, Ask Dueable chats or can't-attend
  reasons. ZIPs are made in the browser; files come straight from R2 via 5-minute links. `/security` lists the
  protections in place and the ones not built yet (backups, own email domain, outside review).
- "Delete my account" (Account page) erases name, nickname, email, photo and Google sign-in and keeps group work as "Deleted user" (decision 47); the shared demo holds only made-up personas, never shows their `@demo.invalid` emails and blocks uploads (decisions 45–46).

## Roadmap

1. **MVP** Projects & members: Google sign-in, consent, project templates, invite link/code, roles, switcher, settings, app shell, admin users page.
2. **MVP** Tasks: board (drag between columns), list, side panel, checklist subtasks, comments, Drive/Docs links.
3. **MVP** Submission hub: deliverables, uploads or Drive links, versions, review (Approve / Needs revision), late flags.
4. **MVP** Home dashboard + command bar (Ctrl/Cmd + K).
5. Calendar & timeline: month/week calendar of tasks and deliverables, Gantt-style phases and milestones, drag to reschedule.
6. Meetings with Google Calendar + auto Meet links, agenda, attendance, minutes → tasks (built 2026-11-23). Google sensitive-scope verification still to start (free, takes days–weeks; until then ≤100 users can connect and they see a warning screen; normal sign-in is unaffected).
7. Team insights: per-member contribution, workload chart, peer evaluation pre-filled.
8. Reports: progress report for any range, adviser/funder templates, print to PDF (shipped 2026-11-22). No share links (owner).
9. Reminders: in-app notifications bell (shipped 2026-11-22). Next: email digest + instant review emails, waiting on a domain (owner).
10. Shared demo for first-time visitors and "Delete my account" (shipped 2026-11-22). Next: backups once real data exists.

## MVP features

### 1. Projects & members (includes sign-in, consent, shell)

- **Why / who:** Carlo (Leader) creates "Thesis Group 3" and gets his group in within two minutes; Prof. Cruz (Adviser) belongs to five groups and switches between them.
- **Data:**
  - `user` (Better Auth): name, email, image (Google photo URL), role `admin | user`, `consentedAt` (timestamptz, null until accepted), `lastProjectId` (uuid, nullable).
  - `project`: id uuid; `name` (text, required, 1–60, e.g. "Thesis Group 3"); `description` (text, optional, ≤280); `template` (`thesis | org_event | grant | blank`, locked after create); `inviteCode` (text, 8 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, unique, shown as "K7P4-QX2M"); `inviteEnabled` (bool, default true); `nextTaskNumber` (int, default 1); `createdById`; `archivedAt`; timestamps.
  - `project_member`: projectId, userId, `role` (`leader | member | adviser`), `joinedAt`, `removedAt` (archive; unique active row per project+user); timestamps.
  - Computed, never stored: progress %, member counts, open-task counts.
- **Templates** (create starter tasks in To do, unassigned, no due date, priority Medium):
  - Thesis: "Choose research topic", "Write Chapter 1 – Introduction", "Write Chapter 2 – Review of Related Literature", "Write Chapter 3 – Methodology", "Gather and analyze data", "Write Chapter 4 – Results and Discussion", "Write Chapter 5 – Conclusion and Recommendations", "Prepare defense slides".
  - Org event: "Set event goals and budget", "Book the venue", "Invite speakers", "Prepare program flow", "Promote on social media", "Prepare certificates and materials", "Write post-event report".
  - Grant: "Review funder requirements", "Draft project summary", "Prepare budget", "Gather supporting documents", "Write narrative report", "Submit proposal".
  - Blank: no tasks.
- **Access (project role → actions; global `admin` adds `admin.users` only):**
  - Leader: `project.edit`, `project.archive`, `member.invite`, `member.changeRole`, `member.remove`, all task, deliverable and review actions.
  - Member: view project and members (names/photos only), `project.leave`, task actions per Tasks feature, submit to deliverables assigned to them.
  - Adviser: read everything in the project (incl. emails), comment on tasks, review submissions, `project.leave`. Cannot create/edit tasks or deliverables.
  - Anyone signed in and consented: `project.create`, join by valid code.
  - Rule: a project always has ≥1 Leader. Blocked actions (last Leader leaving, demoting self, being removed) show: "A project needs at least one Leader. Make someone else Leader first."
- **Screens:**
  - **Sign-in `/sign-in`:** centered card: Dueable wordmark, tagline "Group projects, done together.", button "Continue with Google", small link "Privacy Notice". Dev only (flag): a second card "Dev sign-in" with email + password. Errors: "Sign-in didn't finish. Please try again." Banned user: "This account has been turned off. Contact the Dueable team."
  - **Consent `/welcome`** (first sign-in, until `consentedAt`): heading "Before you start", 4 short bullets (what Dueable stores: your Google name, email and photo, plus what you add to projects; who sees it; where it's stored; how to ask for deletion), link to full notice, checkbox "I have read the Privacy Notice. If I am under 18, my parent or guardian knows I use Dueable.", button "Continue" (disabled until checked). Also gate: proxy redirects unconsented users here; server actions refuse with "Please accept the Privacy Notice first."
  - **Root `/`:** signed out → `/sign-in`; signed in → `/p/<lastProjectId>` if still a member and not archived, else `/projects`.
  - **Projects `/projects`:** header "Your projects" + buttons "New project", "Join with code". Grid of cards (1 col phone, 2 tablet, 3 desktop): name (1 line, truncate, full name in `title`), role pill, progress bar + "62%" (or "No tasks yet"), avatar stack (max 4, "+3"), meta line "3 tasks due this week" (member: their own; others: all). Toggle "Show archived" (only if any) shows archived cards with pill "Archived", read-only. Empty state: line illustration, "Start your first project.", button "New project", secondary link "Join with code".
  - **New project `/projects/new`** (2 steps, step dots): Step 1 "Name your project": Name, Description (optional), template cards (Thesis · Org event · Grant · Blank, each with icon + one-line description and task count, e.g. "8 starter tasks"); button "Create project". Step 2 "Invite your group": invite link + code, desktop "Copy link" / phone "Share link" (Web Share API; fall back to Copy only if `navigator.share` is missing), hint "Anyone with this link can join as a Member. You can change roles later.", button "Go to project". Creator becomes Leader.
  - **Join `/join/<code>`** (code case-insensitive, dash optional): signed out → sign in, then back here. Card: project name, "Led by Carlo Mendoza", "5 members", button "Join as Member". Already a member → redirect to project. Invalid, disabled or archived → "This invite link isn't valid anymore. Ask your project leader for a new one." Removed earlier → can rejoin (new active row). **Join with code** dialog on `/projects`: input "Enter invite code" (placeholder "K7P4-QX2M"), button "Join"; wrong code: "We couldn't find a project with that code." Rate-limit joins: 10 attempts per user per 10 minutes → "Too many tries. Please wait a few minutes."
  - **Members `/p/[id]/members`:** Leader sees invite card on top: link, code, Copy/Share (as above), switch "Allow joining by link", "Reset link" (confirm: "Reset invite link? The old link and code will stop working." → "Reset"). Table (desktop) / stacked rows (phone): avatar, name (truncate), email (Leader/Adviser only), role pill, "Joined Sep 17, 2026", open tasks count. Row menu (Leader only, not on self except role change rules): "Make Leader / Make Member / Make Adviser", "Remove from project" (confirm: "Remove Ana Reyes from Thesis Group 3? Their tasks become unassigned. Their submissions stay."). Self row for non-leaders: "Leave project" (confirm: "Leave Thesis Group 3? You'll need a new invite to come back.").
  - **Settings `/p/[id]/settings`** (Leader only; others → 404): name, description, Save; Danger zone: "Archive project" (confirm: "Archive Thesis Group 3? It becomes read-only for everyone. You can restore it from Your projects."). Archived project: banner "This project is archived." + Leader button "Restore"; all write actions refused server-side.
  - **App shell:** desktop: slim left sidebar (project switcher on top: current project name + role pill → dropdown of active projects with role pills, "New project", "Join with code", "All projects"; nav: five areas plus Home — Home, Work, Calendar, Chat, Insights, Team — the same for every role, decision 67), top bar: search button "Search… Ctrl K" (⌘K on Mac), profile menu (name, email, theme Light/Dark/System, Privacy Notice, Admin (admins only), Sign out). Each area has one title and a row of tab links (decision 68). Max content width 1280 px. Phone (<768 px): top bar with project name (tap → switcher bottom sheet), search icon, avatar; bottom tab bar Home · Work · Chat · More (Calendar, Insights, Team, Submit when something is due, switch project, theme, Privacy Notice, Account, Sign out). Touch targets ≥44 px. Don't show nav items for unbuilt modules.
  - **Admin `/admin/users`** (global admin only): table: name, email, joined date, projects count, status; row action "Turn off account" / "Turn on account" (Better Auth ban/unban; confirm "Turn off Ana Reyes's account? They'll be signed out and can't sign in."). No other admin features.
- **Cases:** Leader vs Member vs Adviser controls above; a user with zero projects lands on `/projects` empty state; user in 1 vs many projects (switcher lists all); very long project name (60 chars) and very long Google names truncate everywhere with `title`; archived project read-only for all roles; only Leader of a project → cannot leave/demote/be removed (message above); member removed while viewing → next action returns "You're no longer a member of this project." and redirects to `/projects`.
- **Browser differences:** Web Share on phones (iPhone Safari and Android Chrome support it) shows "Share link" only; desktop shows "Copy link" only. Clipboard fallback: select the text and show "Press Ctrl+C to copy". Google sign-in uses the redirect flow (works in iPhone Safari and in-app browsers); inside Facebook Messenger's in-app browser show under the button: "Having trouble? Open this page in Safari or Chrome."
- **Ripple:** project cards, switcher, Home stats, members counts, command bar results, activity feed (member_joined, member_left, member_removed, role_changed), seed.
- **Rules to test:** invite code generate/normalize/format; last-Leader rule; project role → action map; who sees emails; archived project blocks writes; consent gate.

### 2. Tasks

- **Why / who:** Carlo assigns chapters; Ana moves hers to "For review"; Carlo marks it Done. Prof. Cruz reads and comments.
- **Data:**
  - `task`: id uuid; projectId; `number` (int, per project, locked, from `project.nextTaskNumber` via atomic `UPDATE … RETURNING`; shown "#12"); `title` (1–120, required); `description` (plain text, ≤5,000, optional); `status` (`todo | in_progress | for_review | done`, default `todo`); `priority` (`low | medium | high`, default `medium`); `assigneeId` (nullable; must be an active member, Leader or Member role); `dueDate` (`date`, optional — a calendar day in Asia/Manila); `createdById`; `completedAt` (set when moved to Done, cleared when moved out); `archivedAt`; timestamps.
  - `task_checklist_item` (shown as "Subtasks"): taskId, `text` (1–200), `doneAt`, `position` (int), `archivedAt`, timestamps.
  - `task_comment`: taskId, authorId, `body` (1–2,000, plain text, line breaks kept), `archivedAt`, timestamps.
  - `task_link`: taskId, `url` (https only, ≤2,000), `label` (optional ≤80; default: the host, or "Google Doc" / "Google Drive file" / "Google Sheet" / "Google Slides" for those hosts), addedById, `archivedAt`, timestamps.
  - Computed: overdue (status ≠ done and Manila today > dueDate), due label, checklist "2/5", comment count.
- **Access:**
  - Leader: create, edit any field of any task, move to any status incl. Done, archive any task, assign anyone.
  - Member: create (assignee defaults to self; may pick self or Unassigned only), edit and move **own** tasks (assigned to them or created by them) among To do / In progress / For review; cannot set Done or move a Done task; archive tasks they created; comment, add links and tick subtasks on own tasks; comment on any task.
  - Adviser: read all, comment on any task.
  - Server enforces all of this; UI hides or disables what is denied.
- **Screens:**
  - **`/p/[id]/tasks`** header: "Tasks", segmented toggle "Board · List", filters: Assignee (All · Me · each member · Unassigned), Priority (All · High · Medium · Low), text filter "Filter tasks", button "New task" (Leader/Member). Filters in the URL query.
  - **Board (desktop/tablet ≥768 px):** 4 columns "To do", "In progress", "For review", "Done" with counts. Cards sorted automatically: overdue first, then due date ascending (none last), then priority High→Low, then number (no manual reordering within a column). Card face: title (2-line clamp), meta row: "#12", due chip, priority dot (High = danger, Medium = warning, Low = secondary text; dot has `aria-label` "High priority" and tooltip), checklist "2/5" if any, comment icon + count if any, assignee avatar (or dashed circle with tooltip "Unassigned"). Due chip: "Overdue · Sep 17" (danger, alert icon), "Due today" / "Due tomorrow" (warning), "Sep 17" (secondary; add ", 2027" when not the current year). Drag between columns with `@dnd-kit/core` (mouse, keyboard: space to lift, arrows, space to drop; touch long-press 250 ms on tablets). Disallowed drop (e.g. Member → Done) shows no drop highlight and, if attempted, toast "Only a Leader can mark tasks Done." Optimistic move + toast "Moved #12 to In progress" with "Undo" (5 s). "+ Add task" at the bottom of To do / In progress for roles that can create. Empty column: muted "No tasks".
  - **Board (phone <768 px):** status tabs (horizontally scrollable pills "To do 4 · In progress 2 · For review 1 · Done 9"), one column shown at a time, full-width cards; no drag; each card's "⋯" button → "Move to…" sheet listing allowed statuses only.
  - **List view:** desktop table: #, Title, Status pill, Assignee, Due, Priority (text + dot); sorted like the board, grouped by nothing; sortable by Due and Priority. Phone: rows with title (2 lines) + one meta line "In progress · Ana · Due today".
  - **Task panel** (opens from card/row; URL `?task=12`; desktop right-side sheet 480 px with board still visible; phone full-height sheet; Esc/back closes): header: "#12", status select, close; title (inline edit); fields: Assignee, Due date (native `<input type="date">`, with "Clear"), Priority; Description (textarea, autosave on blur, "Saved" hint); "Subtasks" (add with Enter, checkbox, remove with Undo toast); "Links" (paste URL + optional label, "Add link"; non-https: "Use a link that starts with https://"; under input: "Make sure the file is shared with your group."); "Comments" (newest last; author avatar, name, relative time; composer "Write a comment…", Ctrl/Cmd+Enter sends); footer meta "Created by Carlo Mendoza · Sep 17, 2026"; "Archive task" (allowed roles; optimistic + Undo toast "Task archived").
  - Leader opening a task in For review sees two buttons in the panel header: "Mark done" (success) and "Send back" (→ In progress).
  - **New task** dialog (desktop) / sheet (phone): Title*, Assignee, Due date, Priority; button "Create task"; created in To do (or the column whose "+ Add task" was clicked); after create toast "Created #13".
  - Empty project: empty state "No tasks yet." + button "Create your first task" (Leader/Member); Adviser sees "No tasks yet." only.
- **Cases (exact wording):**
  - Member on someone else's task: fields read-only, note under title "Only Ana Reyes or a Leader can edit this task."; can comment.
  - Member on own task: status select lists To do / In progress / For review; Done option disabled with hint "A Leader marks tasks Done."; Done task: read-only note "This task is done. Ask a Leader to reopen it."
  - Adviser: everything read-only except comments; no "New task", no drag handles.
  - Unassigned task: avatar slot dashed; list shows "Unassigned".
  - Removed member's tasks become Unassigned (done in the same transaction as removal).
  - Archived project: board read-only for all, banner shown.
  - Very long title: clamp 2 lines on cards, full in panel; 999+ tasks counts render fine.
- **Browser differences:** native date input (iPhone wheel / Android calendar / desktop picker), no custom date picker; drag only with mouse/keyboard/tablet touch, phone uses "Move to…" sheet; shortcut label "⌘K" on Mac/iPhone with keyboard, "Ctrl K" elsewhere.
- **Ripple:** Home stats, Needs your attention, upcoming deadlines, activity (task_created, task_moved, task_done, task_assigned, comment_added), project card progress and "due this week", members open-task counts, command bar, seed.
- **Rules to test:** status transition matrix per role and ownership; due label and overdue at Asia/Manila midnight boundaries; board sort order; https link validation and Google label detection; progress % (0 tasks → null).

### 3. Submission hub

- **Why / who:** Carlo asks everyone for "Chapter 2 draft"; Ana uploads a .docx; Prof. Cruz reviews; Carlo sees "4 / 6 submitted".
- **Data:**
  - `deliverable`: id uuid; projectId; `title` (1–100); `instructions` (plain text ≤2,000, optional); `dueAt` (timestamptz, required; form defaults to 11:59 PM Asia/Manila); `assignMode` (`all_members | selected`); `createdById`; `archivedAt`; timestamps.
  - `deliverable_assignee`: deliverableId, userId (used when `selected`; `all_members` = every active Member-role member, computed live).
  - `submission`: id; deliverableId; submitterId; `status` (`submitted | needs_revision | approved`); unique (deliverableId, submitterId); timestamps.
  - `submission_version`: id; submissionId; `versionNumber` (int, 1, 2, …, locked); `kind` (`file | link`); `fileKey` (`submissions/<uuid>.<ext>`), `fileName` (original, display only, sanitized), `fileSize` (bytes), `mimeType`; `linkUrl` (https); `note` (≤500, optional); `submittedAt`; timestamps.
  - `submission_review`: submissionId; versionId; reviewerId; `decision` (`approved | needs_revision`); `comment` (≤2,000; required for needs_revision); createdAt.
  - Computed: per member status `not_submitted | overdue | submitted | needs_revision | approved`; `late` = latest version `submittedAt` > `dueAt`; counts "4 / 6 submitted", "2 to review".
  - Storage guard: total of all `fileSize` across the app; refuse new uploads above 8 GB (keeps R2 free).
- **Access:** Leader: create/edit/archive deliverables, view all submissions, review. Adviser: view all, review. Member: view deliverables assigned to them, submit/resubmit their own, view own versions and reviews. Assigned Leaders (via `selected`) can submit too. Files: download URL only for the submitter, Leaders, Advisers.
- **Rules:** a member may add a new version while status is `submitted` or `needs_revision` (status returns to `submitted`); after `approved` it's locked ("Approved — no more changes needed."). Late submissions are allowed and flagged. Reviews apply to the latest version. Editing `dueAt` recomputes late/overdue (never stored).
- **Uploads:** allowed PDF, DOCX, PPTX, XLSX, PNG, JPG/JPEG, WEBP; ≤25 MB; checked by extension and MIME server-side in `createUploadUrl()` and again (size via HEAD) in the finalize action. Errors: "Dueable accepts PDF, Word, PowerPoint, Excel or image files up to 25 MB." / "Storage is full for this prototype. Submit a Google Drive link instead." Upload: browser → R2 presigned PUT with progress bar ("Uploading… 42%"), "Cancel"; failure: "Upload failed. Check your connection and try again."
- **Screens:**
  - **`/p/[id]/submissions`** Leader/Adviser: header "Submissions" + Leader "New deliverable"; desktop table: Deliverable, Due ("Sep 17, 2026, 11:59 PM", plus pill "Due soon" (<48 h, warning) or "Closed" (past due, secondary)), Submitted "4 / 6", To review "2" (accent chip, hidden when 0). Phone: cards with the same lines. Member: header "Submissions", list of deliverables assigned to them: title, due line, my status pill (+ "Late" pill), one action button: "Submit" / "Revise" / "View". Not assigned to anything: "Nothing to submit yet." Empty (Leader): illustration + "Create your first deliverable" button; Adviser empty: "No deliverables yet."
  - **Deliverable form** (dialog/sheet, Leader): Title*, Instructions, Due date* (native date) + Due time (native time, default 23:59), "Who submits": radio "All members" / "Selected people" (multi-select of Leaders + Members); "Create deliverable" / "Save changes"; Archive (confirm: "Archive "Chapter 2 draft"? Its submissions stay viewable under Archived.").
  - **Deliverable detail `/p/[id]/submissions/[deliverableId]`** Leader/Adviser desktop: top: title, due, instructions (collapsible), "4 / 6 submitted". Left column: people list with status pill + Late pill, sorted To review first, then Needs revision, Not submitted/Overdue, Approved. Selecting a person shows split view: file preview (left, large) and review panel (right): decision buttons "Approve" (success) / "Needs revision" (warning), comment box ("Feedback (required for Needs revision)"), "Send review"; version list "v2 · Sep 18, 2026, 9:14 AM · Late" with Download/Open per version; past reviews under each version. Phone: people list → tapping opens the person's view: preview card on top, review controls below with a sticky bottom bar "Approve · Needs revision".
  - **Member detail:** title, due, instructions, my status; if may submit: tabs "Upload file" / "Google Drive link"; desktop drop zone "Drag a file here or choose a file"; phone single button "Choose file"; link input with hint "Make sure the link is shared with your project leader and adviser."; Note (optional); button "Submit" (v1) / "Submit new version" (v2+). Needs revision: warning card with reviewer name, date and comment above the form. Approved: success card "Approved by Prof. Maria Cruz · Sep 20, 2026". Version history below.
  - **Preview:** images inline (`<img>`); PDF inline `<iframe>` on desktop only; on phones a file card with "Open PDF" (opens presigned URL in a new tab, native viewer); Office files: file card (icon, name, size "1.2 MB", "Download"); links: card "Open in Google Drive" / "Open link" in new tab. Never build our own PDF viewer.
- **Cases (exact wording):** member status pills "Not submitted", "Overdue" (danger), "Submitted" (accent; member sees "Waiting for review"), "Needs revision" (warning), "Approved" (success), extra "Late" pill; Leader viewing a person with nothing: "Ana hasn't submitted yet."; reviewing a stale version (new version arrived): "A newer version was submitted. Review v3 instead." and refresh; former member's submissions show their name + "Former member"; Adviser sees no Create/Edit/Archive.
- **Browser differences:** iPhone Safari converts HEIC photos to JPEG when `accept` lists image types (rely on it; HEIC not accepted directly); drag-and-drop zone desktop only; PDF iframe desktop only; downloads use `Content-Disposition: attachment` with the original file name (presigned GET with `ResponseContentDisposition`).
- **Ripple:** Home (pending reviews, next deadline, needs-attention items), activity (deliverable_created, submission_submitted, submission_reviewed — review entries only for submitter/Leaders/Advisers), command bar, storage guard total, `/api/health` (bucket head), seed (sample files in the dev bucket).
- **Rules to test:** upload validation (type, size, path-like/odd names, storage cap); member status + late/overdue at deadline boundaries (Manila); who may submit/resubmit/review per role and status; counts "x / y"; stale-version review refusal.

### 4. Home dashboard + command bar

- **Why / who:** each role opens Dueable and sees what to do now.
- **Screen `/p/[id]`** (the project's Home; dashboard since 2026-12-03, decision 75, replaces decision 69):
  - Title row: project name; Leaders on active projects get "New task" and "Invite" (copy/share the invite link;
    hidden when invites are off, so never in the demo). Icon-only below 640 px.
  - Rate banner (Leaders/Members with teammates left to rate): "Rate your teammates · {round}" + "Rate".
  - Stat cards (2 × 2 on phone, 4 across from 1280 px), each a link: Open tasks, Overdue, To review
    (Leader/Adviser) or My deliverables (Member: own, due in the next 7 Manila days, to submit or revise),
    On time (this week's finished tasks with a due date). Chips compare with the same moment 7 days ago (On
    time: last full week, in points); arrow icon + text; "No data last week" when there is nothing to compare.
  - Cards: Needs your attention (top 5, "See all (N)", delay-risk row first for Leaders/Advisers, Member load
    line), Progress ring (whole project: Done, Overdue, For review, In progress, To do), Weekly progress (Due vs
    Completed / Received per Manila week, at most 8, never before the project's first week), Coming up (next 7
    days, next meeting, current phase, chat unread), Team workload (top 5 + Unassigned, on time over 30 days;
    Members: "Your workload", own bar only). Folded "Recent activity" at the bottom.
  - Members get only their own numbers (filtered on the server) plus the project's task-status counts.
- **Command bar (Ctrl/Cmd + K, top-bar search button, phone search icon):** shadcn Command (`cmdk`). Groups: "Go to" (Home, Tasks, Submissions, Members, Settings for Leaders, Your projects), "Actions" ("New task" for Leader/Member, "New deliverable" for Leader, "Join with code", "Switch theme"), "Tasks" and "Deliverables" (title search in the current project, server-side, top 8, opens panel/detail), "Projects" (switch). Empty: "No results for "chapter 9"." Phone: full-screen sheet.
- **Cases:** each role sees its own card wording and actions as above; empty project: stat cards show empty values and attention list shows "You're all caught up."; archived project: banner and no action buttons.
- **Browser differences:** none beyond shortcut label (⌘ vs Ctrl).
- **Ripple:** reads from Tasks, Submissions, Members; no data of its own.
- **Rules to test:** attention list selection and ordering per role; "this week" Manila Monday boundary; relative time formatting; progress %.

## Screen sketches

Home, desktop (dashboard, decision 75):

```
┌ Thesis Group 3 ─────────────────────────────── [+ New task] [Invite] ┐
│ ☆ Rate your teammates · Final peer evaluation                 [Rate] │
│[Open tasks 24 ▲4][Overdue 3 ▼1][To review 5 · 2 new][On time 86% ▲12]│
│┌Weekly progress [Tasks|Submissions]──────┐┌Progress (ring 45%)──────┐│
│└─────────────────────────────────────────┘└─────────────────────────┘│
│┌Team workload──────┐┌Needs your attention┐┌Coming up · next 7 days──┐│
│ ▸ Recent activity · 20                                               │
└──────────────────────────────────────────────────────────────────────┘
```

Home, phone (390): title + icon buttons, rate banner, stats 2 × 2, then attention, ring, weekly chart, coming
up, workload, Recent activity (one column; this is also the DOM order).

Board, desktop / phone:

```
To do 4      In progress 2   For review 1   Done 9      │ [To do 4][In prog 2][Rev 1]›
┌─────────┐  ┌─────────┐     ┌─────────┐    ┌───────┐   │ ┌──────────────────────┐
│Write Ch.1│  │Survey   │     │Ch.2 RRL │    │Topic  │   │ │Write Ch.1          ⋯ │
│#3 Sep 17 │  │#9 Today │     │#4 ●(A)  │    │#1 ✓   │   │ │#3 · Sep 17 · ● · (A) │
└─────────┘  └─────────┘     └─────────┘    └───────┘   │ └──────────────────────┘
```

Submission review, desktop:

```
┌People──────────┐┌Preview (PDF / image / file card)──┐┌Review────────────┐
│Ana  Submitted L││                                    ││[Approve][Revise] │
│Ben  Not submit.││                                    ││Feedback…         │
│Cy   Approved   ││                                    ││[Send review]     │
└────────────────┘└────────────────────────────────────┘│v2 Sep 18 · Late  │
                                                         └──────────────────┘
```

- Team insights (Insights page: per-member contribution table / phone cards with 7d·30d·all range, open-task
  workload bars, peer evaluation rounds with anonymous results, rating page, print view; nav, More sheet,
  command bar "Insights"/"Start peer evaluation", Home "Rate your teammates"; done tasks now stay assigned when
  someone leaves) · 2026-11-22 · migration 0005 (additive: `peer_review_round`, `peer_rating`) · to-dos: run a
  real round with two Google accounts on production; Print → Save as PDF on a phone.
- Reminders bell (top-bar bell on every signed-in page: popover on desktop, bottom sheet on phones; due soon /
  overdue made lazily once per Manila day on app load, plus assigned / submitted / review notifications from the
  actions; "Mark all as read"; command bar "Notifications") · 2026-11-22 · migration 0006 (additive:
  `notification`, `notification_check`) · to-dos: run the bell checklist with two Google accounts on production,
  incl. iPhone Safari + Android Chrome sheet and dark mode (the localhost look check couldn't open a browser).
- Meeting proposals (Leaders propose 1–3 times, everyone marks Free/Busy, "Make official" opens the meeting
  form prefilled; "Set official" replaces "Schedule meeting"; "I can't attend" with a reason only Leaders see;
  dashed "Proposed" calendar chips, Home "Pick your free times", 3 bell kinds) · 2026-12-04 · migration 0014
  (additive: `meeting_proposal`, `meeting_proposal_option`, `meeting_proposal_answer`,
  `meeting_absence_notice`) · to-dos: run the proposal checklist on production with a second Google account
  (Member answers, Leader makes official, Member sends and withdraws "I can't attend"); phone + dark mode.
- Sign-in safety (Account "Where you're signed in" with Sign out per device and "Sign out everywhere else";
  "New sign-in" bell once per new device type, never on a first sign-in or in the demo; "Confirm it's you"
  (pick the Google account again) before Delete my account, Archive project and Change role when the sign-in is
  10+ minutes old, checked on the server; "Inactive 60+ days" + last active day + open tasks for Leaders on
  Members; Team › Activity log for Leaders: roles, joins/leaves/removals, archive/restore, invite link
  changes) · 2026-12-05 · migration 0015 (adds `known_device`, `user.last_seen_at` filled from the latest
  session or sign-up date, `notification.project_id` nullable) · to-dos: on the preview, sign in on a phone
  after a computer and see the bell; wait 10+ minutes, then archive a test project and check Google shows the
  account picker; Sign out another device; phone + dark mode.
- Make the AI visible (AI pill on every AI control, "Basic version" when resting; Home "Early warnings" first
  card, top 5, Members see their own tasks; High/Medium risk tags on board and list, "Risk: …" in the task
  panel; `risk_high` bell for Leaders and the assignee; meeting Decisions with Undo + Calendar › Decisions log;
  "Generate minutes with AI" replaces "Find action items" and saves minutes, decisions and tasks in one go;
  one-click "Generate progress report" with "not reviewed yet" banner, print line and Mark as reviewed) ·
  2026-12-05 · migration 0016 (additive: `meeting_decision`) · to-dos: on production open Home and a task on a
  phone in dark mode, try Generate minutes on an ended meeting and Generate progress report twice the same week.
- Ask Dueable upgrade (floating "Ask AI" bubble on project pages replaces the top-bar button; "Ask AI" nav item
  - More row + `/p/[id]/ask` page + command bar item; one saved conversation per person per project, 90 days,
    "Load earlier", ⋯ → Clear my history; chips per role; turns read from the database; decisions + minutes of
    the 2 latest ended meetings in the context; history deleted on leave/remove/account delete; demo saves
    nothing) · 2026-12-06 · migration 0017 (additive: `assistant_message`) · to-dos: none by hand; on production
    ask as Leader and Member, close and reopen, Clear my history; iPhone Safari keyboard + bubble.
- Your data and privacy (Account › Privacy and your data: Who sees what, Hide my photo, Keep my tasks out of
  the AI, 6 bell groups to turn off (sign-in alerts can't be), Download my data; Team › Settings › Export
  project for Leaders, "Data only" or "Data and files", ZIP built in the browser, 5 downloads a day, files over
  25 MB or past 300 MB listed in files-not-included.csv, Activity log entry; public `/security`; Privacy Notice
  sections; sign-in Security link) · 2026-12-06 · migration 0018 (additive: `user_preference`, `export_log`) ·
  to-dos: none by hand; on production check the toggles (photo from a second account), Download my data on
  iPhone Safari, Android Chrome and desktop, both export choices + Activity log, /security signed out.
- The big picture (Your projects List + Overview with status, health, school grouping, files used; Home
  Project health card and Cards/Table switch for Leaders/Advisers; school and section in the wizard and
  Settings; Settings storage line; Download PDF on Home, meetings, reports, Insights and peer results, with
  save tip; command bar Overview and Download PDF) · 2026-12-06 · migration 0019 (additive: `project.school`,
  `project.section`) · to-dos: set school/section on real projects in Team › Settings; on production check
  /projects List and Overview as Adviser, Home health + Table, Download PDF on iPhone and desktop.
