/** An agent can begin with a remark about its work. The line separates that from the text for the field. */
const RULE =
  "Write a line that holds only === TEXT === directly before the finished text. What stands above that line is not used."
const LINE = /^[ \t*`]*={3,}[ \t]*TEXT[ \t]*={3,}[ \t*`]*$/im

export const askForText = (goal: string): string => `${goal}\n\n${RULE}`

/** The text without a remark before it. An answer without the line counts as a whole. */
export function textOnly(answer: string): string {
  const line = LINE.exec(answer)
  if (!line) return answer
  return answer.slice(line.index + line[0].length).trim() || answer.slice(0, line.index).trim()
}
