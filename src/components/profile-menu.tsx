"use client"

import { LogOut, Monitor, Moon, Shield, ShieldCheck, Sun, UserRound } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { UserAvatar } from "@/components/user-avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { authClient } from "@/lib/auth-client"

export type MenuUser = {
  name: string
  email: string
  image?: string | null
  isAdmin: boolean
  isDemo?: boolean
}

export function useSignOut() {
  const router = useRouter()
  return async () => {
    await authClient.signOut()
    router.replace("/sign-in")
    router.refresh()
  }
}

export function ThemeRadio() {
  const { theme, setTheme } = useTheme()
  return (
    <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={setTheme}>
      <DropdownMenuRadioItem value="light">
        <Sun className="size-4" aria-hidden /> Light
      </DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="dark">
        <Moon className="size-4" aria-hidden /> Dark
      </DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="system">
        <Monitor className="size-4" aria-hidden /> System
      </DropdownMenuRadioItem>
    </DropdownMenuRadioGroup>
  )
}

export function ProfileMenu({ user }: { user: MenuUser }) {
  const signOut = useSignOut()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full" aria-label="Profile menu">
          <UserAvatar name={user.name} image={user.image} className="size-8" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
          <span className="truncate font-semibold" title={user.name}>
            {user.name}
          </span>
          <span
            className="truncate text-xs text-muted-foreground"
            title={user.isDemo ? undefined : user.email}
          >
            {user.isDemo ? "Shared demo account" : user.email}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Theme
        </DropdownMenuLabel>
        <ThemeRadio />
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/privacy">
            <Shield className="size-4" aria-hidden /> Privacy Notice
          </Link>
        </DropdownMenuItem>
        {user.isAdmin ? (
          <DropdownMenuItem asChild>
            <Link href="/admin/users">
              <ShieldCheck className="size-4" aria-hidden /> Admin
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/account">
            <UserRound className="size-4" aria-hidden /> Account
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut className="size-4" aria-hidden /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
