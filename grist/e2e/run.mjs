// Drives the published widget inside a real Grist. Automatio itself is a stand-in here: no key belongs in CI.
import assert from "node:assert/strict"
import { chromium } from "playwright"

const GRIST = "http://localhost:8484"
const WIDGET = "https://automatio-co.github.io/automatio-plugins/grist/"
const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage()
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }
const started = []
let looks = 0
await page.context().route("https://automatio.ai/api/v1/**", async route => {
  const request = route.request()
  if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors })
  const path = new URL(request.url()).pathname
  const json = (status, body) => route.fulfill({ status, headers: cors, json: body })
  if (path.endsWith("/me")) return json(200, { capabilities: { agent: { granted: true } } })
  if (request.method() === "POST") {
    started.push(request.postDataJSON())
    return json(202, { jobId: "job-1", status: "running", creditsSpent: 0 })
  }
  looks += 1
  return json(200, looks < 2
    ? { jobId: "job-1", status: "running", creditsSpent: 3 }
    : { jobId: "job-1", status: "completed", result: "I have the facts. Here is the text:\n\n=== TEXT ===\n\nA page for examples.", creditsSpent: 7 })
})

try {
  // Grist signs the visitor in as the instance's default user.
  await page.goto(`${GRIST}/login`)
  await page.waitForLoadState("networkidle")
  const docId = await page.evaluate(async () => {
    const spaces = await (await fetch("/api/orgs/current/workspaces")).json()
    const answer = await fetch(`/api/workspaces/${spaces[0].id}/docs`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-requested-with": "XMLHttpRequest" },
      body: JSON.stringify({ name: "Widget test" }),
    })
    if (!answer.ok) throw new Error(`${answer.status} ${await answer.text()}`)
    return answer.json()
  })
  await page.goto(`${GRIST}/doc/${docId}`)
  await page.waitForFunction(() => window.gristDocPageModel?.gristDoc?.get()?.docData)
  await page.evaluate(async url => {
    const doc = window.gristDocPageModel.gristDoc.get()
    const data = doc.docData
    const text = id => ({ id, type: "Text", isFormula: false })
    const [table] = await data.sendActions([
      ["AddTable", "Places", [text("Name"), text("Answer")]],
      ["AddRecord", "Places", null, { Name: "https://example.com" }],
      ["AddRecord", "Places", null, { Name: "https://example.org" }],
    ])
    const column = id =>
      data.getMetaTable("_grist_Tables_column").getRecords().find(c => c.parentId === table.id && c.colId === id).id
    const [grid] = await data.sendActions([["CreateViewSection", table.id, 0, "record", null, null]])
    const [custom] = await data.sendActions([["CreateViewSection", table.id, grid.viewRef, "custom", null, null]])
    const customView = JSON.stringify({
      mode: "url", url, access: "full", columnsMapping: { Input: column("Name"), Answer: column("Answer") },
    })
    await data.sendActions([
      ["UpdateRecord", "_grist_Views_section", custom.sectionRef, {
        options: JSON.stringify({ customView }), linkSrcSectionRef: grid.sectionRef,
      }],
    ])
    await doc.openDocPage(grid.viewRef)
  }, WIDGET)

  // The welcome tour of a new account lies over the page.
  await page.getByText("Editing Data").waitFor({ timeout: 15_000 }).then(() => page.keyboard.press("Escape"), () => {})
  await page.getByText("Editing Data").waitFor({ state: "detached" })

  const widget = page.frameLocator(`iframe[src^="${WIDGET}"]`)
  await widget.locator("#key").fill("made-up-key")
  await widget.locator("#key-form button").click()
  await widget.locator("#row").filter({ hasText: "https://example.com" }).waitFor()
  await widget.locator("#instruction").fill("Say what the page is about.")
  await widget.locator("#run").click()
  await widget.locator("#status").filter({ hasText: "Row 1 is filled" }).waitFor({ timeout: 40_000 })
  await page.screenshot({ path: "grist-widget.png" })

  const rows = await page.evaluate(async id => (await fetch(`/api/docs/${id}/tables/Places/records`)).json(), docId)
  assert.deepEqual(rows.records.map(r => r.fields.Answer), ["A page for examples.", ""])
  assert.equal(started.length, 1)
  assert.match(started[0].goal, /https:\/\/example\.com/)
  const doc = await page.evaluate(async id => (await fetch(`/api/docs/${id}/tables/_grist_Views_section/records`)).text(), docId)
  assert.ok(!doc.includes("made-up-key"), "the key must not be saved in the document")
  console.log("ok: the widget filled one row in a real Grist, and the key is not in the document")
} catch (error) {
  await page.screenshot({ path: "grist-widget.png" }).catch(() => {})
  throw error
} finally {
  await browser.close()
}
