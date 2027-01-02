import { api, Button, Label, type PageContextValue, Textarea, useUserSettings } from "@vendure/dashboard"
import { useEffect, useRef, useState } from "react"
import { askForText, textOnly } from "./answer"

interface Task {
  id: string
  status: string
  result: string | null
  creditsSpent: number
  withheld: boolean
}

const TASK = "id status result creditsSpent withheld"
const START = `mutation StartAutomatioTask($goal: String!, $idempotencyKey: String!) {
  startAutomatioTask(goal: $goal, idempotencyKey: $idempotencyKey) { ${TASK} }
}`
const LOOK = `query AutomatioTask($id: String!) { automatioTask(id: $id) { ${TASK} } }`
const POLL_MS = 4000
const FIRST_INSTRUCTION =
  "Look up this product on the web, first on the maker's own site. Write a product description of about 80 words with facts you found. Leave out what you could not confirm."

function problemOf(task: Task): string | null {
  if (task.status === "failed") return `The task failed. ${task.result ?? ""}`.trim()
  if (task.status === "cancelled") return "The task was stopped in Automatio."
  if (task.status === "awaiting_input") return "The agent has a question. Answer it in Automatio."
  if (task.withheld) return "Automatio did not hand the answer to this key. You can read it there."
  return task.result ? null : "The task ended without an answer."
}

/** The description field holds HTML. The answer is shown as text, so nothing in it may act as markup. */
function toHtml(text: string): string {
  const safe = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  return safe
    .split(/\n\s*\n/)
    .map(part => `<p>${part.trim().replace(/\n/g, "<br>")}</p>`)
    .join("")
}

const toText = (html: string) => new DOMParser().parseFromString(html, "text/html").body.textContent?.trim() ?? ""

export function ProductResearch({ context }: { context: PageContextValue }) {
  const { contentLanguage } = useUserSettings().settings
  const [instruction, setInstruction] = useState(FIRST_INSTRUCTION)
  const [task, setTask] = useState<Task | null>(null)
  const [working, setWorking] = useState(false)
  const [answer, setAnswer] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const run = useRef<AbortController | null>(null)
  useEffect(() => () => run.current?.abort(), [])

  /** The product in the language that is being edited. */
  const words = () => {
    const translations: { languageCode: string; name?: string; description?: string }[] =
      context.form?.getValues("translations") ?? []
    const index = translations.findIndex(t => t.languageCode === contentLanguage)
    return { index, name: translations[index]?.name ?? "", description: translations[index]?.description ?? "" }
  }

  async function start() {
    const controller = new AbortController()
    run.current = controller
    const { signal } = controller
    setWorking(true)
    setTask(null)
    setAnswer(null)
    setNote(null)
    const { name, description } = words()
    const facts = [`Name: ${name || context.entity?.name}`, toText(description) && `Description now: ${toText(description)}`]
    const goal = askForText(`${instruction.trim()}\n\nThe product:\n${facts.filter(Boolean).join("\n")}`)
    const idempotencyKey = `vendure-${crypto.getRandomValues(new Uint32Array(4)).join("-")}`
    try {
      let seen: Task = ((await api.mutate(START, { goal, idempotencyKey })) as { startAutomatioTask: Task }).startAutomatioTask
      while (seen.status === "running") {
        signal.throwIfAborted()
        setTask(seen)
        await new Promise(resolve => setTimeout(resolve, POLL_MS))
        signal.throwIfAborted()
        seen = ((await api.query(LOOK, { id: seen.id })) as { automatioTask: Task }).automatioTask
      }
      signal.throwIfAborted()
      setTask(seen)
      const problem = problemOf(seen)
      if (problem) setNote(problem)
      else setAnswer(textOnly(seen.result ?? ""))
    } catch (error) {
      if (!signal.aborted) setNote(error instanceof Error ? error.message : String(error))
    } finally {
      if (!signal.aborted) setWorking(false)
    }
  }

  function put() {
    const { index } = words()
    if (answer === null || !context.form) return
    if (index === -1) {
      setNote("This product has no text in the language you are editing. Add its name first.")
      return
    }
    context.form.setValue(`translations.${index}.description`, toHtml(answer), { shouldDirty: true, shouldTouch: true })
    setNote("Written into the description. Check it, then press Update.")
  }

  const link = task && (
    <a className="underline" href={`https://automatio.ai/chat/${encodeURIComponent(task.id)}`} rel="noreferrer" target="_blank">
      Open the task in Automatio
    </a>
  )

  return (
    <div className="flex flex-col gap-3">
      <Label htmlFor="automatio-instruction">What should the agent find out or write?</Label>
      <Textarea
        disabled={working}
        id="automatio-instruction"
        onChange={event => setInstruction(event.target.value)}
        rows={4}
        value={instruction}
      />
      <div className="flex gap-2">
        <Button disabled={working || !instruction.trim()} onClick={() => void start()} type="button">
          {working ? "Working…" : "Start"}
        </Button>
        {working && (
          <Button
            onClick={() => {
              run.current?.abort()
              setWorking(false)
              setNote("No longer waiting here. The task itself goes on; stop it in Automatio.")
            }}
            type="button"
            variant="outline"
          >
            Stop waiting
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        The text above and this product's name and description are sent to Automatio. A task takes from ten seconds to
        many minutes and uses credits. Keep this page open until it ends.
      </p>
      {working && (
        <p className="text-sm" role="status">
          The agent is working{task ? `, ${task.creditsSpent} credits so far` : ""}. {link}
        </p>
      )}
      {answer !== null && (
        <>
          <Label htmlFor="automatio-answer">Answer. Written by an AI model: check the facts before you save.</Label>
          <Textarea id="automatio-answer" onChange={event => setAnswer(event.target.value)} rows={8} value={answer} />
          <div>
            <Button disabled={!answer.trim()} onClick={put} type="button" variant="outline">
              Use as description
            </Button>
          </div>
        </>
      )}
      {note && (
        <p className="text-sm" role="alert">
          {note} {answer === null && link}
        </p>
      )}
    </div>
  )
}
