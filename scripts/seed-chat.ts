// Project chat seed (dev only; called by seed-data.ts). Thesis Group 3 gets 200 messages over ten
// days (paging), mentions, a #6 task link, a URL, a 2,000-character message, an edited one, one the
// author removed, one a Leader removed, one from the deleted user and old ones from Paolo (removed
// member). Science Fair 2025 (archived) gets a few; Grant Proposal 2027 stays empty.
import { inArray } from "drizzle-orm"
import type { Db } from "../src/server/db"
import * as s from "../src/server/db/schema"
import type { SeedIds } from "./seed-data"

export async function wipeChat(db: Db, projectIds: string[]) {
  if (!projectIds.length) return
  await db.delete(s.chatRead).where(inArray(s.chatRead.projectId, projectIds))
  await db.delete(s.chatMessage).where(inArray(s.chatMessage.projectId, projectIds))
}

const LINES = [
  "Morning! Anyone working on the survey today?",
  "I'll be at the library after lunch.",
  "Can we move the meeting to 4 PM?",
  "Sure, 4 PM works for me.",
  "I uploaded the revised questionnaire.",
  "Thanks! I'll check it tonight.",
  "Don't forget the consent forms.",
  "Noted 👍",
  "Who has the printed copies?",
  "Ben has them, I think.",
  "Yes, they're in my bag.",
  "Let's finish Chapter 3 by Friday.",
  "Is the lab free on Thursday?",
  "I'll ask the coordinator.",
  "Good work today, everyone.",
]

export async function seedChat(
  db: Db,
  ids: SeedIds,
  projects: { thesis: string; archived: string },
  deletedId: string,
) {
  const now = Date.now()
  const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000)
  type Row = typeof s.chatMessage.$inferInsert
  const msg = (
    authorId: string,
    body: string,
    minutesAgo: number,
    extra: Partial<Row> = {},
  ): Row => ({
    projectId: projects.thesis,
    authorId,
    body,
    createdAt: at(minutesAgo),
    updatedAt: at(minutesAgo),
    ...extra,
  })

  // 200 messages, oldest ~10 days ago, about every 70 minutes, a few back-to-back (grouping).
  const people = [ids.ADMIN, ids.STAFF, ids.MEMBER2, ids.ADVISER]
  const rows: Row[] = []
  for (let i = 0; i < 186; i++) {
    const minutesAgo = 14_400 - i * 75 - (i % 3 === 1 ? 70 : 0)
    // Paolo (removed 10 days ago) wrote some of the oldest ones.
    const author = i < 20 && i % 4 === 3 ? ids.FORMER : people[(i * 7) % people.length]
    rows.push(msg(author, LINES[i % LINES.length], minutesAgo))
  }
  rows.push(
    msg(deletedId, "I'll send my part of the RRL by tonight.", 900),
    msg(
      ids.ADVISER,
      "Please read this before Monday: https://apastyle.apa.org/style-grammar-guidelines/references (section 9).",
      600,
    ),
    msg(ids.MEMBER2, `Chapter 4 draft is up, see #6. Long notes below.`, 400),
    msg(
      ids.MEMBER2,
      "Notes on Chapter 4: " +
        "The results table needs a clearer caption. ".repeat(46).slice(0, 1980),
      399,
    ),
    msg(ids.STAFF, "Wrong chat, sorry!", 300, { removedAt: at(299), removedById: ids.STAFF }),
    msg(ids.MEMBER2, "Off-topic link removed", 250, { removedAt: at(240), removedById: ids.ADMIN }),
    msg(ids.ADMIN, "Meeting moved to 4:30 PM tomorrow.", 120, { editedAt: at(118) }),
    msg(ids.ADMIN, `@{${ids.STAFF}} can you finish the survey summary for #6 today?`, 45, {
      mentions: [ids.STAFF],
    }),
    msg(ids.ADVISER, `@{${ids.ADMIN}} @{${ids.MEMBER2}} please send the draft by 8 PM.`, 30, {
      mentions: [ids.ADMIN, ids.MEMBER2],
    }),
    msg(ids.MEMBER2, "Will do, Prof.", 20),
    msg(ids.STAFF, "On it!", 12),
    msg(ids.STAFF, "Also adding the charts.", 11),
    msg(ids.ADMIN, "Thanks, both. 🙏", 5),
    msg(ids.MEMBER2, "Draft sent.", 2),
  )
  rows.sort((a, b) => (a.createdAt as Date).getTime() - (b.createdAt as Date).getTime())
  const inserted = await db
    .insert(s.chatMessage)
    .values(rows)
    .returning({ id: s.chatMessage.id, authorId: s.chatMessage.authorId, body: s.chatMessage.body })

  // Read markers: Carlo and Prof. Cruz are caught up; Ana is 4 behind (badge 4, and her mention);
  // Ben never opened the chat (badge 9+).
  await db.insert(s.chatRead).values([
    { userId: ids.ADMIN, projectId: projects.thesis, lastReadAt: at(1) },
    { userId: ids.ADVISER, projectId: projects.thesis, lastReadAt: at(1) },
    { userId: ids.STAFF, projectId: projects.thesis, lastReadAt: at(46) },
  ])

  // Ana's bell: Carlo mentioned her.
  const mention = inserted.find((r) => r.authorId === ids.ADMIN && r.body.includes(ids.STAFF))
  if (mention) {
    await db.insert(s.notification).values({
      userId: ids.STAFF,
      projectId: projects.thesis,
      kind: "chat_mention",
      actorId: ids.ADMIN,
      payload: { title: "Thesis Group 3", messageId: mention.id },
      createdAt: at(45),
    })
  }

  // Archived project: a short, read-only history.
  await db.insert(s.chatMessage).values([
    {
      projectId: projects.archived,
      authorId: ids.ADMIN,
      body: "Booth setup is at 7 AM.",
      createdAt: new Date(now - 40 * 86_400_000),
    },
    {
      projectId: projects.archived,
      authorId: ids.STAFF,
      body: "I'll bring the extension cords.",
      createdAt: new Date(now - 40 * 86_400_000 + 600_000),
    },
    {
      projectId: projects.archived,
      authorId: ids.ADMIN,
      body: "Great job everyone, we placed 2nd!",
      createdAt: new Date(now - 31 * 86_400_000),
    },
  ])
}
