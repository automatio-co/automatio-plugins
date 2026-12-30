export interface Target {
  path: string
  label: string
}

/** Strapi keeps these itself. */
const OWN = ["documentId", "locale"]

/** The plain text fields of a content type. A richtext field holds Markdown, so text can be written into it too. */
export function textTargets(attributes: Record<string, { type: string; writable?: boolean; visible?: boolean }>): Target[] {
  return Object.entries(attributes)
    .filter(([name, field]) => {
      const text = field.type === "string" || field.type === "text" || field.type === "richtext"
      return text && field.writable !== false && field.visible !== false && !OWN.includes(name)
    })
    .map(([name]) => ({ path: name, label: name }))
}
