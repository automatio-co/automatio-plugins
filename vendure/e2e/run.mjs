// Uses the plugin on a product page of a real Vendure Dashboard.
import assert from "node:assert/strict"
import { chromium } from "playwright"

const SHOP = "http://localhost:3000"
const ANSWER = "A laptop <b>for</b> tests."
const START = `mutation { startAutomatioTask(goal: "Name: Laptop", idempotencyKey: "e2e-12345678") { id status } }`

async function call(query, token) {
  const response = await fetch(`${SHOP}/admin-api`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
    body: JSON.stringify({ query }),
  })
  return { token: response.headers.get("vendure-auth-token"), ...(await response.json()) }
}
const signIn = async (username, password) => {
  const answer = await call(`mutation { login(username: "${username}", password: "${password}") { __typename } }`)
  assert.equal(answer.data?.login.__typename, "CurrentUser", JSON.stringify(answer))
  return answer.token
}
const boss = await signIn("superadmin", "superadmin")
const { data } = await call(`{ products(options: { filter: { slug: { eq: "laptop" } } }) { items { id } } }`, boss)
const id = data.products.items[0].id

const role = await call(`mutation { createRole(input: { code: "editor", description: "Editor", permissions: [ReadCatalog, UpdateCatalog] }) { id } }`, boss)
const editor = await call(`mutation { createAdministrator(input: { firstName: "E", lastName: "E", emailAddress: "editor@example.com", password: "supersecret1", roleIds: ["${role.data.createRole.id}"] }) { id } }`, boss)
assert.ok(editor.data?.createAdministrator.id, JSON.stringify(editor))
const refused = answer => assert.equal(answer.errors?.[0].extensions.code, "FORBIDDEN", JSON.stringify(answer))
refused(await call(START))
refused(await call(START, await signIn("editor@example.com", "supersecret1")))
refused(await call(`{ automatioTask(id: "job-1") { id } }`))
const empty = await call(START.replace("Name: Laptop", " "), boss)
assert.match(empty.errors?.[0].message ?? "", /Send a goal/, JSON.stringify(empty))
const failed = await call(START.replace("Laptop", "Other"), boss)
assert.match(failed.errors?.[0].message ?? "", /does not name the product/, "Automatio's own message reaches the page")

const browser = await chromium.launch()
async function open(username, password) {
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 1200 } })).newPage()
  await page.goto(`${SHOP}/dashboard/login`)
  await page.locator('input[name="username"]').fill(username)
  await page.locator('input[name="password"]').fill(password)
  await page.locator('button[type="submit"]').click()
  await page.waitForURL(url => !url.pathname.includes("/login"))
  await page.goto(`${SHOP}/dashboard/products/${id}`)
  await page.getByRole("button", { name: "Update", exact: true }).waitFor({ timeout: 60_000 })
  return page
}
let page
try {
  page = await open("editor@example.com", "supersecret1")
  await page.waitForTimeout(3000)
  assert.equal(await page.getByText("Research with Automatio").count(), 0, "no block without the permission")

  page = await open("superadmin", "superadmin")
  await page.getByLabel("What should the agent find out or write?").waitFor({ timeout: 60_000 })
  await page.getByRole("button", { name: "Start", exact: true }).click()
  await page.getByText("The agent is working").waitFor()
  const answer = page.locator("#automatio-answer")
  await answer.waitFor({ timeout: 40_000 })
  assert.equal(await answer.inputValue(), ANSWER)
  await page.getByRole("button", { name: "Use as description" }).click()
  await page.getByText("Written into the description").waitFor()
  await page.screenshot({ path: "vendure-dashboard.png", fullPage: true })
  await page.getByRole("button", { name: "Update", exact: true }).click()
  let saved
  for (let i = 0; i < 20 && !saved?.includes("tests."); i++) {
    await page.waitForTimeout(1000)
    saved = (await call(`{ product(id: "${id}") { description } }`, boss)).data.product.description
  }
  assert.equal(saved, "<p>A laptop &lt;b&gt;for&lt;/b&gt; tests.</p>", "the answer is saved as text, not as markup")
  const files = await page.evaluate(() => performance.getEntriesByType("resource").map(r => r.name))
  for (const file of files.filter(f => /\.js(\?|$)/.test(f))) {
    assert.ok(!(await (await fetch(file)).text()).includes("made-up-key"), `${file} holds the key`)
  }
  console.log("ok: a description was researched and saved in a real Vendure Dashboard, and the key stayed on the server")
} catch (error) {
  await page?.screenshot({ path: "vendure-dashboard.png", fullPage: true }).catch(() => {})
  throw error
} finally {
  await browser.close()
}
