// Uses the panel on an entry of a real Strapi admin.
import assert from "node:assert/strict"
import { chromium } from "playwright"

const SITE = "http://localhost:1337"
const call = async (method, path, body, token) => {
  const response = await fetch(SITE + path, {
    method,
    headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  })
  return { status: response.status, body: await response.json().catch(() => null) }
}
const person = { firstname: "Test", lastname: "Admin", password: "Supersecret1" }
const email = "admin@example.com"
const first = await call("POST", "/admin/register-admin", { ...person, email })
const token = first.body?.data?.token
assert.ok(token, JSON.stringify(first))
const ENTRIES = "/content-manager/collection-types/api::article.article"
const made = await call("POST", ENTRIES, { title: "Test post" }, token)
const id = made.body?.data?.documentId
assert.ok(id, JSON.stringify(made))

// Nobody without the permission may spend credits: not a visitor, not an editor.
const task = { goal: "title:\nTest post", idempotencyKey: "12345678" }
assert.equal((await call("POST", "/automatio/tasks", task)).status, 401)
const roles = (await call("GET", "/admin/roles", undefined, token)).body.data
const editor = roles.find(role => role.code === "strapi-editor")
const invited = await call("POST", "/admin/users", { firstname: "Ed", lastname: "Itor", email: "editor@example.com", roles: [editor.id] }, token)
const joined = await call("POST", "/admin/register", {
  registrationToken: invited.body.data.registrationToken,
  userInfo: { firstname: "Ed", lastname: "Itor", password: "Supersecret1" },
})
assert.ok(joined.body?.data?.token, JSON.stringify(joined))
assert.equal((await call("POST", "/automatio/tasks", task, joined.body.data.token)).status, 403)
assert.equal((await call("GET", "/automatio/tasks/job-1", undefined, joined.body.data.token)).status, 403)
assert.equal((await call("POST", "/automatio/tasks", {}, token)).status, 400)

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1500, height: 1300 } })
try {
  await page.goto(`${SITE}/admin/auth/login`, { timeout: 120_000 })
  await page.locator('input[name="email"]').fill(email)
  await page.locator('input[name="password"]').fill(person.password)
  await page.locator('button[type="submit"]').click()
  await page.waitForURL(url => !url.pathname.includes("/auth/"), { timeout: 60_000 })
  await page.goto(`${SITE}/admin/content-manager/collection-types/api::article.article/${id}`, { timeout: 120_000 })
  await page.getByLabel("What should be found out or written?").fill("Write one sentence about this.")
  assert.equal(await page.getByRole("checkbox").count(), 2, "only title and summary are offered")
  await page.getByRole("checkbox", { name: "title" }).click()
  await page.getByRole("button", { name: "Start", exact: true }).click()
  await page.getByText("The agent is working").waitFor()
  await page.getByLabel("Answer", { exact: true }).waitFor({ timeout: 40_000 })
  await page.getByRole("combobox", { name: "Field" }).click()
  await page.getByRole("option", { name: "summary" }).click()
  await page.getByRole("button", { name: "Replace field" }).click()
  assert.equal(await page.locator('textarea[name="summary"]').inputValue(), "A summary for tests.")
  await page.screenshot({ path: "strapi-panel.png" })
  const saved = page.waitForResponse(r => r.request().method() === "PUT" && r.url().includes("api::article.article"))
  await page.getByRole("button", { name: "Save", exact: true }).click()
  assert.equal((await saved).status(), 200)
  const entry = await call("GET", `${ENTRIES}/${id}`, undefined, token)
  assert.equal(entry.body.data.summary, "A summary for tests.")
  console.log("ok: the panel wrote a field of a real Strapi entry, and only people with the permission may start tasks")
} catch (error) {
  await page.screenshot({ path: "strapi-panel.png" }).catch(() => {})
  throw error
} finally {
  await browser.close()
}
