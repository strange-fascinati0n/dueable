import type { Metadata } from "next"
import Link from "next/link"
import { Logo } from "@/components/logo"
import { env } from "@/env"
import { contactEmail } from "@/server/auth-rules"

export const metadata: Metadata = { title: "Privacy Notice" }

export default function PrivacyPage() {
  const contact = contactEmail(env.ADMIN_EMAILS)

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <div
        hidden
        dangerouslySetInnerHTML={{
          __html:
            "<!-- Draft — owner must check against the Philippine Data Privacy Act of 2012 (RA 10173) before real use. -->",
        }}
      />
      <Link href="/" className="self-start">
        <Logo />
      </Link>
      <header className="flex flex-col gap-2">
        <h1 className="text-display">Privacy Notice</h1>
        <p className="text-muted-foreground">
          Dueable is a free prototype made for a contest. This notice explains, in plain words, what
          we collect and why.
        </p>
      </header>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">What we collect</h2>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            From your Google account: your name, email address and profile photo. Nothing else.
          </li>
          <li>
            If you add them on your Account page: a nickname and your own profile photo. The photo
            is cropped and re-saved in your browser before upload, so location and camera details in
            the original file are removed.
          </li>
          <li>
            What you add to projects: project names, tasks, comments, chat messages, links, files
            you submit and reviews.
          </li>
          <li>
            Basic sign-in records (when you signed in, from which browser) to keep your account
            safe.
          </li>
          <li>
            Your browser and type of device (for example &ldquo;Chrome on Android&rdquo;), so you
            can see where you&apos;re signed in and get a bell when a new kind of device signs in.
            We don&apos;t keep your IP address for this.
          </li>
          <li>The day you last used Dueable.</li>
        </ul>
        <p>We never ask for your birthday, phone number, school ID or address.</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">Why</h2>
        <p>
          Only to run Dueable: to sign you in, show your group who is doing what, collect
          deliverables and let your leader and adviser review them. We do not sell your data or show
          ads.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">Who sees it</h2>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            People in your project see your name (or nickname) and photo. Leaders and Advisers also
            see your full Google name next to a nickname. Your uploaded photo is shown only to
            people who share a project with you.
          </li>
          <li>
            Everyone in a project can read its chat. If a message is removed, its text is no longer
            shown to anyone (it stays in our records like other group work).
          </li>
          <li>Only the project&apos;s Leaders and Advisers see your email address.</li>
          <li>
            A project&apos;s school and section are optional details its Leaders add; everyone in
            the project sees them. Project health and status are project totals, with no names. Only
            Leaders and Advisers see each person&apos;s numbers in Home&apos;s Table.
          </li>
          <li>
            Files you submit and the reviews on them are seen only by you and the project&apos;s
            Leaders and Advisers.
          </li>
          <li>
            Reasons you give for missing a meeting are shown only to the project&apos;s Leaders.
          </li>
          <li>
            Only you see where you&apos;re signed in. A project&apos;s Leaders see if you
            haven&apos;t used Dueable for 60 days or more, and the project&apos;s Activity log (role
            changes, who joined or left, archive and invite link changes).
          </li>
          <li>The Dueable team can see accounts to keep the service working.</li>
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">Where it is stored</h2>
        <p>
          On Vercel (the website) and Neon (the database) in Singapore, and Cloudflare R2 (submitted
          files) in the Asia-Pacific region. Files are kept private; download links work for 5
          minutes only. Weekly encrypted database backups are kept in Cloudflare R2 and deleted
          after 28 days.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">How we protect your data</h2>
        <p>
          Sign-in is only through Google, every page and action checks your role on our server,
          files open through links that expire after 5 minutes, and our logs keep ID numbers only.
          The full list, including what we don&apos;t have yet, is on{" "}
          <Link className="text-primary underline-offset-4 hover:underline" href="/security">
            How we protect your data
          </Link>
          .
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">Your privacy settings</h2>
        <p>Under Account › Privacy and your data you can:</p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Hide your photo: everyone else sees your initials instead of your uploaded or Google
            photo.
          </li>
          <li>
            Keep your tasks out of the AI: tasks assigned to you, your name and your progress
            numbers are left out of everything Dueable sends to the AI, for everyone in your
            projects (you too). Basic warnings worked out by the app still show your tasks. Text
            people write themselves (meeting notes pasted for minutes, recorded decisions and
            minutes, earlier Ask Dueable messages) may still mention you, and project-wide totals
            still count your work without your name.
          </li>
          <li>
            Turn off kinds of bell notifications (deadlines, assignments, reviews, meetings, chat
            mentions, early warnings). New sign-in alerts can&apos;t be turned off.
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">Downloads and exports</h2>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Download my data: a ZIP file with your profile and what you made or were given (your
            projects and roles, tasks, comments, submissions and their reviews, meetings, chat
            messages you sent, peer ratings you gave, your Ask Dueable history) and your own
            uploaded files and photo. It never includes other people&apos;s emails, files or
            ratings.
          </li>
          <li>
            A project&apos;s Leaders can export it as spreadsheets, with or without the uploaded
            files. The export includes members&apos; names and emails, tasks, comments,
            deliverables, submissions and reviews, meetings and attendance, decisions, reports and
            the group chat (removed messages left out). It never includes peer ratings, Ask Dueable
            history or reasons for missing a meeting. Each export shows in the project&apos;s
            Activity log.
          </li>
          <li>The ZIP file is made in your own browser. Each person can download up to 5 a day.</li>
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">How long</h2>
        <p>Until the project is archived and the prototype ends. Then the data is deleted.</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">Deleting your account</h2>
        <p>
          You can delete your account yourself under Account → Delete my account. Your name,
          nickname, email, photo and Google sign-in are erased right away. Your tasks, comments and
          submissions (including files) stay in your groups as “Deleted user”, so your group keeps
          its work. Tasks you hadn&apos;t finished go back to unassigned. This can&apos;t be undone;
          you can sign in with Google again later as a new account.
        </p>
        <p>
          If you are the only Leader of an active project, make someone else Leader or archive the
          project first.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">Google Calendar (optional)</h2>
        <p>
          A project Leader can choose to connect their own Google Calendar from the Account page.
          Only then do we ask Google for permission to add and change events on that Leader&apos;s
          calendar. When the Leader schedules a meeting with a Meet link, we send Google only the
          meeting title, its start and end time, and a link back to the meeting in Dueable. We never
          send the agenda, minutes, attendance or anyone&apos;s name or email, and we never invite
          other people: members see the meeting and its link only inside Dueable. The Leader can
          disconnect anytime on the Account page (this also revokes our access at Google), or remove
          Dueable from their Google Account&apos;s third-party access settings.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">AI assistant (Ask Dueable)</h2>
        <p>
          When you use Ask Dueable inside a project, we send your question, your last few saved
          messages in that project, and the project data your role can already see (task and
          deliverable titles, dates, statuses, people&apos;s names and progress numbers, the
          decisions recorded in meetings and the minutes of the two latest meetings, with links and
          email addresses removed) to Cloudflare Workers AI, only to write the answer. We never send
          email addresses, files or file names, comments, chat messages, reviews, peer ratings,
          meeting places or links, or reasons for missing a meeting. If someone turned on
          &ldquo;Keep my tasks out of the AI&rdquo;, their tasks, name and numbers are left out.
          Cloudflare doesn&apos;t keep the question or answer after replying and doesn&apos;t use
          them to train AI. Dueable keeps your questions and answers for 90 days so you can come
          back to them; only you can see them, and &ldquo;Clear my history&rdquo; deletes them at
          any time. They are also deleted when you leave or are removed from the project, or delete
          your account. The shared demo saves nothing. Answers can be wrong, so check before acting.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">AI co-pilot helpers</h2>
        <p>
          Dueable uses AI in Ask Dueable and three co-pilot helpers; a Leader confirms every change.
          The helpers use the same Cloudflare Workers AI service and send only what each one needs:
        </p>
        <ul className="list-disc pl-5">
          <li>
            Delay warnings (Leaders and Advisers): task numbers, titles, statuses, due dates,
            people&apos;s display names, how many open items they have, and the risk level and
            possible helpers the app computed.
          </li>
          <li>
            Meeting minutes: the rough notes a Leader pastes, the project members&apos; names and
            the meeting date, only when the Leader taps &ldquo;Generate&rdquo;. Nothing is stored
            except the minutes, decisions and tasks the Leader saves.
          </li>
          <li>
            Report summaries: the numbers and titles the report already shows (tasks done, on-time
            and late counts, deliverables approved or returned, open and overdue counts, phases,
            meetings and attendance where the report shows it, next deadlines).
          </li>
        </ul>
        <p>
          The helpers never send email addresses, files or file names, comments, chat messages,
          reviews, peer ratings or meeting places and links. AI output is always a suggestion:
          nothing is created, reassigned or saved until a Leader asks for it, and AI never grades,
          scores or ranks anyone. We don&apos;t keep prompts or replies, except today&apos;s delay
          warnings, report summaries (a one-click report keeps its summary marked &ldquo;not
          reviewed yet&rdquo; until a Leader reviews it) and the minutes a Leader saves.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">Demo</h2>
        <p>
          “Try the demo” opens a shared demo account with made-up teammates. Everyone who tries the
          demo sees the same project, so anything you type there is visible to other visitors until
          it resets once a day. Please don&apos;t enter personal data in the demo. File uploads are
          turned off there, and we don&apos;t collect anything about you beyond the basic sign-in
          record.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">Under 18?</h2>
        <p>If you are under 18, please make sure your parent or guardian knows you use Dueable.</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">Your rights and contact</h2>
        <p>
          You can ask to see, correct or delete your data. Email{" "}
          {contact ? (
            <a
              className="text-primary underline-offset-4 hover:underline"
              href={`mailto:${contact}`}
            >
              {contact}
            </a>
          ) : (
            "the Dueable team"
          )}{" "}
          and we will reply as soon as we can.
        </p>
      </section>
    </main>
  )
}
