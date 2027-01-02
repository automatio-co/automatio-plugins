import { createHash } from "node:crypto"
import { askForText, textOnly } from "./answer.js"
import { answerOf, startTask } from "./automatio.js"

// Appwrite stops a function after 15 minutes at the latest.
const MINUTES = 14

export default async ({ req, res, log }) => {
  const { AUTOMATIO_API_KEY: apiKey, AUTOMATIO_GOAL: goal, AUTOMATIO_COLUMN: column } = process.env
  if (!apiKey || !goal || !column) throw new Error("Set AUTOMATIO_API_KEY, AUTOMATIO_GOAL and AUTOMATIO_COLUMN in the settings of the function.")

  const row = req.headers["x-appwrite-trigger"] === "event" ? req.bodyJson : null
  const { $id, $tableId, $databaseId } = row ?? {}
  if (!$id || !$tableId || !$databaseId) return res.json({ error: "This function runs when a row is created." }, 400)
  if (row[column]) return res.json({ skipped: `${column} is filled` })

  // {name} is the value of the column "name".
  const text = goal.replace(/\{([^{}\s]+)\}/g, (whole, name) => (name in row ? String(row[name] ?? "") : whole))
  const once = createHash("sha256").update([$databaseId, $tableId, $id, row.$createdAt].join("/")).digest("hex")
  const task = await startTask(apiKey, askForText(text), `appwrite-${once}`)
  log(`Started task ${task.id}`)
  const answer = textOnly(await answerOf(apiKey, task, { minutes: MINUTES }))

  const path = [$databaseId, "tables", $tableId, "rows", $id].map(encodeURIComponent).join("/")
  const saved = await fetch(`${process.env.APPWRITE_FUNCTION_API_ENDPOINT}/tablesdb/${path}`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      "x-appwrite-project": process.env.APPWRITE_FUNCTION_PROJECT_ID,
      "x-appwrite-key": req.headers["x-appwrite-key"],
    },
    body: JSON.stringify({ data: { [column]: answer } }),
  })
  if (!saved.ok) {
    const { message } = await saved.json().catch(() => ({}))
    throw new Error(`The answer of task ${task.id} was not saved: ${message ?? saved.status}`)
  }
  log(`Saved the answer in ${column}`)
  return res.json({ task: task.id })
}
