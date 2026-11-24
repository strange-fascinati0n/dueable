// Co-pilot caps (pure). All AI shares Ask Dueable's app-wide neuron budget per UTC day;
// each feature also has a per-project cap per Manila day (lower on the demo project).
import { APP_DAILY_NEURONS } from "@/features/assistant/service"
import type { CopilotFeature } from "@/server/db/schema"

/** Model calls per project per Manila day. Risk = 1 automatic + 3 manual refreshes. */
export const CAPS: Record<CopilotFeature, number> = { risk: 4, extract: 10, draft: 5 }
/** Demo project: same features, lower caps (risk = 1 automatic + 1 refresh). */
export const DEMO_CAPS: Record<CopilotFeature, number> = { risk: 2, extract: 3, draft: 2 }

/** Shown wherever AI is unavailable; the code-only version is shown instead. */
export const RESTING = "AI is resting until tomorrow; showing the basic version."
export const AI_LABEL = "AI suggestion · check before using"

export type CopilotBlock = "app" | "project" | "off"

export function capFor(feature: CopilotFeature, isDemo: boolean): number {
  return (isDemo ? DEMO_CAPS : CAPS)[feature]
}

/** Why a model call is skipped (fall back to code-only), or null when allowed. */
export function copilotBlocked(input: {
  feature: CopilotFeature
  isDemo: boolean
  enabled: boolean
  /** This project's calls for the feature today (Manila day). */
  used: number
  /** App-wide neurons today (UTC day). */
  appNeurons: number
}): CopilotBlock | null {
  if (!input.enabled) return "off"
  if (input.appNeurons >= APP_DAILY_NEURONS) return "app"
  if (input.used >= capFor(input.feature, input.isDemo)) return "project"
  return null
}

/** Manual risk refreshes left today (the first, automatic call is not a refresh). */
export function refreshesLeft(isDemo: boolean, used: number): number {
  const cap = capFor("risk", isDemo)
  return Math.max(0, cap - Math.max(used, 1))
}
