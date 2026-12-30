import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import { AutomatioClient } from "../src/modules/automatio/client.ts"

const real = globalThis.fetch
afterEach(() => {
  globalThis.fetch = real
})
function answers(...list: ([number, unknown] | Error)[]) {
  const calls: { url: string; init: RequestInit }[] = []
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    const next = list.shift()
    if (!next || next instanceof Error) throw next ?? new Error("no more answers")
    return new Response(JSON.stringify(next[1]), { status: next[0] })
  }) as typeof fetch
  return calls
}
const client = new AutomatioClient("k", 0)

test("a start is repeated after a fault, with the same key", async () => {
  const calls = answers(new Error("reset"), [500, {}], [202, { jobId: "j", status: "running", creditsSpent: 0 }])
  assert.equal((await client.startTask("g", "same-key")).id, "j")
  assert.equal(new Set(calls.map(c => c.init.body)).size, 1)
})

test("a billed call is not repeated after a fault", async () => {
  const calls = answers([500, {}], [200, {}])
  await assert.rejects(client.search("x"), /status 500/)
  assert.equal(calls.length, 1)
})

test("a refusal carries its reason and what to do", async () => {
  answers([402, { error: "No credits left.", remedy: { action: "Add credits." } }])
  await assert.rejects(client.getTask("j"), { message: "No credits left. Add credits.", status: 402 })
})

test("an id cannot leave its place in the address", async () => {
  const calls = answers([200, { jobId: "j", status: "completed" }])
  await client.getTask("../me")
  assert.ok(calls[0]?.url.endsWith("/agent/..%2Fme"))
})
