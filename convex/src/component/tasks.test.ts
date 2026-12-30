import { convexTest } from "convex-test"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { api } from "./_generated/api.js"
import schema from "./schema.js"

const modules = import.meta.glob("./**/*.ts")
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

/** In small steps, as in life: a look that got its answer cancels the safety look planned after it. */
const second = () => vi.advanceTimersByTime(1000)

let calls: { url: string; body?: { goal: string; idempotencyKey: string } }[] = []
function answer(...answers: (() => Response)[]) {
  calls = []
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : undefined })
    const next = answers.length > 1 ? answers.shift() : answers[0]
    if (!next) throw new Error("no answer planned")
    return next()
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv("AUTOMATIO_API_KEY", "made-up-key")
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

test("a task is started once, followed until its end, and found by its owner", async () => {
  const t = convexTest(schema, modules)
  answer(
    () => reply(202, { jobId: "job-1", status: "running", creditsSpent: 0 }),
    () => reply(200, { jobId: "job-1", status: "running", creditsSpent: 3 }),
    () => reply(200, { jobId: "job-1", status: "completed", result: "Done.", creditsSpent: 7 })
  )
  const id = await t.mutation(api.tasks.start, { goal: "  Look it up  ", owner: "user-1" })
  expect(await t.query(api.tasks.get, { id })).toMatchObject({ status: "queued", goal: "Look it up" })
  await t.finishAllScheduledFunctions(second, 1000)

  expect(calls.map(c => c.url.split("/v1")[1])).toEqual(["/agent", "/agent/job-1", "/agent/job-1"])
  expect(calls[0]?.body).toEqual({ goal: "Look it up", idempotencyKey: `convex-${id}` })
  const [task] = await t.query(api.tasks.list, { owner: "user-1" })
  expect(task).toMatchObject({ id, status: "completed", result: "Done.", creditsSpent: 7, url: "https://automatio.ai/chat/job-1" })
  expect(await t.query(api.tasks.list, { owner: "user-2" })).toEqual([])
})

test("a refused key ends the task with Automatio's own words", async () => {
  const t = convexTest(schema, modules)
  answer(() => reply(401, { error: "Invalid API key" }))
  const id = await t.mutation(api.tasks.start, { goal: "x" })
  await t.finishAllScheduledFunctions(second, 1000)
  expect(await t.query(api.tasks.get, { id })).toMatchObject({ status: "failed", error: "Invalid API key" })
  expect(calls).toHaveLength(1)
})

test("a removed task is not followed any more", async () => {
  const t = convexTest(schema, modules)
  answer(() => reply(202, { jobId: "job-1", status: "running", creditsSpent: 0 }))
  const id = await t.mutation(api.tasks.start, { goal: "x" })
  await t.mutation(api.tasks.remove, { id })
  await t.finishAllScheduledFunctions(second, 1000)
  expect(await t.query(api.tasks.get, { id })).toBeNull()
  expect(calls).toHaveLength(0)
})

test("a task that never ends is given up after a day", async () => {
  const t = convexTest(schema, modules)
  answer(() => reply(200, { jobId: "job-1", status: "awaiting_input", creditsSpent: 1 }))
  const id = await t.mutation(api.tasks.start, { goal: "x" })
  await t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(20_000), 20_000)
  expect(await t.query(api.tasks.get, { id })).toMatchObject({
    status: "failed",
    error: "The task did not end within a day. Look at it in Automatio.",
  })
  expect(calls.length).toBeLessThan(1500)
})

test("an empty goal is refused", async () => {
  const t = convexTest(schema, modules)
  await expect(t.mutation(api.tasks.start, { goal: " " })).rejects.toThrow("Give the agent a goal.")
})
