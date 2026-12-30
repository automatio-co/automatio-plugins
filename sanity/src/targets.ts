export interface SchemaField {
  name: string
  type: {
    name: string
    title?: string
    type?: SchemaField["type"]
    readOnly?: unknown
    hidden?: unknown
    options?: object
  }
}

export interface FieldTarget {
  id: string
  label: string
  oneLine: boolean
}

/** A type of the project's own can stand on "string" or "text", also over several steps. */
function rootName(type: SchemaField["type"]): string {
  return type.type ? rootName(type.type) : type.name
}

/** The string and text fields of a document that a person can write freely. */
export function textTargets(fields: readonly SchemaField[]): FieldTarget[] {
  return fields.flatMap(({ name, type }) => {
    const root = rootName(type)
    const text = (root === "string" || root === "text") && !["url", "email", "date", "datetime"].includes(type.name)
    // A rule that decides about "read only" is not known here, so such a field is left out.
    if (!text || type.readOnly || type.hidden === true || (type.options && "list" in type.options && type.options.list)) return []
    return [{ id: name, label: type.title ?? name, oneLine: root === "string" }]
  })
}

export const toOneLine = (text: string): string => text.replace(/\s*\n\s*/g, " ").trim()
