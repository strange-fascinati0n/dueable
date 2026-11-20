import Link from "next/link"
import { Logo } from "@/components/logo"
import { ProfileMenu } from "@/components/profile-menu"
import { requireUser } from "@/server/authz"
import { canGlobal } from "@/server/permissions"

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const me = await requireUser()
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-[1280px] items-center justify-between gap-3 px-4">
          <Link href="/projects" aria-label="Dueable home">
            <Logo />
          </Link>
          <ProfileMenu
            user={{
              name: me.name,
              email: me.email,
              image: me.image,
              isAdmin: canGlobal(me.role, "admin.users"),
            }}
          />
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6">{children}</main>
    </div>
  )
}
