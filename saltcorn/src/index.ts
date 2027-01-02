import { randomUUID } from "node:crypto"
import db from "@saltcorn/data/db"
import Crash from "@saltcorn/data/models/crash"
import Form from "@saltcorn/data/models/form"
import Workflow from "@saltcorn/data/models/workflow"
import { interpolate } from "@saltcorn/data/utils"
import { askForText, textOnly } from "./answer"
import { AutomatioClient, AutomatioError, type Task } from "./client"

interface Settings {
  api_key?: string
}
interface Table {
  name: string
  pk_name: string
  fields: { name: string; type?: { name?: string } | string; calculated?: boolean }[]
  updateRow(row: Record<string, unknown>, id: unknown, user?: unknown, noTrigger?: boolean): Promise<unknown>
}
interface Run {
  row?: Record<string, unknown>
  table?: Table
  user?: unknown
  mode?: string
  configuration: { goal: string; answer_field: string; wait_minutes?: number }
}

const POLL_MS = 5000
const WAIT_MINUTES = 15

const clientOf = (settings?: Settings) => {
  const key = settings?.api_key?.trim()
  if (!key) throw new Error("Automatio has no API key yet. Enter it in the settings of the plugin.")
  return new AutomatioClient(key)
}

async function answerOf(client: AutomatioClient, task: Task, minutes: number): Promise<string> {
  const end = Date.now() + minutes * 60_000
  let seen = task
  while (seen.status === "running") {
    if (Date.now() > end) throw new Error(`Task ${task.id} still runs after ${minutes} minutes. Its answer will be in Automatio.`)
    await new Promise(resolve => setTimeout(resolve, POLL_MS))
    seen = await client.getTask(task.id)
  }
  if (seen.status === "completed" && seen.result && !seen.withheld) return textOnly(seen.result)
  const reason =
    seen.status === "awaiting_input" ? "has a question; answer it in Automatio"
    : seen.withheld ? "is done, but Automatio does not hand its answer to this key"
    : `ended as ${seen.status}${seen.result ? `: ${seen.result}` : " without an answer"}`
  throw new AutomatioError(`Task ${task.id} ${reason}.`, 502)
}

const GOAL = {
  name: "goal",
  label: "What the agent should do",
  sublabel: "Use {{ name }} for the value of a field, for example: Look up {{ name }} on the web and describe it in 60 words.",
  type: "String",
  fieldview: "textarea",
  required: true,
}
const MINUTES = {
  name: "wait_minutes",
  label: "Wait at most (minutes)",
  sublabel: "A task takes from ten seconds to many minutes",
  type: "Integer",
  default: WAIT_MINUTES,
  attributes: { min: 1, max: 120 },
}

const task = (settings?: Settings) => ({
  description: "An Automatio agent does a task on the web and writes the answer into a field",
  requireRow: true,
  configFields: ({ table, mode }: { table?: Table; mode?: string }) => {
    if (mode === "workflow") {
      return [GOAL, { name: "answer_field", label: "Answer variable", type: "String", required: true }, MINUTES]
    }
    const texts = (table?.fields ?? [])
      .filter(f => !f.calculated && (typeof f.type === "string" ? f.type : f.type?.name) === "String")
      .map(f => f.name)
    return [GOAL, { name: "answer_field", label: "Answer field", type: "String", required: true, attributes: { options: texts } }, MINUTES]
  },
  run: async ({ row = {}, table, user, mode, configuration }: Run) => {
    const client = clientOf(settings)
    // "{{! x }}" is Saltcorn's form without HTML escapes: the goal is plain text.
    const goal = interpolate(configuration.goal.replace(/\{\{(?![!=])/g, "{{!"), row, user).trim()
    const minutes = Number(configuration.wait_minutes) || WAIT_MINUTES
    const started = await client.startTask(askForText(goal), `saltcorn-${randomUUID()}`)
    if (mode === "workflow") return { [configuration.answer_field]: await answerOf(client, started, minutes) }
    if (!table) return
    // Saltcorn waits for a trigger before it answers the person who saved the row, so the answer is fetched after that,
    // on a database connection of its own. The answer does not start triggers: one on "Update" would start itself again.
    void db.runWithTenant(db.getTenantSchema(), async () => {
      try {
        const answer = await answerOf(client, started, minutes)
        await table.updateRow({ [configuration.answer_field]: answer }, row[table.pk_name], undefined, true)
      } catch (error) {
        const known = error instanceof Error ? error : new Error(String(error))
        await Crash.create(known, { url: "/", headers: { action: "automatio_task", table: table.name, task: started.id } })
      }
    })
  },
})

const text = (name: string, required = true) => ({ name, type: "String", required })

export const sc_plugin_api_version = 1
export const plugin_name = "automatio"
export const configuration_workflow = () =>
  new Workflow({
    steps: [
      {
        name: "API key",
        form: () =>
          new Form({
            blurb:
              'Create a key at <a href="https://automatio.ai/integrations?tab=api-keys" target="_blank">automatio.ai</a>. Tick "Agent runs", and the web tools for the functions. Give it a credit limit.',
            fields: [
              { name: "api_key", label: "API key", type: "String", required: true, fieldview: "password", attributes: { autocomplete: "off" } },
            ],
          }),
      },
    ],
  })
export const actions = (settings?: Settings) => ({ automatio_task: task(settings) })
export const functions = (settings?: Settings) => ({
  automatio_search: {
    run: (query: string, country?: string) => clientOf(settings).search(query, country),
    isAsync: true,
    description: "Search the web. Returns a list of title, url and description",
    arguments: [text("query"), text("country", false)],
  },
  automatio_read_page: {
    run: (url: string) => clientOf(settings).readPage(url),
    isAsync: true,
    description: "Read a page. Returns url, title and content",
    arguments: [text("url")],
  },
  automatio_screenshot: {
    run: (url: string, fullPage?: boolean) => clientOf(settings).screenshot(url, fullPage),
    isAsync: true,
    description: "Take a screenshot of a page. Returns screenshotUrl and expiresAt",
    arguments: [text("url"), { name: "full_page", type: "Bool", required: false }],
  },
  automatio_start_task: {
    run: (goal: string, idempotencyKey?: string) =>
      clientOf(settings).startTask(goal, idempotencyKey ?? `saltcorn-${randomUUID()}`),
    isAsync: true,
    description: "Start an agent task. Returns id and status. The same key never starts a second task",
    arguments: [text("goal"), text("idempotency_key", false)],
  },
  automatio_get_task: {
    run: (id: string) => clientOf(settings).getTask(id),
    isAsync: true,
    description: "Get a task. Returns status, result and creditsSpent",
    arguments: [text("id")],
  },
})
