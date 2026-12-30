import type { Field } from "payload"

export interface Target {
  path: string
  label: string
}

/** The plain text fields at the top level of a document, also inside rows, tabs without a name and collapsibles. */
export function textTargets(fields: Field[]): Target[] {
  return fields.flatMap((field): Target[] => {
    if (field.type === "text" || field.type === "textarea") {
      const unusable = field.admin?.readOnly || field.admin?.hidden || field.hidden || field.virtual
      if (unusable || (field.type === "text" && field.hasMany)) return []
      return [{ path: field.name, label: typeof field.label === "string" ? field.label : field.name }]
    }
    if (field.type === "row" || field.type === "collapsible") return textTargets(field.fields)
    if (field.type === "tabs") return field.tabs.flatMap(tab => ("name" in tab && tab.name ? [] : textTargets(tab.fields)))
    return []
  })
}
