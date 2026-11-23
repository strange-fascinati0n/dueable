import { afterEach, describe, expect, it, vi } from "vitest"
import { AllocationExhausted, MAX_TOKENS, MODEL, ModelError, runModel, TIMEOUT_MS } from "./client"

const cfg = { accountId: "acc123", token: "tok-secret" }
const messages = [
  { role: "system" as const, content: "S" },
  { role: "user" as const, content: "Q" },
]

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "cf-ray": "ray-1" } })
const ok = () =>
  json(200, {
    success: true,
    result: {
      response: { answer: "A", suggestions: [] },
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    },
  })

afterEach(() => vi.restoreAllMocks())

describe("Workers AI client", () => {
  it("sends the model, messages, JSON mode, max tokens and bearer token to the REST endpoint", async () => {
    const f = vi.fn().mockResolvedValue(ok())
    const res = await runModel(cfg, messages, f)
    expect(res).toEqual({
      response: { answer: "A", suggestions: [] },
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    })
    const [url, init] = f.mock.calls[0]
    expect(url).toBe(`https://api.cloudflare.com/client/v4/accounts/acc123/ai/run/${MODEL}`)
    expect(init.method).toBe("POST")
    expect(init.headers.Authorization).toBe("Bearer tok-secret")
    expect(init.signal).toBeInstanceOf(AbortSignal)
    const body = JSON.parse(init.body)
    expect(body.messages).toEqual(messages)
    expect(body.max_tokens).toBe(MAX_TOKENS)
    expect(body.response_format.type).toBe("json_schema")
    expect(body.response_format.json_schema.required).toEqual(["answer", "suggestions"])
    expect(TIMEOUT_MS).toBe(20_000)
  })

  it("retries once on 5xx, then succeeds", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const f = vi.fn().mockResolvedValueOnce(json(503, {})).mockResolvedValueOnce(ok())
    await expect(runModel(cfg, messages, f)).resolves.toMatchObject({ response: { answer: "A" } })
    expect(f).toHaveBeenCalledTimes(2)
  })

  it("gives up after one retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const f = vi.fn().mockResolvedValue(json(500, {}))
    await expect(runModel(cfg, messages, f)).rejects.toBeInstanceOf(ModelError)
    expect(f).toHaveBeenCalledTimes(2)
  })

  it("retries once on a timeout", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const f = vi
      .fn()
      .mockRejectedValueOnce(new DOMException("timed out", "TimeoutError"))
      .mockResolvedValueOnce(ok())
    await expect(runModel(cfg, messages, f)).resolves.toBeTruthy()
    expect(f).toHaveBeenCalledTimes(2)
  })

  it("does not retry on 4xx", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const f = vi.fn().mockResolvedValue(json(400, { errors: [{ code: 3003 }] }))
    await expect(runModel(cfg, messages, f)).rejects.toMatchObject({ status: 400 })
    expect(f).toHaveBeenCalledTimes(1)
  })

  it("429 with code 3036 means the free daily allocation is used up", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const f = vi.fn().mockResolvedValue(json(429, { success: false, errors: [{ code: 3036 }] }))
    await expect(runModel(cfg, messages, f)).rejects.toBeInstanceOf(AllocationExhausted)
    expect(f).toHaveBeenCalledTimes(1)
  })

  it("logs only status and ray id, never the token or the prompt", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    const f = vi.fn().mockResolvedValue(json(400, {}))
    await runModel(cfg, messages, f).catch(() => {})
    const logged = JSON.stringify(err.mock.calls)
    expect(logged).toContain("400")
    expect(logged).toContain("ray-1")
    expect(logged).not.toContain("tok-secret")
    expect(logged).not.toContain('"Q"')
  })

  it("logs Cloudflare's numeric error codes, never their messages", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    const f = vi
      .fn()
      .mockResolvedValue(json(404, { errors: [{ code: 7003, message: "secret-ish text" }] }))
    await runModel(cfg, messages, f).catch(() => {})
    const logged = JSON.stringify(err.mock.calls)
    expect(logged).toContain("7003")
    expect(logged).not.toContain("secret-ish")
  })

  it("unsuccessful body is an error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const f = vi.fn().mockResolvedValue(json(200, { success: false, errors: [] }))
    await expect(runModel(cfg, messages, f)).rejects.toBeInstanceOf(ModelError)
  })
})
