import type { Task } from "./api.ts"

/** Why an ended task has no answer to show, or null when it has one. */
export function problemOf(task: Task): string | null {
  if (task.status === "failed") return `The task failed.${task.result ? ` ${task.result}` : ""}`
  if (task.status === "cancelled") return "The task was stopped in Automatio."
  if (task.status === "awaiting_input") return "The agent has a question. Answer it in Automatio."
  if (task.withheld) return "Automatio did not hand the answer to this key. You can read it there."
  if (!task.result) return "The task ended without an answer."
  return null
}
