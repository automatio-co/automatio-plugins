// Puts the function into a real Appwrite, adds a row and waits for the answer. Usage: SITE=http://... node run.mjs <code.tar.gz>
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { chromium } from "playwright"

const SITE = process.env.SITE
const code = new Blob([await readFile(process.argv[2])], { type: "application/gzip" })
const login = { email: "admin@example.com", password: "Supersecret12!" }
let headers = { "x-appwrite-project": "console" }

async function call(method, path, body) {
  const isForm = body instanceof FormData
  const response = await fetch(`${SITE}/v1${path}`, {
    method,
    headers: { ...headers, ...(body && !isForm && { "content-type": "application/json" }) },
    body: isForm ? body : body && JSON.stringify(body),
  })
  const text = await response.text()
  assert.ok(response.ok, `${method} ${path} ${response.status} ${text.slice(0, 500)}`)
  const cookies = response.headers.getSetCookie().map(c => c.split(";")[0])
  if (cookies.length) headers.cookie = cookies.join("; ")
  return text ? JSON.parse(text) : null
}
async function until(what, seconds, look) {
  for (let i = 0; i < seconds / 2; i++) {
    const found = await look()
    if (found) return found
    await new Promise(resolve => setTimeout(resolve, 2000))
  }
  assert.fail(`${what} did not happen in ${seconds} seconds`)
}

await call("POST", "/account", { userId: "admin", name: "Admin", ...login })
await call("POST", "/account/sessions/email", login)
await call("POST", "/teams", { teamId: "shop-team", name: "Shop" })
headers["x-appwrite-organization"] = "shop-team"
await call("POST", "/organization/projects", { projectId: "shop", name: "Shop" })
headers = { cookie: headers.cookie, "x-appwrite-project": "shop", "x-appwrite-mode": "admin" }

await call("POST", "/tablesdb", { databaseId: "shop", name: "Shop" })
await call("POST", "/tablesdb/shop/tables", { tableId: "products", name: "Products" })
for (const key of ["name", "description"]) await call("POST", "/tablesdb/shop/tables/products/columns/text", { key, required: false })
await until("The columns", 60, async () => {
  const { columns } = await call("GET", "/tablesdb/shop/tables/products/columns")
  return columns.length === 2 && columns.every(c => c.status === "available")
})

async function add(functionId, entrypoint) {
  await call("POST", "/functions", {
    functionId, name: functionId, runtime: "node-22", entrypoint, timeout: 900, logging: true,
    events: ["tablesdb.shop.tables.products.rows.*.create"], scopes: ["rows.write"],
  })
  for (const [key, value] of Object.entries({
    AUTOMATIO_API_KEY: "made-up-key", AUTOMATIO_GOAL: "Describe {name}", AUTOMATIO_COLUMN: "description",
  })) await call("POST", `/functions/${functionId}/variables`, { variableId: "unique()", key, value, secret: key.endsWith("KEY") })
  const form = new FormData()
  form.set("code", code, "code.tar.gz")
  form.set("activate", "true")
  const { $id } = await call("POST", `/functions/${functionId}/deployments`, form)
  await until(`The build of ${functionId}`, 240, async () => {
    const deployment = await call("GET", `/functions/${functionId}/deployments/${$id}`)
    assert.notEqual(deployment.status, "failed", deployment.buildLogs)
    return deployment.status === "ready"
  })
}
await add("real-api", "src/main.js")
await add("automatio", "e2e/stand-in.js")

await call("POST", "/tablesdb/shop/tables/products/rows", { rowId: "mug", data: { name: "Tom & Co mug" } })
const finished = functionId => until(`The run of ${functionId}`, 120, async () => {
  const { executions } = await call("GET", `/functions/${functionId}/executions`)
  return executions.find(e => ["completed", "failed"].includes(e.status))
})
const refused = await finished("real-api")
assert.match(refused.errors, /Missing or invalid API key/, JSON.stringify(refused))
console.log("ok: the real API answered inside Appwrite: Missing or invalid API key")

const done = await finished("automatio")
assert.equal(done.status, "completed", JSON.stringify(done))
const row = await call("GET", "/tablesdb/shop/tables/products/rows/mug")
assert.equal(row.description, "A mug for tests.")
const { total } = await call("GET", "/functions/automatio/executions")
assert.equal(total, 1, "saving the answer did not start the function again")
console.log("ok: a new row in a real Appwrite got its description, with one run")

// Pictures for the guide.
const browser = await chromium.launch()
try {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } })
  const page = await context.newPage()
  await page.goto(`${SITE}/console/login`)
  await page.locator('input[type="email"]').fill(login.email)
  await page.locator('input[type="password"]').fill(login.password)
  await page.keyboard.press("Enter")
  await page.waitForTimeout(8000)
  await page.screenshot({ path: "appwrite-1.png" })
  for (const [name, path] of Object.entries({ 2: "functions/function-automatio", 3: "databases/database-shop/table-products" })) {
    await page.goto(`${SITE}/console/project-default-shop/${path}`)
    await page.waitForTimeout(6000)
    await page.screenshot({ path: `appwrite-${name}.png` })
    console.log(name, page.url())
  }
} catch (error) {
  console.log("no picture:", error.message)
} finally {
  await browser.close()
}
