/** The task for one row: what to do, then the row's own text. */
export function goalFor(instruction: string, input: string): string {
  return `${instruction.trim()}\n\nThe row this is about:\n${input.trim()}\n\nAnswer with the finished text for one table cell only.`
}

export function asText(value: unknown): string {
  if (typeof value === "string") return value
  return typeof value === "number" || typeof value === "boolean" ? String(value) : ""
}
