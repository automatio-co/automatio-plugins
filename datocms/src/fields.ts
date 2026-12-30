export interface FieldInfo {
  id: string
  label: string
  apiKey: string
  type: string
  editor: string
  localized: boolean
  position: number
  isChoice: boolean
}

export interface TextField {
  id: string
  label: string
  /** Where the value sits in the form: "title", or "title.en" for a localized field. */
  path: string
  oneLine: boolean
}

/** The fields that hold plain text or Markdown. HTML and structured text would need another format. */
export function textFields(fields: FieldInfo[], locale: string): TextField[] {
  return fields
    .filter(
      f =>
        (f.type === "string" && f.editor === "single_line" && !f.isChoice) ||
        (f.type === "text" && (f.editor === "textarea" || f.editor === "markdown"))
    )
    .sort((a, b) => Number(a.type === "string") - Number(b.type === "string") || a.position - b.position)
    .map(f => ({
      id: f.id,
      label: f.localized ? `${f.label} (${locale})` : f.label,
      path: f.localized ? `${f.apiKey}.${locale}` : f.apiKey,
      oneLine: f.type === "string",
    }))
}

export function readPath(values: Record<string, unknown>, path: string): string {
  let value: unknown = values
  for (const part of path.split(".")) {
    value = value && typeof value === "object" ? (value as Record<string, unknown>)[part] : undefined
  }
  return typeof value === "string" ? value : ""
}

export const toOneLine = (text: string): string => text.replace(/\s*\n+\s*/g, " ").trim()
