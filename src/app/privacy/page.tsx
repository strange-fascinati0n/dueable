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
            What you add to projects: project names, tasks, comments, links, files you submit and
            reviews.
          </li>
          <li>
            Basic sign-in records (when you signed in, from which browser) to keep your account
            safe.
          </li>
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
          <li>People in your project see your name and photo.</li>
          <li>Only the project&apos;s Leaders and Advisers see your email address.</li>
          <li>
            Files you submit and the reviews on them are seen only by you and the project&apos;s
            Leaders and Advisers.
          </li>
          <li>The Dueable team can see accounts to keep the service working.</li>
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">Where it is stored</h2>
        <p>
          On Vercel (the website), Neon (the database) and Cloudflare R2 (submitted files), in the
          Singapore region. Files are kept private; download links work for 5 minutes only.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lead">How long</h2>
        <p>Until the project is archived and the prototype ends. Then the data is deleted.</p>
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
