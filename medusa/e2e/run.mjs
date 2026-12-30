// Uses the plugin on a product page of a real Medusa admin.
import assert from "node:assert/strict"
import { chromium } from "playwright"

const SHOP = "http://localhost:9000"
const login = { email: "admin@example.com", password: "supersecret" }
const call = async (path, options = {}) => {
  const response = await fetch(SHOP + path, {
    ...options, headers: { "content-type": "application/json", ...options.headers },
  })
  return { status: response.status, body: await response.json().catch(() => null) }
}
const { body: { token } } = await call("/auth/user/emailpass", { method: "POST", body: JSON.stringify(login) })
const as = { headers: { authorization: `Bearer ${token}` } }
const made = await call("/admin/products", {
  method: "POST", ...as,
  body: JSON.stringify({ title: "Test Mug", options: [{ title: "Size", values: ["One"] }] }),
})
const id = made.body?.product?.id
assert.ok(id, JSON.stringify(made))

assert.equal((await call("/admin/automatio/tasks/job-1")).status, 401, "a visitor who is not signed in gets nothing")
const empty = await call("/admin/automatio/tasks", { method: "POST", ...as, body: "{}" })
assert.equal(empty.status, 400, "an empty request is refused")

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1400, height: 1100 } })
try {
  await page.goto(`${SHOP}/app/login`)
  await page.locator('input[name="email"]').fill(login.email)
  await page.locator('input[name="password"]').fill(login.password)
  await page.locator('button[type="submit"]').click()
  await page.waitForURL(url => !url.pathname.endsWith("/login"))
  await page.goto(`${SHOP}/app/products/${id}`)
  const instruction = page.getByLabel("What should the agent find out or write?")
  await instruction.waitFor({ timeout: 60_000 })
  await instruction.scrollIntoViewIfNeeded()
  await page.getByRole("button", { name: "Start", exact: true }).click()
  await page.getByText("The agent is working").waitFor()
  const answer = page.locator("#automatio-answer")
  await answer.waitFor({ timeout: 40_000 })
  assert.equal(await answer.inputValue(), "A mug for tests.")
  await answer.scrollIntoViewIfNeeded()
  await page.screenshot({ path: "medusa-widget.png" })
  await page.getByRole("button", { name: "Save as description" }).click()
  // The page loads anew after the save: the answer box is gone and the product shows its description.
  await answer.waitFor({ state: "detached", timeout: 30_000 })
  await page.getByText("A mug for tests.").first().waitFor({ timeout: 30_000 })
  const saved = await call(`/admin/products/${id}`, as)
  assert.equal(saved.body.product.description, "A mug for tests.")
  const files = await page.evaluate(() => performance.getEntriesByType("resource").map(r => r.name))
  for (const file of files.filter(f => f.endsWith(".js"))) {
    assert.ok(!(await (await fetch(file)).text()).includes("made-up-key"), `${file} holds the key`)
  }
  console.log("ok: a description was researched and saved in a real Medusa admin, and the key stayed on the server")
} catch (error) {
  await page.screenshot({ path: "medusa-widget.png" }).catch(() => {})
  throw error
} finally {
  await browser.close()
}
