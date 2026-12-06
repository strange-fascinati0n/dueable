// Pure, date-relative demo dataset ("Demo · Thesis Group"). No database here: reset.ts inserts the rows.
import { defaultTitle, quickRange } from "@/features/reports/service"
import { addDays, manilaDateTime } from "@/lib/format"
import type {
  activity,
  chatMessage,
  chatRead,
  deliverable,
  meeting,
  meetingAbsenceNotice,
  meetingActionItem,
  meetingAttendance,
  meetingDecision,
  meetingProposal,
  meetingProposalAnswer,
  meetingProposalOption,
  milestone,
  notification,
  peerRating,
  peerReviewRound,
  phase,
  projectMember,
  report,
  submission,
  submissionReview,
  submissionVersion,
  task,
  taskChecklistItem,
  taskComment,
} from "@/server/db/schema"

export const DEMO_PROJECT_NAME = "Demo · Thesis Group"

export type DemoUserKey = "leader" | "bea" | "jomar" | "liza" | "kristina"

/** The shared account (leader) + 4 personas. `@demo.invalid` emails are never shown or signed into. */
export const DEMO_USERS: { key: DemoUserKey; name: string; email: string }[] = [
  { key: "leader", name: "Demo Leader", email: "leader@demo.invalid" },
  { key: "bea", name: "Bea Navarro", email: "bea.navarro@demo.invalid" },
  { key: "jomar", name: "Jomar Dizon", email: "jomar.dizon@demo.invalid" },
  { key: "liza", name: "Prof. Liza Ocampo", email: "liza.ocampo@demo.invalid" },
  {
    key: "kristina",
    name: "Maria Kristina Alcantara-Villafuerte de los Santos",
    email: "kristina.alcantara@demo.invalid",
  },
]

type Insert<T extends { $inferInsert: unknown }> = T["$inferInsert"]

export type DemoDataset = {
  project: {
    name: string
    description: string
    school: string
    section: string
    template: "thesis"
    inviteEnabled: false
    nextTaskNumber: number
  }
  members: Insert<typeof projectMember>[]
  tasks: Insert<typeof task>[]
  checklist: Insert<typeof taskChecklistItem>[]
  comments: Insert<typeof taskComment>[]
  deliverables: Insert<typeof deliverable>[]
  submissions: Insert<typeof submission>[]
  versions: Insert<typeof submissionVersion>[]
  reviews: Insert<typeof submissionReview>[]
  phases: Insert<typeof phase>[]
  milestones: Insert<typeof milestone>[]
  rounds: Insert<typeof peerReviewRound>[]
  ratings: Insert<typeof peerRating>[]
  reports: Insert<typeof report>[]
  meetings: Insert<typeof meeting>[]
  attendance: Insert<typeof meetingAttendance>[]
  actionItems: Insert<typeof meetingActionItem>[]
  decisions: Insert<typeof meetingDecision>[]
  proposals: Insert<typeof meetingProposal>[]
  proposalOptions: Insert<typeof meetingProposalOption>[]
  proposalAnswers: Insert<typeof meetingProposalAnswer>[]
  absenceNotices: Insert<typeof meetingAbsenceNotice>[]
  activity: Insert<typeof activity>[]
  /** Personas' last active time (Kristina: 75 days, so Leaders see "Inactive 60+ days"). */
  lastSeen: { userId: string; at: Date }[]
  notifications: Insert<typeof notification>[]
  chat: Insert<typeof chatMessage>[]
  chatReads: Insert<typeof chatRead>[]
}

/**
 * Build the demo rows for a Manila `today`. `now` dates the timestamps; `newId` makes row ids
 * (crypto.randomUUID in the app, a counter in tests).
 */
export function buildDemoDataset(input: {
  today: string
  now: Date
  projectId: string
  users: Record<DemoUserKey, string>
  newId: () => string
}): DemoDataset {
  const { today, now, projectId: p, users: u, newId } = input
  const day = (n: number) => addDays(today, n)
  const ago = (days: number, hours = 0) =>
    new Date(now.getTime() - days * 86_400_000 - hours * 3_600_000)
  const lastNight = (n: number) => manilaDateTime(day(n), "23:59")

  const members: DemoDataset["members"] = [
    { projectId: p, userId: u.leader, role: "leader", joinedAt: ago(35) },
    { projectId: p, userId: u.bea, role: "member", joinedAt: ago(34) },
    { projectId: p, userId: u.jomar, role: "member", joinedAt: ago(34) },
    { projectId: p, userId: u.kristina, role: "member", joinedAt: ago(33) },
    { projectId: p, userId: u.liza, role: "adviser", joinedAt: ago(33) },
  ]

  type T = Insert<typeof task>
  const t = (
    number: number,
    title: string,
    over: Partial<T> & Pick<T, "status">,
  ): T & { id: string } => ({
    id: newId(),
    projectId: p,
    number,
    title,
    createdById: u.leader,
    createdAt: ago(30 - number),
    ...over,
  })
  const tasks = [
    t(1, "Choose the research topic", {
      status: "done",
      assigneeId: u.leader,
      dueDate: day(-28),
      completedAt: ago(28),
    }),
    t(2, "Draft the research questions", {
      status: "done",
      assigneeId: u.bea,
      dueDate: day(-21),
      completedAt: ago(22),
    }),
    t(3, "Write Chapter 1 introduction", {
      status: "done",
      assigneeId: u.jomar,
      dueDate: day(-14),
      completedAt: ago(13),
    }),
    t(4, "Review related literature (RRL)", {
      status: "for_review",
      assigneeId: u.bea,
      dueDate: day(0),
      priority: "high",
    }),
    t(5, "Build the survey questionnaire", {
      status: "in_progress",
      assigneeId: u.kristina,
      dueDate: day(1),
    }),
    t(6, "Get adviser sign-off on the questionnaire", {
      status: "todo",
      assigneeId: u.leader,
      dueDate: day(3),
    }),
    t(7, "Pilot test the survey with 5 students", {
      status: "todo",
      assigneeId: u.jomar,
      dueDate: day(-2),
      priority: "high",
    }),
    t(8, "Book the computer lab for encoding", { status: "todo", dueDate: day(5) }),
    t(9, "Prepare the consent forms", {
      status: "in_progress",
      assigneeId: u.bea,
      dueDate: day(-1),
    }),
    t(10, "Encode the survey responses", {
      status: "todo",
      assigneeId: u.kristina,
      dueDate: day(7),
    }),
    t(11, "Write the statistical treatment plan", {
      status: "todo",
      assigneeId: u.leader,
      dueDate: day(0),
      priority: "high",
    }),
    t(12, "Format the references in APA 7", { status: "todo", priority: "low" }),
    t(13, "Print and bind Chapters 1–3", { status: "todo", assigneeId: u.jomar, dueDate: day(10) }),
    t(14, "Schedule the mock defense", { status: "todo", assigneeId: u.leader, dueDate: day(12) }),
    t(15, "Update the project timeline", {
      status: "done",
      assigneeId: u.kristina,
      dueDate: day(-6),
      completedAt: ago(7),
    }),
    // Co-pilot delay warning: Bea has four items due within two days of each other.
    t(16, "Summarize the RRL matrix", { status: "todo", assigneeId: u.bea, dueDate: day(1) }),
    t(17, "Draft the Chapter 2 outline", { status: "todo", assigneeId: u.bea, dueDate: day(2) }),
    // Finished work spread over the last weeks (on time and late) so Home's weekly chart and
    // on-time chips have something to compare.
    t(18, "Collect sample thesis titles from the library", {
      status: "done",
      assigneeId: u.kristina,
      dueDate: day(-16),
      completedAt: ago(17),
      createdAt: ago(25),
    }),
    t(19, "Revise the problem statement", {
      status: "done",
      assigneeId: u.jomar,
      dueDate: day(-11),
      completedAt: ago(9),
      createdAt: ago(20),
    }),
    t(20, "Send the questionnaire draft to the adviser", {
      status: "done",
      assigneeId: u.bea,
      dueDate: day(-3),
      completedAt: ago(1),
      createdAt: ago(12),
    }),
    t(21, "Set up the shared reference folder", {
      status: "done",
      assigneeId: u.leader,
      dueDate: day(0),
      completedAt: ago(0, 1),
      createdAt: ago(6),
    }),
  ]
  const byNo = (n: number) => tasks[n - 1]

  const checklist: DemoDataset["checklist"] = [
    { taskId: byNo(5).id, text: "Demographic questions", position: 1, doneAt: ago(2) },
    { taskId: byNo(5).id, text: "Likert-scale items", position: 2, doneAt: ago(1) },
    { taskId: byNo(5).id, text: "Open-ended questions", position: 3 },
    { taskId: byNo(9).id, text: "Parent consent form", position: 1, doneAt: ago(3) },
    { taskId: byNo(9).id, text: "Student assent form", position: 2 },
  ]

  const comments: DemoDataset["comments"] = [
    {
      taskId: byNo(4).id,
      authorId: u.bea,
      body: "Uploaded 12 sources so far. Can someone check the local studies part?",
      createdAt: ago(1, 5),
    },
    {
      taskId: byNo(4).id,
      authorId: u.liza,
      body: "Good start. Add at least three studies from the last five years.",
      createdAt: ago(0, 6),
    },
    {
      taskId: byNo(7).id,
      authorId: u.jomar,
      body: "Grade 11 adviser said we can do it on Friday.",
      createdAt: ago(2, 2),
    },
    {
      taskId: byNo(5).id,
      authorId: u.kristina,
      body: "Draft is in our shared folder. Comments welcome!",
      createdAt: ago(0, 9),
    },
  ]

  // Deliverables: one awaiting review (link), one needs revision, one upcoming.
  const ch2 = newId()
  const title = newId()
  const survey = newId()
  const deliverables: DemoDataset["deliverables"] = [
    {
      id: ch2,
      projectId: p,
      title: "Chapter 2 draft",
      instructions: "Share a Google Docs link with comment access.",
      dueAt: lastNight(2),
      createdById: u.leader,
      createdAt: ago(10),
    },
    {
      id: title,
      projectId: p,
      title: "Research title proposal",
      dueAt: lastNight(-5),
      createdById: u.leader,
      createdAt: ago(20),
    },
    {
      id: survey,
      projectId: p,
      title: "Final survey questionnaire",
      dueAt: lastNight(9),
      createdById: u.leader,
      createdAt: ago(3),
    },
  ]

  const subBeaCh2 = newId()
  const subKristinaTitle = newId()
  const subBeaTitle = newId()
  const submissions: DemoDataset["submissions"] = [
    {
      id: subBeaCh2,
      deliverableId: ch2,
      submitterId: u.bea,
      status: "submitted",
      createdAt: ago(0, 4),
    },
    {
      id: subKristinaTitle,
      deliverableId: title,
      submitterId: u.kristina,
      status: "needs_revision",
      createdAt: ago(7),
    },
    {
      id: subBeaTitle,
      deliverableId: title,
      submitterId: u.bea,
      status: "approved",
      createdAt: ago(8),
    },
  ]
  const vKristina = newId()
  const vBeaTitle = newId()
  const link = (slug: string) => `https://example.com/demo/${slug}`
  const versions: DemoDataset["versions"] = [
    {
      submissionId: subBeaCh2,
      versionNumber: 1,
      kind: "link",
      linkUrl: link("chapter-2-draft"),
      note: "Sections 2.1 to 2.3 done.",
      submittedAt: ago(0, 4),
    },
    {
      id: vKristina,
      submissionId: subKristinaTitle,
      versionNumber: 1,
      kind: "link",
      linkUrl: link("title-proposal-kristina"),
      submittedAt: ago(7),
    },
    {
      id: vBeaTitle,
      submissionId: subBeaTitle,
      versionNumber: 1,
      kind: "link",
      linkUrl: link("title-proposal-bea"),
      submittedAt: ago(8),
    },
  ]
  const reviews: DemoDataset["reviews"] = [
    {
      submissionId: subKristinaTitle,
      versionId: vKristina,
      reviewerId: u.liza,
      decision: "needs_revision",
      comment: "Narrow the scope to one strand and one school year.",
      createdAt: ago(6),
    },
    {
      submissionId: subBeaTitle,
      versionId: vBeaTitle,
      reviewerId: u.leader,
      decision: "approved",
      comment: "Clear and specific. Approved.",
      createdAt: ago(7),
    },
  ]

  const phases: DemoDataset["phases"] = [
    { projectId: p, name: "Proposal", startDate: day(-30), endDate: day(-8) },
    { projectId: p, name: "Data gathering", startDate: day(-7), endDate: day(14) },
    { projectId: p, name: "Analysis and writing", startDate: day(15), endDate: day(40) },
  ]
  const milestones: DemoDataset["milestones"] = [
    { projectId: p, name: "Mock defense", date: day(12) },
    { projectId: p, name: "Questionnaire due", date: day(9), deliverableId: survey },
  ]

  const round = newId()
  const rounds: DemoDataset["rounds"] = [
    {
      id: round,
      projectId: p,
      title: "Midterm peer evaluation",
      createdById: u.leader,
      createdAt: ago(2),
    },
  ]
  const ratings: DemoDataset["ratings"] = [
    { roundId: round, raterId: u.bea, rateeId: u.jomar, score: 4 },
    { roundId: round, raterId: u.bea, rateeId: u.kristina, score: 5, comment: "Always prepared." },
    { roundId: round, raterId: u.bea, rateeId: u.leader, score: 5 },
    { roundId: round, raterId: u.jomar, rateeId: u.bea, score: 5 },
    { roundId: round, raterId: u.kristina, rateeId: u.leader, score: 4 },
  ]

  // Meetings (pasted links only; Google is off in the demo): one past with minutes, attendance
  // and 2 action items (one already task #5), one happening now, one upcoming.
  const pastMeeting = newId()
  const nowMeeting = newId()
  const meetings: DemoDataset["meetings"] = [
    {
      id: pastMeeting,
      projectId: p,
      title: "Survey planning",
      startsAt: manilaDateTime(day(-3), "16:00"),
      endsAt: manilaDateTime(day(-3), "17:00"),
      location: "Library discussion room",
      agenda: ["1. Survey sections", "2. Who pilots it", "3. Timeline to the adviser check"].join(
        "\n",
      ),
      // Rough Taglish notes, no decisions yet: the demo can try "Generate minutes with AI" here.
      minutes: [
        "4 sections ang survey - demographics, usage, satisfaction, suggestions",
        "si Bea gagawa ng questions, draft muna",
        "Jomar - hanap ng classmates para sa pilot",
        "pa-check kay Ma'am Liza bago i-pilot",
      ].join("\n"),
      createdById: u.leader,
      createdAt: ago(6),
    },
    {
      id: nowMeeting,
      projectId: p,
      title: "Weekly check-in",
      startsAt: new Date(now.getTime() - 10 * 60_000),
      endsAt: new Date(now.getTime() + 3 * 3_600_000),
      meetingUrl: "https://meet.google.com/demo-week-ly",
      agenda: ["1. RRL progress", "2. Survey pilot results", "3. Next steps"].join("\n"),
      // Messy Taglish notes (one name, Jun, isn't in the project); its decisions are recorded below.
      minutes: [
        "RRL - ok na daw sabi ni Bea, konti na lang kulang sa local studies",
        "survey pilot: si Jomar maghahanap ng 5 more respondents bago Friday",
        "napagkasunduan: Google Forms na lang instead of paper survey",
        "Kristina will encode the responses by next week",
        "sino mag-book ng computer lab?? wala pa, assign later",
        "kay Jun daw yung consent forms (?) confirm muna",
      ].join("\n"),
      createdById: u.leader,
      createdAt: ago(2),
    },
    {
      id: newId(),
      projectId: p,
      title: "Adviser consultation",
      startsAt: manilaDateTime(day(4), "15:00"),
      endsAt: manilaDateTime(day(4), "16:00"),
      location: "Faculty room",
      meetingUrl: "https://meet.google.com/demo-advi-ser",
      agenda: "Show the adviser the survey draft and the Chapter 2 outline.",
      createdById: u.leader,
      createdAt: ago(1),
    },
  ]
  // Proposal: "Chapter 3 review" with 2 times and mixed Free/Busy answers. The Leader answered
  // only the first, so Home shows "Pick your free times". Jomar can't attend the consultation.
  const proposalId = newId()
  const optA = newId()
  const optB = newId()
  const proposals: DemoDataset["proposals"] = [
    {
      id: proposalId,
      projectId: p,
      title: "Chapter 3 review",
      location: "Library discussion room",
      agenda: "Walk through the methodology draft before sending it to the adviser.",
      createdById: u.leader,
      createdAt: ago(1),
    },
  ]
  const proposalOptions: DemoDataset["proposalOptions"] = [
    {
      id: optA,
      proposalId,
      startsAt: manilaDateTime(day(6), "15:00"),
      endsAt: manilaDateTime(day(6), "16:00"),
      position: 0,
    },
    {
      id: optB,
      proposalId,
      startsAt: manilaDateTime(day(7), "13:00"),
      endsAt: manilaDateTime(day(7), "14:00"),
      position: 1,
    },
  ]
  const proposalAnswers: DemoDataset["proposalAnswers"] = [
    { optionId: optA, userId: u.leader, answer: "free" },
    { optionId: optA, userId: u.bea, answer: "free" },
    { optionId: optB, userId: u.bea, answer: "busy" },
    { optionId: optA, userId: u.kristina, answer: "free" },
    { optionId: optB, userId: u.kristina, answer: "free" },
    { optionId: optB, userId: u.liza, answer: "busy" },
  ]
  const absenceNotices: DemoDataset["absenceNotices"] = [
    { meetingId: meetings[2].id!, userId: u.jomar, reason: "Family emergency" },
  ]
  const startPast = manilaDateTime(day(-3), "16:00")
  const attendance: DemoDataset["attendance"] = [
    { meetingId: pastMeeting, userId: u.leader, status: "present", checkedInAt: startPast },
    {
      meetingId: pastMeeting,
      userId: u.bea,
      status: "present",
      checkedInAt: new Date(startPast.getTime() + 3 * 60_000),
    },
    {
      meetingId: pastMeeting,
      userId: u.kristina,
      status: "late",
      checkedInAt: new Date(startPast.getTime() + 18 * 60_000),
    },
    { meetingId: pastMeeting, userId: u.liza, status: "present", checkedInAt: startPast },
    {
      meetingId: nowMeeting,
      userId: u.bea,
      status: "present",
      checkedInAt: new Date(now.getTime() - 5 * 60_000),
    },
  ]
  const actionItems: DemoDataset["actionItems"] = [
    {
      meetingId: pastMeeting,
      text: "Build the survey questionnaire",
      assigneeId: tasks[4].assigneeId ?? null,
      dueDate: tasks[4].dueDate ?? null,
      taskId: tasks[4].id,
      position: 0,
    },
    {
      meetingId: pastMeeting,
      text: "Find 10 classmates for the pilot",
      assigneeId: u.jomar,
      dueDate: day(5),
      position: 1,
    },
  ]

  // An older meeting with tidy minutes and decisions (the Decisions log shows both meetings).
  const topicMeeting = newId()
  meetings.push({
    id: topicMeeting,
    projectId: p,
    title: "Topic approval",
    startsAt: manilaDateTime(day(-10), "15:00"),
    endsAt: manilaDateTime(day(-10), "16:00"),
    location: "Library discussion room",
    agenda: ["1. Final topic", "2. Research questions"].join("\n"),
    minutes:
      "Summary\nThe group chose the study-habits topic and agreed on the research questions.",
    createdById: u.leader,
    createdAt: ago(12),
  })
  attendance.push(
    {
      meetingId: topicMeeting,
      userId: u.leader,
      status: "present",
      checkedInAt: manilaDateTime(day(-10), "15:00"),
    },
    {
      meetingId: topicMeeting,
      userId: u.bea,
      status: "present",
      checkedInAt: manilaDateTime(day(-10), "15:02"),
    },
  )
  const decision = (meetingId: string, text: string, position: number, when: Date) => ({
    projectId: p,
    meetingId,
    text,
    position,
    createdById: u.leader,
    createdAt: when,
    updatedAt: when,
  })
  const decisions: DemoDataset["decisions"] = [
    decision(nowMeeting, "Use Google Forms instead of a paper survey", 0, ago(0)),
    decision(nowMeeting, "Kristina encodes the pilot responses next week", 1, ago(0)),
    decision(topicMeeting, "Study habits of senior high students is the final topic", 0, ago(10)),
    decision(topicMeeting, "Three research questions, approved by Ma'am Liza", 1, ago(10)),
  ]

  // One saved report (last Mon–Sun week) so the demo shows Reports filled in.
  const lastWeek = quickRange("last_week", now)
  const reports: DemoDataset["reports"] = [
    {
      id: newId(),
      projectId: p,
      title: defaultTitle(lastWeek, now),
      startDate: lastWeek.from,
      endDate: lastWeek.to,
      template: "adviser",
      highlights: "Research questions approved.\nSurvey form drafted and shared with the group.",
      problems: "Two survey sections still need the adviser's comments.",
      nextSteps: "Pilot the survey with 10 classmates.\nStart the related literature summary.",
      createdById: u.leader,
      createdAt: ago(1),
      updatedAt: ago(1),
    },
  ]

  const act = (
    actor: string,
    type: Insert<typeof activity>["type"],
    when: Date,
    over: Partial<Insert<typeof activity>> = {},
  ): Insert<typeof activity> => ({ projectId: p, actorId: actor, type, createdAt: when, ...over })
  const activityRows: DemoDataset["activity"] = [
    act(u.leader, "invite_reset", ago(30)),
    act(u.leader, "invite_turned_off", ago(29)),
    act(u.bea, "member_joined", ago(34)),
    act(u.jomar, "member_joined", ago(34)),
    act(u.kristina, "member_joined", ago(33)),
    act(u.liza, "member_joined", ago(33)),
    act(u.jomar, "task_done", ago(13), {
      taskId: byNo(3).id,
      payload: { number: 3, title: byNo(3).title },
    }),
    act(u.leader, "submission_reviewed", ago(7), {
      subjectUserId: u.bea,
      deliverableId: title,
      submissionId: subBeaTitle,
      payload: { title: "Research title proposal", decision: "approved" },
    }),
    act(u.liza, "submission_reviewed", ago(6), {
      subjectUserId: u.kristina,
      deliverableId: title,
      submissionId: subKristinaTitle,
      payload: { title: "Research title proposal", decision: "needs_revision" },
    }),
    act(u.kristina, "task_done", ago(7), {
      taskId: byNo(15).id,
      payload: { number: 15, title: byNo(15).title },
    }),
    act(u.leader, "deliverable_created", ago(3), {
      deliverableId: survey,
      payload: { title: "Final survey questionnaire" },
    }),
    act(u.bea, "task_moved", ago(0, 7), {
      taskId: byNo(4).id,
      payload: { number: 4, title: byNo(4).title, status: "for_review" },
    }),
    act(u.liza, "comment_added", ago(0, 6), {
      taskId: byNo(4).id,
      payload: { number: 4, title: byNo(4).title },
    }),
    act(u.bea, "submission_submitted", ago(0, 4), {
      deliverableId: ch2,
      submissionId: subBeaCh2,
      payload: { title: "Chapter 2 draft", version: 1 },
    }),
  ]

  const notifications: DemoDataset["notifications"] = [
    {
      userId: u.leader,
      projectId: p,
      kind: "submission_received",
      actorId: u.bea,
      deliverableId: ch2,
      submissionId: subBeaCh2,
      payload: { title: "Chapter 2 draft", version: 1 },
      createdAt: ago(0, 4),
    },
    {
      userId: u.leader,
      projectId: p,
      kind: "task_assigned",
      actorId: u.bea,
      taskId: byNo(6).id,
      payload: { number: 6, title: byNo(6).title },
      createdAt: ago(1, 3),
    },
    {
      userId: u.leader,
      projectId: p,
      kind: "task_assigned",
      actorId: u.jomar,
      taskId: byNo(14).id,
      payload: { number: 14, title: byNo(14).title },
      createdAt: ago(2, 1),
    },
    {
      userId: u.leader,
      projectId: p,
      kind: "submission_received",
      actorId: u.kristina,
      deliverableId: title,
      submissionId: subKristinaTitle,
      payload: { title: "Research title proposal", version: 1 },
      createdAt: ago(7),
      readAt: ago(6),
    },
  ]

  // Group chat: 15 messages over the last two days. Mentions are `@{id}` tokens; the last 3 are
  // unread for the shared Leader account.
  type C = Insert<typeof chatMessage>
  const c = (authorId: string, body: string, at: Date, over: Partial<C> = {}): C => ({
    projectId: p,
    authorId,
    body,
    createdAt: at,
    updatedAt: at,
    ...over,
  })
  const chat: DemoDataset["chat"] = [
    c(u.leader, "Good morning! Quick check on where we are this week.", ago(1, 6)),
    c(u.bea, "RRL is at 12 sources. I'll add the local studies tonight.", ago(1, 5.9)),
    c(u.jomar, "Survey draft is done, see #5", ago(1, 5.5)),
    c(
      u.liza,
      "Thanks, Jomar. Please follow the format here: https://apastyle.apa.org/style-grammar-guidelines",
      ago(1, 5),
    ),
    c(u.kristina, "I can help with the consent forms (#9).", ago(1, 4.8)),
    c(u.leader, `@{${u.kristina}} thank you! Let's aim for Friday.`, ago(1, 4.7), {
      mentions: [u.kristina],
    }),
    c(u.bea, "Who's free to pilot the survey on Thursday?", ago(1, 2)),
    c(u.jomar, "Me, after 3 PM.", ago(1, 1.9), { editedAt: ago(1, 1.8) }),
    c(u.kristina, "Same, after class.", ago(1, 1.8)),
    c(u.bea, "Sorry, wrong group.", ago(1, 1), { removedAt: ago(1, 0.9), removedById: u.bea }),
    c(u.leader, "Lab booking is still open, I'll handle #8.", ago(0, 5)),
    c(u.liza, "Remember to send me the questionnaire before the pilot.", ago(0, 4)),
    c(u.jomar, "Will do, Prof.", ago(0, 3.5)),
    c(u.bea, `@{${u.leader}} can you check my RRL summary when you have time?`, ago(0, 2), {
      mentions: [u.leader],
    }),
    c(u.kristina, "Consent forms are uploaded to the task.", ago(0, 1)),
  ]
  const chatReads: DemoDataset["chatReads"] = [
    { userId: u.leader, projectId: p, lastReadAt: ago(0, 4) },
  ]

  return {
    project: {
      name: DEMO_PROJECT_NAME,
      description: "Shared demo: a Grade 12 research group. Anyone can try it; it resets daily.",
      school: "San Roque National High School",
      section: "12-STEM A",
      template: "thesis",
      inviteEnabled: false,
      nextTaskNumber: tasks.length + 1,
    },
    members,
    tasks,
    checklist,
    comments,
    deliverables,
    submissions,
    versions,
    reviews,
    phases,
    milestones,
    rounds,
    ratings,
    reports,
    meetings,
    attendance,
    actionItems,
    decisions,
    proposals,
    proposalOptions,
    proposalAnswers,
    absenceNotices,
    activity: activityRows,
    lastSeen: [
      { userId: u.bea, at: ago(0, 3) },
      { userId: u.jomar, at: ago(1) },
      { userId: u.liza, at: ago(2) },
      { userId: u.kristina, at: ago(75) },
    ],
    notifications,
    chat,
    chatReads,
  }
}
