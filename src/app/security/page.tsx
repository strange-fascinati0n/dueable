import type { Metadata } from "next"
import Link from "next/link"
import { Logo } from "@/components/logo"
import { env } from "@/env"
import { contactEmail } from "@/server/auth-rules"

export const metadata: Metadata = { title: "How we protect your data" }

// Public page (no sign-in). Every line here must be true in the code or docs/ops.md; nothing
// planned is described as done (see "What we don't have yet").
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lead">{title}</h2>
      {children}
    </section>
  )
}

export default function SecurityPage() {
  const contact = contactEmail(env.ADMIN_EMAILS)

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <Link href="/" className="self-start">
        <Logo />
      </Link>
      <header className="flex flex-col gap-2">
        <h1 className="text-display">How we protect your data</h1>
        <p className="text-muted-foreground">
          Dueable is a free prototype made for a contest. This page lists, in plain words, the
          protections it has today and the ones it doesn&apos;t have yet.
        </p>
      </header>

      <Section title="Signing in">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            You sign in only with Google. Dueable has no passwords of its own, so there is no
            Dueable password to steal or guess. Turn on 2-Step Verification in your Google account
            for extra safety.
          </li>
          <li>
            Account › Where you&apos;re signed in lists your devices; you can sign any of them out.
            When a new device signs in, you get a bell alert, and these alerts can&apos;t be turned
            off.
          </li>
          <li>
            Deleting your account, archiving a project and changing someone&apos;s role ask you to
            pick your Google account again if you signed in more than 10 minutes ago.
          </li>
        </ul>
      </Section>

      <Section title="Who can see what">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Every page and action checks your role in that project on our server, not only in your
            browser. People outside a project get a plain &ldquo;not found&rdquo;.
          </li>
          <li>
            Emails are shown only to Leaders and Advisers of a project you share. Uploaded files and
            reviews are shown only to the person who submitted them and the project&apos;s Leaders
            and Advisers.
          </li>
          <li>
            Leaders have a Team › Activity log of role changes, removals, archiving, invite link
            changes and project exports.
          </li>
          <li>
            Your own settings are in Account › Privacy and your data: hide your photo, keep your
            tasks out of the AI, turn off kinds of bell notifications, and download your data.
          </li>
        </ul>
      </Section>

      <Section title="Files">
        <p>
          Files are kept in a private store (Cloudflare R2) that can&apos;t be browsed. Each
          download first passes the same permission check, then opens through a link that stops
          working after 5 minutes. Exports and &ldquo;Download my data&rdquo; use the same checks
          and links, and the ZIP file is made in your own browser.
        </p>
      </Section>

      <Section title="Connections and storage">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>Every page is served over HTTPS (encrypted).</li>
          <li>
            Pages send browser security headers that block other sites from embedding Dueable and
            limit where a page may load scripts and data from.
          </li>
          <li>
            The website runs on Vercel and the database on Neon, both in Singapore; files are in
            Cloudflare R2 in the Asia-Pacific region.
          </li>
          <li>
            Your database is backed up every week (encrypted, kept 4 weeks). Uploaded files are
            stored once in Cloudflare R2.
          </li>
          <li>
            If a Leader connects Google Calendar, the Google access tokens are stored encrypted.
          </li>
        </ul>
      </Section>

      <Section title="Limits against misuse">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>Sign-in requests: 60 a minute.</li>
          <li>Joining with an invite code: 10 tries every 10 minutes.</li>
          <li>Group chat: 10 messages a minute.</li>
          <li>Ask Dueable: 20 questions a day per person.</li>
          <li>Project exports and &ldquo;Download my data&rdquo;: 5 a day per person.</li>
        </ul>
      </Section>

      <Section title="Logs">
        <p>Our error logs record ID numbers only, never names, emails, file names or comments.</p>
      </Section>

      <Section title="The AI">
        <p>
          Ask Dueable and the co-pilot helpers send Cloudflare Workers AI only the project data the
          feature needs: task and deliverable titles, dates, statuses, people&apos;s display names
          and progress numbers, and, for meeting minutes, the notes a Leader pastes. They never send
          email addresses, files or file names, comments, chat messages, reviews or peer ratings. If
          you turn on &ldquo;Keep my tasks out of the AI&rdquo;, your tasks, your name and your
          numbers are left out too. Details are in the{" "}
          <Link className="text-primary underline-offset-4 hover:underline" href="/privacy">
            Privacy Notice
          </Link>
          .
        </p>
      </Section>

      <Section title="What we don't have yet">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>Our own email domain, so Dueable sends no emails; alerts are in the bell only.</li>
          <li>An outside security review or certification.</li>
        </ul>
      </Section>

      <Section title="Report a problem">
        <p>
          Found a security problem or something that looks wrong? Email{" "}
          {contact ? (
            <a
              className="text-primary underline-offset-4 hover:underline"
              href={`mailto:${contact}`}
            >
              {contact}
            </a>
          ) : (
            "the Dueable team"
          )}
          . Please don&apos;t test it on other people&apos;s data.
        </p>
      </Section>
    </main>
  )
}
