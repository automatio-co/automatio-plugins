import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import { search } from "../src/api.ts"
import { problemOf } from "../src/problem.ts"
import { watchTask } from "../src/watch.ts"

const real = globalThis.fetch
afterEach(() => {
  globalThis.fetch = real
})
function answers(...list: [number, unknown][]) {
  const bodies: string[] = []
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    bodies.push(String(init.body ?? ""))
    const [status, body] = list.shift() ?? [500, {}]
    return new Response(JSON.stringify(body), { status })
  }) as typeof fetch
  return bodies
}
const signal = new AbortController().signal
const watch = () =>
  watchTask({ key: "k", request: { goal: "g", idempotencyKey: "i" }, jobId: null, signal, onUpdate: () => {}, wait: async () => {} })

test("a task is followed to its end", async () => {
  answers([202, { jobId: "j", status: "running" }], [200, { jobId: "j", status: "completed", result: "x", creditsSpent: 2 }])
  assert.equal((await watch()).result, "x")
})

test("a start that fails on the server is repeated with the same key", async () => {
  const bodies = answers([500, {}], [200, { jobId: "j", status: "completed", result: "x" }])
  await watch()
  assert.equal(bodies[0], bodies[1])
})

test("a refusal says what to do", async () => {
  answers([402, { error: "No credits left", remedy: { action: "Add credits." } }])
  await assert.rejects(watch(), /No credits left. Add credits./)
})

test("a result with an address that is not a web address is dropped", async () => {
  answers([200, { success: true, data: { results: [{ title: "a", url: "javascript:alert(1)" }, { title: "b", url: "https://b.c" }] } }])
  assert.deepEqual((await search("k", "q", signal)).map(r => r.title), ["b"])
})

test("a question from the agent is not shown as an answer", () => {
  assert.match(
    problemOf({ jobId: "j", status: "awaiting_input", result: null, creditsSpent: 0, spendLimit: null, stoppedAtLimit: false, withheld: false }) ?? "",
    /has a question/
  )
})
