import { redirect } from "next/navigation"
import { requireUser } from "@/server/authz"

// Signed out → /sign-in (proxy + requireUser); signed in → last project or /projects.
export default async function RootPage() {
  await requireUser()
  redirect("/projects")
}
