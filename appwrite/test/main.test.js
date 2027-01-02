import assert from "node:assert/strict"
import { beforeEach, test } from "node:test"
import main from "../src/main.js"

const ROW = { $id: "r1", $tableId: "products", $databaseId: "shop", $createdAt: "2026-12-30", name: "Tom & Co {mug}", price: null, description: null }
let calls
const reply = (status, body) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  calls = []
  Object.assign(process.env, {
    AUTOMATIO_API_KEY: "made-up-key", AUTOMATIO_GOAL: "Describe {name}, price {price}, {other}", AUTOMATIO_COLUMN: "description",
    APPWRITE_FUNCTION_API_ENDPOINT: "http://appwrite.test/v1", APPWRITE_FUNCTION_PROJECT_ID: "p1",
  })
})
const answers = list => {
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), ...options, body: options.body && JSON.parse(options.body) })
    return list.shift()
  }
}
const run = (row = ROW, trigger = "event") =>
  main({
    req: { headers: { "x-appwrite-trigger": trigger, "x-appwrite-key": "row-key" }, bodyJson: row },
    res: { json: (body, status = 200) => ({ body, status }) },
    log: () => {},
  })

test("writes the answer into the column", async () => {
  answers([reply(202, { jobId: "j1", status: "completed", result: "A mug." }), reply(200, {})])
  assert.deepEqual(await run(), { body: { task: "j1" }, status: 200 })
  const [start, save] = calls
  assert.ok(start.body.goal.startsWith("Describe Tom & Co {mug}, price , {other}\n\nWrite a line that holds only === TEXT ==="))
  assert.equal(start.headers.authorization, "Bearer made-up-key")
  assert.equal(save.url, "http://appwrite.test/v1/tablesdb/shop/tables/products/rows/r1")
  assert.equal(save.method, "PATCH")
  assert.equal(save.headers["x-appwrite-key"], "row-key")
  assert.deepEqual(save.body, { data: { description: "A mug." } })
})
test("the same row never starts a second task", async () => {
  const keys = []
  for (const row of [ROW, ROW, { ...ROW, $id: "r2" }]) {
    answers([reply(202, { jobId: "j1", status: "completed", result: "A mug." }), reply(200, {})])
    await run(row)
    keys.push(calls.at(-2).body.idempotencyKey)
  }
  assert.equal(keys[0], keys[1])
  assert.notEqual(keys[0], keys[2])
})
test("leaves a filled column alone and runs only for rows", async () => {
  answers([])
  assert.deepEqual((await run({ ...ROW, description: "Mine" })).body, { skipped: "description is filled" })
  assert.equal((await run(ROW, "http")).status, 400)
  assert.equal(calls.length, 0)
})
test("says what went wrong", async () => {
  answers([reply(202, { jobId: "j1", status: "awaiting_input" })])
  await assert.rejects(run(), /j1 has a question/)
  answers([reply(402, { error: "No credits.", remedy: { action: "Add some." } })])
  await assert.rejects(run(), /No credits\. Add some\./)
  answers([reply(202, { jobId: "j1", status: "completed", result: "A" }), reply(401, { message: "missing scopes" })])
  await assert.rejects(run(), /not saved: missing scopes/)
  delete process.env.AUTOMATIO_COLUMN
  await assert.rejects(run(), /AUTOMATIO_COLUMN/)
})
