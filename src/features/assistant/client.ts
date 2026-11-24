// Cloudflare Workers AI REST client (server only). The token is read through src/env.ts and
// never logged or sent to the browser. Logs carry only the HTTP status and Cloudflare's ray id.
import { type ChatMessage, RESPONSE_SCHEMA } from "./service"

export const MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct"
export const TIMEOUT_MS = 20_000
export const MAX_TOKENS = 400

/** Cloudflare's daily free allocation is used up (HTTP 429, internal code 3036). */
export class AllocationExhausted extends Error {
  constructor() {
    super("allocation exhausted")
    this.name = "AllocationExhausted"
  }
}

export class ModelError extends Error {
  constructor(public status: number) {
    super(`model call failed (${status})`)
    this.name = "ModelError"
  }
}

export type ModelResult = {
  /** JSON mode returns an object; otherwise a string. Parsed by parseModelOutput. */
  response: unknown
  usage: { prompt_tokens?: number; completion_tokens?: number; neurons?: number } | null
}

type Config = { accountId: string; token: string }
type Fetch = typeof fetch

/** Per-call options for the co-pilot features (Ask Dueable uses the defaults). */
export type ModelOptions = {
  schema?: object
  maxTokens?: number
  /** Dev mock only: the reply to return when the token is "mock". */
  mock?: (messages: ChatMessage[]) => unknown
}

export function requestBody(messages: ChatMessage[], opts: ModelOptions = {}) {
  return {
    messages,
    max_tokens: opts.maxTokens ?? MAX_TOKENS,
    temperature: 0.2,
    response_format: {
      type: "json_schema",
      json_schema: opts.schema ?? RESPONSE_SCHEMA,
    },
  }
}

function log(status: number, ray: string | null, codes: number[] = []) {
  console.error("[assistant] model call failed", status, ray ?? "", codes.join(",") || "-")
}

/** Cloudflare's numeric error codes only (messages may echo input, so they're never logged). */
export function errorCodes(body: unknown): number[] {
  const errors = (body as { errors?: unknown } | null)?.errors
  return Array.isArray(errors)
    ? errors
        .map((e) => Number((e as { code?: unknown })?.code))
        .filter((n) => Number.isInteger(n))
        .slice(0, 5)
    : []
}

async function once(cfg: Config, messages: ChatMessage[], f: Fetch, opts: ModelOptions) {
  return f(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfg.accountId)}/ai/run/${MODEL}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(requestBody(messages, opts)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    },
  )
}

/** One call with a 20 s timeout; one retry on 5xx or timeout; no retry on 4xx. */
export async function runModel(
  cfg: Config,
  messages: ChatMessage[],
  f: Fetch = fetch,
  opts: ModelOptions = {},
): Promise<ModelResult> {
  if (isMockConfig(cfg)) {
    if (opts.mock) return mockCopilot(messages, opts.mock)
    return mockResult(messages)
  }
  let lastStatus = 0
  for (let attempt = 0; attempt < 2; attempt++) {
    let res: Response
    try {
      res = await once(cfg, messages, f, opts)
    } catch {
      lastStatus = 408 // timeout or network error: retry once
      log(lastStatus, null)
      continue
    }
    const ray = res.headers.get("cf-ray")
    if (res.ok) {
      const body = (await res.json().catch(() => null)) as {
        success?: boolean
        result?: { response?: unknown; usage?: ModelResult["usage"] }
      } | null
      if (!body?.success || body.result?.response === undefined) {
        log(res.status, ray, errorCodes(body))
        throw new ModelError(502)
      }
      return { response: body.result.response, usage: body.result.usage ?? null }
    }
    lastStatus = res.status
    const codes = errorCodes(await res.json().catch(() => null))
    log(res.status, ray, codes)
    if (res.status === 429) {
      if (codes.includes(3036)) throw new AllocationExhausted()
      throw new ModelError(429)
    }
    if (res.status < 500) throw new ModelError(res.status)
  }
  throw new ModelError(lastStatus || 500)
}

// --- Dev-only mock (look checks without a real token) ----------------------------------

/** Only when the token is literally "mock" outside production. */
export function isMockConfig(cfg: Config): boolean {
  return cfg.token === "mock" && process.env.NODE_ENV !== "production"
}

function mockCopilot(
  messages: ChatMessage[],
  reply: (messages: ChatMessage[]) => unknown,
): Promise<ModelResult> {
  const text = messages
    .map((m) => m.content)
    .join("\n")
    .toLowerCase()
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
  if (text.includes("mock error")) return wait(500).then(() => Promise.reject(new ModelError(500)))
  if (text.includes("mock resting")) {
    return wait(300).then(() => Promise.reject(new AllocationExhausted()))
  }
  return wait(900).then(() => ({
    response: reply(messages),
    usage: { prompt_tokens: Math.round(text.length / 4), completion_tokens: 200 },
  }))
}

function mockResult(messages: ChatMessage[]): Promise<ModelResult> {
  const q = (messages.at(-1)?.content ?? "").toLowerCase()
  const ctx = messages[0]?.content ?? ""
  const ids = [...ctx.matchAll(/\b((?:task|deliverable|meeting|member):[A-Z]?\d+)\b/g)].map(
    (m) => m[1],
  )
  const usage = { prompt_tokens: Math.round(ctx.length / 4), completion_tokens: 120 }
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
  if (q.includes("mock error")) return wait(800).then(() => Promise.reject(new ModelError(500)))
  if (q.includes("mock resting")) {
    return wait(400).then(() => Promise.reject(new AllocationExhausted()))
  }
  let answer: string
  if (q.includes("weather") || q.includes("mock nodata")) {
    answer = "I can't see that in this project's data."
  } else if (q.includes("ano") || q.includes("ko")) {
    answer = "(Mock) Ang overdue mo ay ang mga gawain sa ibaba:\n- #3 Survey (overdue ng 3 araw)"
  } else if (q.includes("summar") || q.includes("long")) {
    answer =
      "(Mock) Here's this month in short:\n" +
      "- 8 of 30 tasks are done; 4 are overdue, mostly in the Data gathering phase.\n" +
      "- Chapter 2 draft: 1 of 3 submitted, 1 waiting for review.\n" +
      "- Benedicto Cruz has 2 overdue tasks and 7 open; Ana Reyes is on track.\n" +
      "- 3 of 4 meetings were attended by most members; the next sync is tomorrow at 4:00 PM.\n" +
      "- Next deadline: Chapter 2 draft on Wed at 11:59 PM.\n\n" +
      "Overall the group is slightly behind on data gathering, so it may help to rebalance the survey tasks this week. A very long final paragraph follows to test wrapping and scrolling inside the panel on a narrow phone screen without cutting text off."
  } else {
    answer =
      "(Mock) Start with #6 Write Chapter 4 — it's due tomorrow — then revise the Chapter 2 draft."
  }
  return wait(1200).then(() => ({
    response: { answer, suggestions: ids.slice(0, 3) },
    usage,
  }))
}
