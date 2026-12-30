/** The calls this plugin makes to Automatio, and how a refusal becomes words. */

export const SITE = "https://automatio.ai"
export const KEYS_PAGE = `${SITE}/integrations?tab=api-keys`

export type TaskStatus = "running" | "awaiting_input" | "completed" | "failed" | "cancelled"

export interface Task {
  jobId: string
  status: TaskStatus
  result: string | null
  creditsSpent: number
  /** The most the task may spend, when Automatio says so. */
  spendLimit: number | null
  /** The task stopped at its spending limit, so the answer may be incomplete. */
  stoppedAtLimit: boolean
  /** Automatio finished but does not hand the answer to this key. */
  withheld: boolean
}

/** Automatio answered with a refusal. */
export class ApiError extends Error {
  readonly status: number
  readonly retryAfterMs: number | null
  constructor(
    message: string,
    status: number,
    retryAfterMs: number | null
  ) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.retryAfterMs = retryAfterMs
  }
}

/** No answer arrived. The request may or may not have reached Automatio. */
export class ConnectionError extends Error {
  constructor() {
    super("No answer from Automatio. Check your internet connection.")
    this.name = "ConnectionError"
  }
}

type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value)

function refusal(response: Response, body: unknown): ApiError {
  const said =
    isObject(body) && typeof body.error === "string"
      ? body.error
      : `Automatio answered with status ${response.status}.`
  const remedy = isObject(body) && isObject(body.remedy) ? body.remedy.action : undefined
  const message = typeof remedy === "string" ? `${said.replace(/[.!]?$/, ".")} ${remedy}` : said
  const seconds = Number(response.headers.get("retry-after"))
  return new ApiError(message, response.status, seconds > 0 ? seconds * 1000 : null)
}

export async function call(key: string, path: string, signal: AbortSignal, body?: Json): Promise<Json> {
  let response: Response
  let answer: unknown
  try {
    response = await fetch(`${SITE}/api/v1${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${key}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      credentials: "omit",
      signal,
    })
    const text = await response.text()
    try {
      answer = JSON.parse(text)
    } catch {
      answer = null
    }
  } catch (error) {
    if (signal.aborted) throw error
    throw new ConnectionError()
  }
  if (!response.ok) throw refusal(response, answer)
  if (!isObject(answer)) {
    throw new ApiError("Automatio sent an answer this plugin cannot read.", 502, null)
  }
  return answer
}

const STATUSES: readonly string[] = [
  "running",
  "awaiting_input",
  "completed",
  "failed",
  "cancelled",
] satisfies TaskStatus[]

function toTask(answer: Json): Task {
  if (typeof answer.jobId !== "string" || !STATUSES.includes(String(answer.status))) {
    throw new ApiError("Automatio sent an answer this plugin cannot read.", 502, null)
  }
  const budget = isObject(answer.budget) ? answer.budget : {}
  const limit = answer.runBudgetCredits ?? budget.capCredits
  return {
    jobId: answer.jobId,
    status: answer.status as TaskStatus,
    result: typeof answer.result === "string" ? answer.result : null,
    creditsSpent: typeof answer.creditsSpent === "number" ? answer.creditsSpent : 0,
    spendLimit: typeof limit === "number" ? limit : null,
    stoppedAtLimit: budget.reached === true,
    withheld: typeof answer.resultWithheld === "string",
  }
}

/** Free. Throws when the key is wrong. Says whether it may run tasks. */
export async function checkKey(key: string, signal: AbortSignal): Promise<{ tasks: boolean }> {
  const answer = await call(key, "/me", signal)
  const capabilities = isObject(answer.capabilities) ? answer.capabilities : {}
  const agent = isObject(capabilities.agent) ? capabilities.agent : {}
  return { tasks: agent.granted === true }
}

async function tool(key: string, name: string, body: Json, signal: AbortSignal): Promise<Json> {
  const answer = await call(key, `/tools/${name}`, signal, body)
  if (answer.success === false || !isObject(answer.data)) {
    const said = typeof answer.error === "string" ? answer.error : "Automatio sent an answer without data."
    throw new ApiError(said, 502, null)
  }
  return answer.data
}

const words = (value: unknown): string => (typeof value === "string" ? value : "")

export interface Found {
  title: string
  url: string
  description: string
}

export async function search(key: string, query: string, signal: AbortSignal): Promise<Found[]> {
  const { results } = await tool(key, "web_search", { query }, signal)
  return (Array.isArray(results) ? results : [])
    .filter(isObject)
    .map(r => ({ title: words(r.title) || words(r.url), url: words(r.url), description: words(r.description) }))
    // A result is drawn as a link, so only web addresses may pass.
    .filter(r => /^https?:\/\//i.test(r.url))
}

export async function readPage(
  key: string,
  url: string,
  signal: AbortSignal
): Promise<{ title: string; content: string }> {
  const page = await tool(key, "web_read_url", { url }, signal)
  return { title: words(page.title), content: words(page.content) }
}

export interface TaskRequest {
  goal: string
  /** The same value on a retry returns the same task, so nothing is paid twice. */
  idempotencyKey: string
  /** An earlier task to continue. */
  conversationId?: string
}

export async function startTask(key: string, request: TaskRequest, signal: AbortSignal): Promise<Task> {
  return toTask(await call(key, "/agent", signal, { ...request }))
}

export async function getTask(key: string, jobId: string, signal: AbortSignal): Promise<Task> {
  return toTask(await call(key, `/agent/${encodeURIComponent(jobId)}`, signal))
}
