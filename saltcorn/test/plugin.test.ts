import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import Module, { createRequire } from "node:module"
import { mock, test } from "node:test"

// Saltcorn's own modules, as small as this plugin needs them.
const crashes: { message: string; headers: Record<string, unknown> }[] = []
const tenants: string[] = []
const saltcorn: Record<string, unknown> = {
  "@saltcorn/data/models/workflow": class { constructor(options: object) { Object.assign(this, options) } },
  "@saltcorn/data/models/form": class { constructor(options: object) { Object.assign(this, options) } },
  "@saltcorn/data/models/crash": { create: async (e: Error, r: { headers: Record<string, unknown> }) => crashes.push({ message: e.message, headers: r.headers }) },
  "@saltcorn/data/utils": {
    interpolate: (s: string, row: Record<string, unknown>) => s.replace(/\{\{! ?(\w+) ?\}\}/g, (_, name) => String(row[name])),
  },
  "@saltcorn/data/db": {
    getTenantSchema: () => "public",
    runWithTenant: (tenant: string, run: () => Promise<unknown>) => { tenants.push(tenant); return run() },
  },
}
const loader = Module as unknown as { _load: (name: string, ...rest: unknown[]) => unknown }
const load = loader._load
loader._load = (name, ...rest) => (name in saltcorn ? saltcorn[name] : load(name, ...rest))
const plugin = createRequire(import.meta.url)("../dist/index.js")

const sent: Record<string, unknown>[] = []
function agent(...looks: object[]) {
  sent.length = 0
  globalThis.fetch = async (_url, init) => {
    if (init?.method === "POST") {
      sent.push(JSON.parse(String(init.body)))
      return new Response(JSON.stringify({ jobId: "job-1", status: "running", creditsSpent: 0 }), { status: 202 })
    }
    return new Response(JSON.stringify({ jobId: "job-1", creditsSpent: 5, ...(looks.length > 1 ? looks.shift() : looks[0]) }), { status: 200 })
  }
}
const action = plugin.actions({ api_key: "made-up-key" }).automatio_task
const configuration = { goal: "Look up {{ name }}", answer_field: "description", wait_minutes: 1 }
async function pass(ms: number) {
  for (let done = 0; done < ms; done += 1000) {
    mock.timers.tick(1000)
    await new Promise(resolve => setImmediate(resolve))
  }
}
function table() {
  const updates: unknown[][] = []
  return { updates, name: "products", pk_name: "id", fields: [], updateRow: async (...args: unknown[]) => { updates.push(args) } }
}

test("a trigger returns at once; the answer is written later and starts no trigger", async () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] })
  agent({ status: "running" }, { status: "completed", result: "A mug." })
  const products = table()
  await action.run({ row: { id: 7, name: "Tom & Co" }, table: products, configuration })
  assert.deepEqual(products.updates, [])
  assert.match(String(sent[0]?.goal), /^Look up Tom & Co\n\n/)
  await pass(12_000)
  assert.deepEqual(products.updates, [[{ description: "A mug." }, 7, undefined, true]])
  assert.deepEqual(tenants, ["public"])
  mock.timers.reset()
})

test("a workflow step waits and returns the answer", async () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] })
  agent({ status: "completed", result: "A mug." })
  const answer = action.run({ row: { name: "Mug" }, mode: "workflow", configuration })
  await pass(6000)
  assert.deepEqual(await answer, { description: "A mug." })
  mock.timers.reset()
})

test("a task that gives no answer is written to the crash log, not into the row", async () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] })
  for (const [look, words] of [
    [{ status: "failed", result: "No page found" }, /ended as failed: No page found/],
    [{ status: "awaiting_input" }, /has a question/],
    [{ status: "completed", resultWithheld: "not_allowed" }, /does not hand its answer/],
    [{ status: "running" }, /still runs after 1 minutes/],
  ] as const) {
    crashes.length = 0
    agent(look)
    const products = table()
    await action.run({ row: { id: 7, name: "Mug" }, table: products, configuration })
    await pass(70_000)
    assert.deepEqual(products.updates, [])
    assert.match(crashes[0]?.message ?? "", words)
  }
  mock.timers.reset()
})

test("without a key every use says what to do", async () => {
  await assert.rejects(plugin.actions(undefined).automatio_task.run({ row: {}, configuration }), /no API key yet/)
  assert.throws(() => plugin.functions(undefined).automatio_search.run("mugs"), /no API key yet/)
})

test("only text fields are offered for the answer", () => {
  const fields = action.configFields({
    table: { fields: [{ name: "name", type: { name: "String" } }, { name: "price", type: { name: "Float" } }, { name: "sum", type: { name: "String" }, calculated: true }] },
  })
  assert.deepEqual(fields[1].attributes.options, ["name"])
})

test("the client is the one the other plugins use", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")
  assert.equal(read("../src/client.ts"), read("../../vendure/src/client.ts"))
})
