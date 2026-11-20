import { requireUser } from "@/server/authz"

// Every page below needs a signed-in, consented user. Each section renders its own shell.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  await requireUser()
  return children
}
