// Uses the panel on a document of a real Payload admin.
import assert from "node:assert/strict"
import { chromium } from "playwright"

const SITE = "http://localhost:3000"
const call = async (path, options = {}) => {
  const response = await fetch(`${SITE}/api${path}`, {
    ...options, headers: { "content-type": "application/json", ...options.headers },
  })
  return { status: response.status, body: await response.json().catch(() => null) }
}
const post = (path, body, token) =>
  call(path, { method: "POST", body: JSON.stringify(body), headers: token ? { authorization: `JWT ${token}` } : {} })
const login = { email: "admin@example.com", password: "supersecret" }

const first = await post("/users/first-register", login)
const token = first.body?.token
assert.ok(token, JSON.stringify(first))
const made = await post("/posts", { title: "Test post" }, token)
const id = made.body?.doc?.id
assert.ok(id, JSON.stringify(made))

const task = { goal: "Title:\nTest post", idempotencyKey: "12345678" }
assert.equal((await post("/automatio/tasks", task)).status, 403, "a visitor may not start a task")
await post("/customers", login)
const customer = (await post("/customers/login", login)).body?.token
assert.ok(customer)
assert.equal((await post("/automatio/tasks", task, customer)).status, 403, "a customer account may not start a task")
assert.equal((await call("/automatio/tasks/job-1", { headers: { authorization: `JWT ${customer}` } })).status, 403)
assert.equal((await post("/automatio/tasks", {}, token)).status, 400)

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } })
try {
  await page.goto(`${SITE}/admin/login`, { timeout: 120_000 })
  await page.locator("#field-email").fill(login.email)
  await page.locator("#field-password").fill(login.password)
  await page.locator('button[type="submit"]').click()
  await page.waitForURL(url => !url.pathname.endsWith("/login"), { timeout: 120_000 })
  await page.goto(`${SITE}/admin/collections/posts/${id}`, { timeout: 120_000 })
  await page.getByLabel("Ask Automatio").fill("Write one sentence about this.")
  await page.getByText("Send field text along").click()
  await page.getByRole("checkbox", { name: "Title" }).check()
  await page.getByRole("button", { name: "Start", exact: true }).click()
  await page.getByText("The agent is working").waitFor()
  await page.getByLabel("Answer", { exact: true }).waitFor({ timeout: 40_000 })
  await page.getByLabel("Field", { exact: true }).selectOption("summary")
  await page.getByRole("button", { name: "Replace field" }).click()
  assert.equal(await page.locator("#field-summary").inputValue(), "A summary for tests.")
  await page.screenshot({ path: "payload-panel.png" })
  await page.locator("#action-save, #action-save-draft").first().click()
  await page.waitForFunction(async path => (await (await fetch(path)).json()).summary === "A summary for tests.", `/api/posts/${id}`, { polling: 500, timeout: 20_000 })
  const html = await (await page.request.get(`${SITE}/admin/collections/posts/${id}`)).text()
  assert.ok(!html.includes("made-up-key"), "the page holds the key")
  console.log("ok: the panel wrote a field of a real Payload document, and only admin users may start tasks")
} catch (error) {
  await page.screenshot({ path: "payload-panel.png" }).catch(() => {})
  throw error
} finally {
  await browser.close()
}
