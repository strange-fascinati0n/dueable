// Submission hub seed (dev only). Generates tiny real sample files and uploads them to the dev bucket.
import { randomUUID } from "node:crypto"
import { deflateSync } from "node:zlib"
import { eq, inArray } from "drizzle-orm"
import { addDays, manilaDateTime, manilaToday } from "../src/lib/format"
import type { Db } from "../src/server/db"
import * as s from "../src/server/db/schema"
import { putObject } from "../src/server/storage"
import type { SeedIds } from "./seed-data"

// --- tiny file generators ---------------------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()
function crc32(buf: Buffer) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function makePng(w: number, h: number, rgb: [number, number, number]): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(td))
    return Buffer.concat([len, td, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const rows: Buffer[] = []
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * 3)
    for (let x = 0; x < w; x++) {
      const stripe = (Math.floor(y / 20) % 2) * 24
      row[1 + x * 3] = Math.min(255, rgb[0] + stripe)
      row[2 + x * 3] = Math.min(255, rgb[1] + stripe)
      row[3 + x * 3] = Math.min(255, rgb[2] + stripe)
    }
    rows.push(row)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

function makePdf(lines: string[]): Buffer {
  const text = lines
    .map(
      (l, i) =>
        `BT /F1 ${i === 0 ? 18 : 12} Tf 72 ${740 - i * 24} Td (${l.replace(/[()\\]/g, "")}) Tj ET`,
    )
    .join("\n")
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ]
  let out = "%PDF-1.4\n"
  const offsets: number[] = []
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out))
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = Buffer.byteLength(out)
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out)
}

/** Minimal store-only ZIP (enough for a valid .docx). */
function makeZip(files: { name: string; data: Buffer }[]): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  for (const f of files) {
    const name = Buffer.from(f.name)
    const crc = crc32(f.data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(f.data.length, 18)
    local.writeUInt32LE(f.data.length, 22)
    local.writeUInt16LE(name.length, 26)
    locals.push(local, name, f.data)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(f.data.length, 20)
    central.writeUInt32LE(f.data.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, name)
    offset += 30 + name.length + f.data.length
  }
  const cd = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(cd.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, cd, end])
}

function makeDocx(paragraphs: string[]): Buffer {
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;")
  const body = paragraphs
    .map((p) => `<w:p><w:r><w:t xml:space="preserve">${esc(p)}</w:t></w:r></w:p>`)
    .join("")
  return makeZip([
    {
      name: "[Content_Types].xml",
      data: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      ),
    },
    {
      name: "_rels/.rels",
      data: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      ),
    },
    {
      name: "word/document.xml",
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
      ),
    },
  ])
}

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

async function upload(ext: "pdf" | "png" | "docx", data: Buffer, mime: string) {
  const key = `submissions/${randomUUID()}.${ext}`
  await putObject(key, data, mime)
  return { fileKey: key, fileSize: data.length, mimeType: mime }
}

// --- seed ----------------------------------------------------------------------------

export async function wipeSubmissions(db: Db, projectIds: string[]) {
  const ds = await db
    .select({ id: s.deliverable.id })
    .from(s.deliverable)
    .where(inArray(s.deliverable.projectId, projectIds))
  const dids = ds.map((d) => d.id)
  if (!dids.length) return
  const subs = await db
    .select({ id: s.submission.id })
    .from(s.submission)
    .where(inArray(s.submission.deliverableId, dids))
  const sids = subs.map((x) => x.id)
  if (sids.length) {
    await db.delete(s.submissionReview).where(inArray(s.submissionReview.submissionId, sids))
    await db.delete(s.submissionVersion).where(inArray(s.submissionVersion.submissionId, sids))
    await db.delete(s.submission).where(inArray(s.submission.id, sids))
  }
  await db.delete(s.deliverableAssignee).where(inArray(s.deliverableAssignee.deliverableId, dids))
  await db.delete(s.deliverable).where(inArray(s.deliverable.id, dids))
}

export async function seedSubmissions(
  db: Db,
  ids: SeedIds,
  p: { thesisId: string; cleanupId: string },
) {
  const today = manilaToday()
  const h = (n: number) => new Date(Date.now() - n * 3600_000)

  const [ch2, survey, slides, topic, cleanupReport] = await db
    .insert(s.deliverable)
    .values([
      {
        projectId: p.thesisId,
        title: "Chapter 2 draft",
        instructions:
          "Upload your Review of Related Literature as Word or PDF.\nUse APA 7th edition.",
        dueAt: manilaDateTime(addDays(today, -3), "23:59"),
        createdById: ids.ADMIN,
      },
      {
        projectId: p.thesisId,
        title: "Survey instrument",
        instructions: "Photo or PDF of your printed questionnaire.",
        dueAt: manilaDateTime(addDays(today, 5), "23:59"),
        createdById: ids.ADMIN,
      },
      {
        projectId: p.thesisId,
        title: "Defense slides outline",
        dueAt: manilaDateTime(addDays(today, 1), "17:00"),
        assignMode: "selected",
        createdById: ids.ADMIN,
      },
      {
        projectId: p.thesisId,
        title: "Topic proposal",
        dueAt: manilaDateTime(addDays(today, -30), "23:59"),
        createdById: ids.ADMIN,
        archivedAt: h(24 * 20),
      },
      {
        projectId: p.cleanupId,
        title: "Post-event report",
        dueAt: manilaDateTime(addDays(today, 10), "23:59"),
        createdById: ids.STAFF,
      },
    ])
    .returning()
  void cleanupReport
  await db.insert(s.deliverableAssignee).values([
    { deliverableId: slides.id, userId: ids.MEMBER2 },
    { deliverableId: slides.id, userId: ids.ADMIN },
  ])

  const docx = await upload(
    "docx",
    makeDocx(["Chapter 2 – Review of Related Literature", "Draft v1 by Ana Reyes (sample file)."]),
    DOCX,
  )
  const pdf = await upload(
    "pdf",
    makePdf([
      "Chapter 2 - Review of Related Literature",
      "Draft v2 (sample PDF for Dueable)",
      "Local studies ...",
      "Foreign studies ...",
    ]),
    "application/pdf",
  )
  const png = await upload("png", makePng(480, 320, [79, 70, 229]), "image/png")

  // Chapter 2: Ana v1 (docx, on time) → needs revision → v2 (pdf, late) waiting for review. Ben: nothing (overdue).
  const [anaCh2] = await db
    .insert(s.submission)
    .values({ deliverableId: ch2.id, submitterId: ids.STAFF, status: "submitted" })
    .returning()
  const ch2Due = ch2.dueAt.getTime()
  const [v1, v2] = await db
    .insert(s.submissionVersion)
    .values([
      {
        submissionId: anaCh2.id,
        versionNumber: 1,
        kind: "file",
        fileName: "Chapter2_Reyes.docx",
        ...docx,
        submittedAt: new Date(ch2Due - 26 * 3600_000),
        note: "First draft, 12 studies so far.",
      },
      {
        submissionId: anaCh2.id,
        versionNumber: 2,
        kind: "file",
        fileName: "Chapter2_Reyes_v2.pdf",
        ...pdf,
        submittedAt: new Date(ch2Due + 9 * 3600_000),
        note: "Added 2020+ studies.",
      },
    ])
    .returning()
  await db.insert(s.submissionReview).values({
    submissionId: anaCh2.id,
    versionId: v1.id,
    reviewerId: ids.ADVISER,
    decision: "needs_revision",
    comment: "Please add more studies from 2020 onwards and fix the citation format.",
    createdAt: new Date(ch2Due - 10 * 3600_000),
  })
  void v2

  // Survey: Ana image approved; Ben Drive link waiting.
  const [anaSurvey, benSurvey] = await db
    .insert(s.submission)
    .values([
      { deliverableId: survey.id, submitterId: ids.STAFF, status: "approved" },
      { deliverableId: survey.id, submitterId: ids.MEMBER2, status: "submitted" },
    ])
    .returning()
  const [sv1] = await db
    .insert(s.submissionVersion)
    .values([
      {
        submissionId: anaSurvey.id,
        versionNumber: 1,
        kind: "file",
        fileName: "questionnaire-photo.png",
        ...png,
        submittedAt: h(30),
      },
      {
        submissionId: benSurvey.id,
        versionNumber: 1,
        kind: "link",
        linkUrl: "https://docs.google.com/document/d/1seedSurveyBen/edit",
        submittedAt: h(5),
      },
    ])
    .returning()
  await db
    .insert(s.submissionReview)
    .values({
      submissionId: anaSurvey.id,
      versionId: sv1.id,
      reviewerId: ids.ADMIN,
      decision: "approved",
      createdAt: h(20),
    })

  // Archived topic proposal: Ana link, approved.
  const [anaTopic] = await db
    .insert(s.submission)
    .values({ deliverableId: topic.id, submitterId: ids.STAFF, status: "approved" })
    .returning()
  const [tv] = await db
    .insert(s.submissionVersion)
    .values({
      submissionId: anaTopic.id,
      versionNumber: 1,
      kind: "link",
      linkUrl: "https://drive.google.com/file/d/1seedTopic/view",
      submittedAt: h(24 * 32),
    })
    .returning()
  await db
    .insert(s.submissionReview)
    .values({
      submissionId: anaTopic.id,
      versionId: tv.id,
      reviewerId: ids.ADVISER,
      decision: "approved",
      createdAt: h(24 * 31),
    })

  await db.insert(s.activity).values([
    {
      projectId: p.thesisId,
      actorId: ids.ADMIN,
      type: "deliverable_created",
      deliverableId: ch2.id,
      payload: { title: ch2.title },
      createdAt: h(24 * 8),
    },
    {
      projectId: p.thesisId,
      actorId: ids.ADVISER,
      type: "submission_reviewed",
      deliverableId: ch2.id,
      submissionId: anaCh2.id,
      subjectUserId: ids.STAFF,
      payload: { title: ch2.title, decision: "needs_revision" },
      createdAt: new Date(ch2Due - 10 * 3600_000),
    },
    {
      projectId: p.thesisId,
      actorId: ids.STAFF,
      type: "submission_submitted",
      deliverableId: ch2.id,
      submissionId: anaCh2.id,
      payload: { title: ch2.title, version: 2 },
      createdAt: new Date(ch2Due + 9 * 3600_000),
    },
    {
      projectId: p.thesisId,
      actorId: ids.MEMBER2,
      type: "submission_submitted",
      deliverableId: survey.id,
      submissionId: benSurvey.id,
      payload: { title: survey.title, version: 1 },
      createdAt: h(5),
    },
    {
      projectId: p.thesisId,
      actorId: ids.STAFF,
      type: "submission_submitted",
      deliverableId: survey.id,
      submissionId: anaSurvey.id,
      payload: { title: survey.title, version: 1 },
      createdAt: h(30),
    },
  ])
  void eq
}
