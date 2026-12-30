const BASE = "https://automatio.ai/api/v1"
const TRIES = 3

const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

/** A repeat after a server or network fault never starts a second task: the same `idempotencyKey` returns the first one. */
async function call(apiKey, path, body) {
  for (let attempt = 1; ; attempt++) {
    const last = attempt === TRIES
    let response
    try {
      response = await fetch(BASE + path, {
        method: body ? "POST" : "GET",
        headers: { authorization: `Bearer ${apiKey}`, ...(body && { "content-type": "application/json" }) },
        body: body && JSON.stringify(body),
        // The key goes to automatio.ai only.
        redirect: "error",
        signal: AbortSignal.timeout(60_000),
      })
    } catch {
      if (last) throw new Error("No answer from Automatio. Try again later.")
      await pause(attempt * 1000)
      continue
    }
    const answer = await response.json().catch(() => null)
    if (response.ok && typeof answer?.jobId === "string") {
      return {
        id: answer.jobId,
        status: answer.status,
        result: typeof answer.result === "string" ? answer.result : null,
        creditsSpent: answer.creditsSpent ?? 0,
        withheld: typeof answer.resultWithheld === "string",
      }
    }
    if (!last && (response.status === 429 || response.status >= 500)) {
      await pause(attempt * 1000)
      continue
    }
    const said = [answer?.error, answer?.remedy?.action].filter(text => typeof text === "string")
    throw new Error(said.join(" ") || `Automatio answered with status ${response.status}.`)
  }
}

export const startTask = (apiKey, goal, idempotencyKey) => call(apiKey, "/agent", { goal, idempotencyKey })
export const getTask = (apiKey, id) => call(apiKey, `/agent/${encodeURIComponent(id)}`)

/** Waits until the task ends and returns its answer. */
export async function answerOf(apiKey, task, { minutes, pollMs = 5000 }) {
  const end = Date.now() + minutes * 60_000
  let seen = task
  while (seen.status === "running") {
    if (Date.now() > end) throw new Error(`Task ${task.id} still runs after ${minutes} minutes. Its answer will be in Automatio.`)
    await pause(pollMs)
    seen = await getTask(apiKey, task.id)
  }
  if (seen.status === "completed" && seen.result && !seen.withheld) return seen.result
  const reason =
    seen.status === "awaiting_input" ? "has a question. Answer it in Automatio"
    : seen.withheld ? "is done, but Automatio does not hand its answer to this key"
    : `ended as ${seen.status}${seen.result ? `: ${seen.result}` : " without an answer"}`
  throw new Error(`Task ${task.id} ${reason}.`)
}
