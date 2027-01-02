import type { PanelComponent } from "@strapi/content-manager/strapi-admin"
import { Box, Button, Checkbox, Field, Flex, SingleSelect, SingleSelectOption, Textarea, Typography } from "@strapi/design-system"
import { unstable_useContentManagerContext, useFetchClient, useForm, useRBAC } from "@strapi/strapi/admin"
import { useEffect, useRef, useState } from "react"
import { askForText, textOnly } from "./answer"
import { type Target, textTargets } from "./targets"

interface Task {
  id: string
  status: "running" | "awaiting_input" | "completed" | "failed" | "cancelled"
  result: string | null
  creditsSpent: number
  withheld: boolean
}

const POLL_MS = 4000
const PERMISSIONS = { use: [{ action: "plugin::automatio.use", subject: null }] }

function problemOf(task: Task): string | null {
  if (task.status === "failed") return `The task failed. ${task.result ?? ""}`.trim()
  if (task.status === "cancelled") return "The task was stopped in Automatio."
  if (task.status === "awaiting_input") return "The agent has a question. Answer it in Automatio."
  if (task.withheld) return "Automatio did not hand the answer to this key. You can read it there."
  return task.result ? null : "The task ended without an answer."
}

const wordsOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

function Panel({ targets }: { targets: Target[] }) {
  const { get, post } = useFetchClient()
  const values = useForm<Record<string, unknown>>("AutomatioPanel", state => state.values as Record<string, unknown>)
  const onChange = useForm("AutomatioPanel", state => state.onChange)
  const [instruction, setInstruction] = useState("")
  const [sent, setSent] = useState<string[]>([])
  const [task, setTask] = useState<Task | null>(null)
  const [working, setWorking] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [answer, setAnswer] = useState<string | null>(null)
  const [target, setTarget] = useState(targets[0]?.path ?? "")
  const run = useRef<AbortController | null>(null)
  useEffect(() => () => run.current?.abort(), [])

  const read = (path: string): string => {
    const value = values?.[path]
    return typeof value === "string" ? value : ""
  }

  async function start() {
    const controller = new AbortController()
    run.current = controller
    const { signal } = controller
    setWorking(true)
    setNote(null)
    setAnswer(null)
    setTask(null)
    const attached = targets
      .filter(t => sent.includes(t.path) && read(t.path).trim())
      .map(t => `${t.label}:\n${read(t.path).trim()}`)
    const goal = attached.length
      ? `${instruction.trim()}\n\nText from the entry this is for:\n\n${attached.join("\n\n")}`
      : instruction.trim()
    try {
      const idempotencyKey = `strapi-${crypto.getRandomValues(new Uint32Array(4)).join("-")}`
      let seen = (await post<{ task: Task }>("/automatio/tasks", { goal: askForText(goal), idempotencyKey })).data.task
      while (seen.status === "running") {
        signal.throwIfAborted()
        setTask(seen)
        await new Promise(resolve => setTimeout(resolve, POLL_MS))
        signal.throwIfAborted()
        seen = (await get<{ task: Task }>(`/automatio/tasks/${encodeURIComponent(seen.id)}`)).data.task
      }
      signal.throwIfAborted()
      setTask(seen)
      const problem = problemOf(seen)
      if (problem) setNote(problem)
      else setAnswer(textOnly(seen.result ?? ""))
    } catch (error) {
      if (!signal.aborted) setNote(wordsOf(error))
    } finally {
      if (!signal.aborted) setWorking(false)
    }
  }

  function write(append: boolean) {
    if (answer === null) return
    const before = read(target)
    onChange(target, append && before.trim() ? `${before}\n\n${answer}` : answer)
    setNote(`Written into “${target}”. Check it, then save the entry.`)
  }

  const link = task && (
    <a href={`https://automatio.ai/chat/${encodeURIComponent(task.id)}`} rel="noreferrer" target="_blank">
      Open the task in Automatio
    </a>
  )

  return (
    <Flex alignItems="stretch" direction="column" gap={3} width="100%">
      <Field.Root name="automatio-goal">
        <Field.Label>What should be found out or written?</Field.Label>
        <Textarea
          disabled={working}
          onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => setInstruction(event.target.value)}
          value={instruction}
        />
      </Field.Root>
      <Box>
        <Typography textColor="neutral600" variant="pi">
          Send field text along
        </Typography>
        {targets.map(t => (
          <Box key={t.path} paddingTop={1}>
            <Checkbox
              checked={sent.includes(t.path)}
              disabled={working}
              onCheckedChange={checked => setSent(checked === true ? [...sent, t.path] : sent.filter(p => p !== t.path))}
            >
              {t.label}
            </Checkbox>
          </Box>
        ))}
      </Box>
      <Flex gap={2}>
        <Button disabled={working || !instruction.trim()} loading={working} onClick={() => void start()} type="button">
          Start
        </Button>
        {working && (
          <Button
            onClick={() => {
              run.current?.abort()
              setWorking(false)
              setNote("No longer waiting here. The task itself goes on; stop it in Automatio.")
            }}
            type="button"
            variant="tertiary"
          >
            Stop waiting
          </Button>
        )}
      </Flex>
      <Typography textColor="neutral600" variant="pi">
        An agent looks this up on the web. It takes from ten seconds to many minutes and uses credits. Keep this page
        open until it ends.
      </Typography>
      {working && (
        <Typography role="status" tag="p">
          The agent is working{task ? `, ${task.creditsSpent} credits so far` : ""}. {link}
        </Typography>
      )}
      {answer !== null && (
        <>
          <Field.Root name="automatio-answer">
            <Field.Label>Answer</Field.Label>
            <Textarea
              onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => setAnswer(event.target.value)}
              value={answer}
            />
          </Field.Root>
          <Field.Root name="automatio-target">
            <Field.Label>Field</Field.Label>
            <SingleSelect onChange={value => setTarget(String(value))} value={target}>
              {targets.map(t => (
                <SingleSelectOption key={t.path} value={t.path}>
                  {t.label}
                </SingleSelectOption>
              ))}
            </SingleSelect>
          </Field.Root>
          <Flex gap={2}>
            <Button onClick={() => write(true)} type="button" variant="secondary">
              Add to field
            </Button>
            <Button onClick={() => write(false)} type="button" variant="secondary">
              Replace field
            </Button>
          </Flex>
          <Typography textColor="neutral600" variant="pi">
            Written by an AI model. Check the facts before you publish.
          </Typography>
        </>
      )}
      {note && (
        <Typography role="alert" tag="p">
          {note} {answer === null && link}
        </Typography>
      )}
    </Flex>
  )
}

export const AutomatioPanel: PanelComponent = ({ activeTab }) => {
  const { contentType } = unstable_useContentManagerContext()
  const {
    allowedActions: { canUse },
  } = useRBAC(PERMISSIONS)
  const targets = textTargets(contentType?.attributes ?? {})
  // The published version of an entry cannot be edited.
  if (!canUse || activeTab === "published" || targets.length === 0) return null
  return { title: "Automatio", content: <Panel targets={targets} /> }
}
