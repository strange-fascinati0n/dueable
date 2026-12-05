"use client"

import { useEffect, useRef } from "react"
import { useShell } from "@/components/shell/shell-context"
import { AssistantChat } from "./assistant-chat"
import { useAssistantChat } from "./use-assistant-chat"

/** The Ask page: the panel's conversation, full page; it also takes command-bar questions. */
export function AskPage() {
  const { assistantOpen, setAssistantOpen } = useShell()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const chat = useAssistantChat({ active: true, consumeQuestions: true })

  // The panel isn't mounted here: a command-bar question is sent in this page instead.
  useEffect(() => {
    if (assistantOpen) setAssistantOpen(false)
  }, [assistantOpen, setAssistantOpen])

  return (
    <div className="flex min-h-[calc(100dvh-5rem)] flex-col max-md:-mb-24 md:-mb-6">
      <AssistantChat chat={chat} variant="page" inputRef={inputRef} />
    </div>
  )
}
