// Uses the plugin in a real Saltcorn: the key is entered in the settings, a new row gets its text from the agent.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { chromium } from "playwright"

const SITE = "http://localhost:3000"
const api = async (path, body) => {
  const response = await fetch(`${SITE}/api/${path}`, body && {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  })
  return response.json()
}
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1300, height: 900 } })
try {
  await page.goto(`${SITE}/auth/login`)
  await page.locator('input[name="email"]').fill("admin@example.com")
  await page.locator('input[name="password"]').fill("Supersecret12!")
  await page.locator('button[type="submit"]').first().click()
  await page.waitForURL(url => !url.pathname.includes("/auth/login"))

  // Before the key is set a function says what is missing.
  const before = await api("action/find", {})
  assert.match(JSON.stringify(before), /no API key yet/)

  await page.goto(`${SITE}/plugins/configure/saltcorn-automatio`)
  const key = page.locator('input[name="api_key"]')
  assert.equal(await key.getAttribute("type"), "password", "the key is not shown while it is typed")
  await key.fill("made-up-key")
  await page.locator('form:has(input[name="api_key"]) button[type="submit"]').click()
  await page.waitForLoadState("networkidle")

  const found = await api("action/find", {})
  assert.deepEqual(found.data, [{ title: "About mugs", url: "https://example.com/", description: "D" }], JSON.stringify(found))

  const started = Date.now()
  const made = await api("products", { name: "Tom & Co mug" })
  assert.ok(made.success, JSON.stringify(made))
  assert.ok(Date.now() - started < 4000, "saving the row does not wait for the agent")
  let row
  for (let i = 0; i < 30 && !row?.description; i++) {
    await new Promise(resolve => setTimeout(resolve, 1000))
    row = (await api("products")).success[0]
  }
  assert.equal(row.description, "A mug for tests.")
  assert.equal(row.saves, null, "writing the answer started no trigger")

  const id = execFileSync("saltcorn", ["list-triggers"], { encoding: "utf8" }).match(/^.*describe.*$/m)?.[0].match(/\d+/)?.[0] ?? "1"
  await page.goto(`${SITE}/actions/configure/${id}`)
  await page.getByText("What the agent should do").waitFor()
  await page.screenshot({ path: "saltcorn.png" })
  console.log("ok: a new row in a real Saltcorn got its description from the agent, and no other trigger ran")
} catch (error) {
  await page.screenshot({ path: "saltcorn.png" }).catch(() => {})
  throw error
} finally {
  await browser.close()
}
