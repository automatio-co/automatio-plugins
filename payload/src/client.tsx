"use client"
import { Button, useConfig, useForm } from "@payloadcms/ui"
import { type ReactNode, useEffect, useId, useRef, useState } from "react"
import { askForText, textOnly } from "./answer.js"
import type { Task } from "./automatio.js"
import type { Target } from "./targets.js"

const POLL_MS = 4000
const box = {
  width: "100%", padding: 8, font: "inherit", color: "inherit", resize: "vertical",
  background: "var(--theme-input-bg)", border: "1px solid var(--theme-elevation-150)",
} as const
const small = { margin: 0, fontSize: 12, color: "var(--theme-elevation-600)" } as const

function problemOf(task: Task): string | null {
  if (task.status === "failed") return `The task failed. ${task.result ?? ""}`.trim()
  if (task.status === "cancelled") return "The task was stopped in Automatio."
  if (task.status === "awaiting_input") return "The agent has a question. Answer it in Automatio."
  if (task.withheld) return "Automatio did not hand the answer to this key. You can read it there."
  return task.result ? null : "The task ended without an answer."
}

export function AutomatioPanel({ targets }: { targets: Target[] }): ReactNode {
  const { config } = useConfig()
  const { dispatchFields, getDataByPath, setModified } = useForm()
  const id = useId()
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
    const value: unknown = getDataByPath(path)
    return typeof value === "string" ? value : ""
  }

  async function call(path: string, init: RequestInit): Promise<Task> {
    const response = await fetch(`${config.serverURL}${config.routes.api}/automatio/tasks${path}`, {
      credentials: "include",
      ...init,
    })
    const body = (await response.json().catch(() => null)) as { task?: Task; message?: string } | null
    if (!response.ok || !body?.task) throw new Error(body?.message ?? `The server answered with status ${response.status}.`)
    return body.task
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
      ? `${instruction.trim()}\n\nText from the document this is for:\n\n${attached.join("\n\n")}`
      : instruction.trim()
    try {
      let seen = await call("", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ goal: askForText(goal), idempotencyKey: `payload-${crypto.randomUUID()}` }),
        signal,
      })
      while (seen.status === "running") {
        setTask(seen)
        await new Promise(resolve => setTimeout(resolve, POLL_MS))
        signal.throwIfAborted()
        seen = await call(`/${encodeURIComponent(seen.id)}`, { signal })
      }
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

  function write(append: boolean) {
    if (answer === null) return
    const before = read(target)
    dispatchFields({ type: "UPDATE", path: target, value: append && before.trim() ? `${before}\n\n${answer}` : answer })
    setModified(true)
    setNote(`Written into “${targets.find(t => t.path === target)?.label ?? target}”. Check it, then save the document.`)
  }

  const link = task && (
    <a href={`https://automatio.ai/chat/${encodeURIComponent(task.id)}`} rel="noreferrer" target="_blank">
      Open the task in Automatio
    </a>
  )

  return (
    <div className="field-type" style={{ display: "grid", gap: 10 }}>
      <label className="field-label" htmlFor={`${id}-goal`}>
        Ask Automatio
      </label>
      <textarea
        disabled={working}
        id={`${id}-goal`}
        onChange={event => setInstruction(event.target.value)}
        placeholder="What should be found out or written?"
        rows={4}
        style={box}
        value={instruction}
      />
      <details>
        <summary>Send field text along{sent.length > 0 ? ` (${sent.length})` : ""}</summary>
        {targets.map(t => (
          <label key={t.path} style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <input
              checked={sent.includes(t.path)}
              disabled={working}
              onChange={event => setSent(event.target.checked ? [...sent, t.path] : sent.filter(p => p !== t.path))}
              type="checkbox"
            />
            {t.label}
          </label>
        ))}
      </details>
      <div style={{ display: "flex", gap: 8 }}>
        <Button disabled={working || !instruction.trim()} margin={false} onClick={() => void start()} size="small">
          {working ? "Working…" : "Start"}
        </Button>
        {working && (
          <Button
            buttonStyle="secondary"
            margin={false}
            onClick={() => {
              run.current?.abort()
              setWorking(false)
              setNote("No longer waiting here. The task itself goes on; stop it in Automatio.")
            }}
            size="small"
          >
            Stop waiting
          </Button>
        )}
      </div>
      <p style={small}>
        An agent looks this up on the web. It takes from ten seconds to many minutes and uses credits. Keep this page
        open until it ends.
      </p>
      {working && (
        <p role="status" style={{ margin: 0 }}>
          The agent is working{task ? `, ${task.creditsSpent} credits so far` : ""}. {link}
        </p>
      )}
      {answer !== null && (
        <>
          <label className="field-label" htmlFor={`${id}-answer`}>
            Answer
          </label>
          <textarea
            id={`${id}-answer`}
            onChange={event => setAnswer(event.target.value)}
            rows={8}
            style={box}
            value={answer}
          />
          <select aria-label="Field" onChange={event => setTarget(event.target.value)} style={box} value={target}>
            {targets.map(t => (
              <option key={t.path} value={t.path}>
                {t.label}
              </option>
            ))}
          </select>
          <div style={{ display: "flex", gap: 8 }}>
            <Button buttonStyle="secondary" margin={false} onClick={() => write(true)} size="small">
              Add to field
            </Button>
            <Button buttonStyle="secondary" margin={false} onClick={() => write(false)} size="small">
              Replace field
            </Button>
          </div>
          <p style={small}>Written by an AI model. Check the facts before you publish.</p>
        </>
      )}
      {note && (
        <p role="alert" style={{ margin: 0 }}>
          {note} {answer === null && link}
        </p>
      )}
    </div>
  )
}
