"use server"

import { type ActionResult, ActionError, runAction } from "@/server/action"
import { assertNotDemo, assertWritable, requireActionUser } from "@/server/authz"
import { getPrefs, savePrefs } from "./queries"
import { applySetting, type Prefs, settingInput, settingToast } from "./service"

/** One switch on Account › Privacy, saved on change. Returns the toast and the new settings. */
export async function savePrivacySetting(
  input: unknown,
): Promise<ActionResult<{ message: string; prefs: Prefs }>> {
  return runAction(async () => {
    const me = await requireActionUser()
    assertNotDemo(me, "account.privacy")
    assertWritable()
    const parsed = settingInput.safeParse(input)
    if (!parsed.success) throw new ActionError("That setting couldn't be saved.")
    const prefs = applySetting(await getPrefs(me.id), parsed.data)
    await savePrefs(me.id, prefs)
    return { message: settingToast(parsed.data), prefs }
  })
}
