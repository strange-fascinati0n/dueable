import {
  BarChart3,
  Briefcase,
  CalendarDays,
  Home,
  MessagesSquare,
  Sparkles,
  Users,
} from "lucide-react"
import type { Area } from "./nav-model"

/** One icon per area (sidebar, phone bar, command bar, Home cards). */
export const AREA_ICON: Record<Area, typeof Home> = {
  home: Home,
  work: Briefcase,
  calendar: CalendarDays,
  chat: MessagesSquare,
  insights: BarChart3,
  team: Users,
  ask: Sparkles,
}
