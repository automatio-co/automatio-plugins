import { textOnly } from "../../panel/src/answer.ts"
import { checkKey, SITE } from "../../panel/src/api.ts"
import { problemOf } from "../../panel/src/problem.ts"
import { watchTask } from "../../panel/src/watch.ts"
import { asText, goalFor } from "./goal.ts"

interface Row {
  id: number
  Input?: unknown
  Answer?: unknown
}
interface Grist {
  ready(options: object): void
  onRecord(callback: (record: Row | null, mappings: Record<string, string> | null) => void): void
  onOptions(callback: (options: { instruction?: string } | null) => void): void
  mapColumnNames(record: unknown): Row | null
  setOption(name: string, value: unknown): Promise<void>
  getTable(): { update(row: { id: number; fields: Record<string, unknown> }): Promise<void> }
}
declare const grist: Grist

const KEY = "automatio:grist:key"
const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const keyForm = el<HTMLFormElement>("key-form")
const keyInput = el<HTMLInputElement>("key")
const work = el("work")
const instruction = el<HTMLTextAreaElement>("instruction")
const run = el<HTMLButtonElement>("run")
const stop = el<HTMLButtonElement>("stop")
const rowText = el("row")
const status = el("status")
const link = el<HTMLAnchorElement>("link")

let row: Row | null = null
let answerColumn: string | null = null
let running: AbortController | null = null
let apiKey = remembered()

// The key stays in this browser. Widget options are part of the document, so every reader could see it there.
function remembered(): string {
  try {
    return localStorage.getItem(KEY) ?? ""
  } catch {
    return ""
  }
}
function remember(value: string) {
  apiKey = value
  try {
    if (value) localStorage.setItem(KEY, value)
    else localStorage.removeItem(KEY)
  } catch {
    // Storage is blocked: the key lasts until the page closes.
  }
}

function say(text: string, jobId?: string) {
  status.textContent = text
  link.hidden = !jobId
  if (jobId) link.href = `${SITE}/chat/${encodeURIComponent(jobId)}`
}

function draw() {
  keyForm.hidden = apiKey !== ""
  work.hidden = apiKey === ""
  const input = asText(row?.Input).trim()
  rowText.textContent = !answerColumn
    ? "Choose the columns Input and Answer in the panel on the right."
    : input || "The selected row has no text in the input column."
  run.disabled = running !== null || !answerColumn || !input || !instruction.value.trim()
  stop.hidden = running === null
}

keyForm.addEventListener("submit", async event => {
  event.preventDefault()
  const value = keyInput.value.trim()
  if (!value) return
  say("Checking the key…")
  try {
    const { tasks } = await checkKey(value, AbortSignal.timeout(20_000))
    if (!tasks) return say("This key may not run tasks. Create one with “Agent runs” ticked.")
    keyInput.value = ""
    remember(value)
    say("")
  } catch (error) {
    say(error instanceof Error ? error.message : String(error))
  }
  draw()
})

el("forget").addEventListener("click", () => {
  running?.abort()
  running = null
  remember("")
  say("")
  draw()
})

instruction.addEventListener("input", draw)
instruction.addEventListener("change", () => {
  // A reader without edit rights cannot save it. The text still works for this visit.
  grist.setOption("instruction", instruction.value).catch(() => {})
})

run.addEventListener("click", async () => {
  if (!row || !answerColumn || running) return
  // The person may select another row while the agent works. The answer belongs to this one.
  const target = { id: row.id, column: answerColumn }
  const controller = new AbortController()
  running = controller
  draw()
  say("Starting…")
  try {
    const task = await watchTask({
      key: apiKey,
      request: { goal: goalFor(instruction.value, asText(row.Input)), idempotencyKey: `grist-${crypto.randomUUID()}` },
      jobId: null,
      signal: controller.signal,
      onUpdate: ({ task: seen, trouble }) => {
        if (trouble) say(trouble)
        else if (seen) say(`The agent works on row ${target.id}. ${seen.creditsSpent} credits so far.`, seen.jobId)
      },
    })
    const problem = problemOf(task)
    if (problem) say(problem, task.jobId)
    else {
      await grist.getTable().update({ id: target.id, fields: { [target.column]: textOnly(task.result ?? "") } })
      say(`Row ${target.id} is filled. ${task.creditsSpent} credits. Check the facts.`, task.jobId)
    }
  } catch (error) {
    if (!controller.signal.aborted) say(error instanceof Error ? error.message : String(error))
  } finally {
    if (running === controller) running = null
    draw()
  }
})

stop.addEventListener("click", () => {
  running?.abort()
  running = null
  say("No longer waiting. The task itself goes on; stop it in Automatio. Its answer will not be written here.")
  draw()
})

grist.ready({
  requiredAccess: "full",
  columns: [
    { name: "Input", title: "Input", type: "Any", description: "What the row is about, for example a name or an address" },
    { name: "Answer", title: "Answer", type: "Text", description: "The agent's answer is written here" },
  ],
})
grist.onOptions(options => {
  if (document.activeElement !== instruction) instruction.value = options?.instruction ?? ""
  draw()
})
grist.onRecord((record, mappings) => {
  row = record ? grist.mapColumnNames(record) : null
  answerColumn = row ? (mappings?.Answer ?? null) : null
  draw()
})
draw()
