import { type ReactNode, useEffect, useRef, useState } from "react"
import { askForText, textOnly } from "./answer.ts"
import { ApiError, type Found, readPage, SITE, search, type Task } from "./api.ts"
import { problemOf } from "./problem.ts"
import { watchTask } from "./watch.ts"

export interface Target {
  id: string
  label: string
}

export interface PanelProps {
  apiKey: string
  /** Fields of the open document that take plain text. */
  targets: Target[]
  /** The current text of a field, to send along when the person ticks it. */
  read: (targetId: string) => string
  /** Writes into the open document's form. The person still saves it. */
  write: (targetId: string, text: string) => void | Promise<void>
  /** One value per document: a task that runs is picked up again when the panel opens. */
  storageKey: string
  /** What the person does after text was written into a field. */
  afterWrite?: string
}

type Mode = "task" | "search" | "page"

interface Running {
  goal: string
  idempotencyKey: string
  jobId: string | null
}

const MODES: { id: Mode; label: string; hint: string; field: string; action: string }[] = [
  {
    id: "task",
    label: "Task",
    hint: "An agent opens pages, reads them and answers. This takes from ten seconds to many minutes.",
    field: "What should be found out or written?",
    action: "Start",
  },
  { id: "search", label: "Search", hint: "One web search.", field: "Search the web for", action: "Search" },
  { id: "page", label: "Page", hint: "The main text of one page.", field: "Page address", action: "Read" },
]

export function Panel({ apiKey, targets, read, write, storageKey, afterWrite = "Check it, then save." }: PanelProps): ReactNode {
  const [mode, setMode] = useState<Mode>("task")
  const [text, setText] = useState("")
  const [sent, setSent] = useState<string[]>([])
  const [running, setRunning] = useState<Running | null>(() => restore(storageKey))
  const [task, setTask] = useState<Task | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [answer, setAnswer] = useState<string | null>(null)
  const [found, setFound] = useState<Found[] | null>(null)
  const [target, setTarget] = useState(targets[0]?.id ?? "")
  const [done, setDone] = useState<string | null>(null)
  const call = useRef<AbortController | null>(null)

  useEffect(() => () => call.current?.abort(), [])

  // The task is followed while the panel is open. It goes on in Automatio when the panel closes.
  const goal = running?.goal
  const idempotencyKey = running?.idempotencyKey
  const startJobId = useRef(running?.jobId ?? null)
  useEffect(() => {
    if (!goal || !idempotencyKey) return
    const controller = new AbortController()
    watchTask({
      key: apiKey,
      request: { goal, idempotencyKey },
      jobId: startJobId.current,
      signal: controller.signal,
      onUpdate: ({ task: seen, trouble }) => {
        setNote(trouble ?? null)
        if (!seen) return
        startJobId.current = seen.jobId
        setTask(seen)
        save(storageKey, { goal, idempotencyKey, jobId: seen.jobId })
      },
    }).then(
      ended => {
        save(storageKey, null)
        setRunning(null)
        const problem = problemOf(ended)
        setNote(problem)
        if (!problem) setAnswer(textOnly(ended.result ?? ""))
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        save(storageKey, null)
        setRunning(null)
        setNote(explain(error))
      }
    )
    return () => controller.abort()
  }, [apiKey, goal, idempotencyKey, storageKey])

  const current = MODES.find(m => m.id === mode) ?? MODES[0]!
  const working = busy || running !== null

  async function submit() {
    const input = text.trim()
    if (!input || working) return
    setNote(null)
    setAnswer(null)
    setFound(null)
    setDone(null)
    if (mode === "task") {
      const attached = sent
        .map(id => [targets.find(t => t.id === id)?.label ?? id, read(id).trim()] as const)
        .filter(([, value]) => value)
        .map(([label, value]) => `${label}:\n${value}`)
      const next: Running = {
        goal: askForText(attached.length ? `${input}\n\nText from the document this is for:\n\n${attached.join("\n\n")}` : input),
        idempotencyKey: `panel-${crypto.randomUUID()}`,
        jobId: null,
      }
      startJobId.current = null
      setTask(null)
      save(storageKey, next)
      setRunning(next)
      return
    }
    const controller = new AbortController()
    call.current = controller
    setBusy(true)
    try {
      if (mode === "search") setFound(await search(apiKey, input, controller.signal))
      else setAnswer((await readPage(apiKey, input, controller.signal)).content)
    } catch (error) {
      if (!controller.signal.aborted) setNote(explain(error))
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  async function put(how: "replace" | "append") {
    if (answer === null || !target) return
    const before = read(target)
    const label = targets.find(t => t.id === target)?.label ?? target
    try {
      await write(target, how === "append" && before.trim() ? `${before}\n\n${answer}` : answer)
      setDone(`Written into “${label}”. ${afterWrite}`)
    } catch (error) {
      setDone(null)
      setNote(`Could not write into “${label}”: ${explain(error)}`)
    }
  }

  return (
    <div className="aut">
      <div className="aut-tabs" role="tablist">
        {MODES.map(m => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={m.id === mode}
            disabled={working}
            onClick={() => {
              setMode(m.id)
              setNote(null)
              setAnswer(null)
              setFound(null)
              setDone(null)
            }}
          >
            {m.label}
          </button>
        ))}
      </div>
      <label>
        <span>{current.field}</span>
        {mode === "task" ? (
          <textarea rows={4} value={text} disabled={working} onChange={e => setText(e.target.value)} />
        ) : (
          <input
            type={mode === "page" ? "url" : "text"}
            placeholder={mode === "page" ? "https://" : undefined}
            value={text}
            disabled={working}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Enter") {
                e.preventDefault()
                void submit()
              }
            }}
          />
        )}
      </label>
      {mode === "task" && targets.length > 0 && (
        <details>
          <summary>Send field text along{sent.length > 0 ? ` (${sent.length})` : ""}</summary>
          {targets.map(t => (
            <label key={t.id} className="aut-tick">
              <input
                type="checkbox"
                checked={sent.includes(t.id)}
                disabled={working}
                onChange={e => setSent(e.target.checked ? [...sent, t.id] : sent.filter(id => id !== t.id))}
              />
              <span>{t.label}</span>
            </label>
          ))}
        </details>
      )}
      <button type="button" className="aut-main" disabled={working || !text.trim()} onClick={() => void submit()}>
        {working ? "Working…" : current.action}
      </button>
      <p className="aut-hint">{current.hint}</p>

      {running && (
        <p role="status">
          The agent is working{task ? `, ${task.creditsSpent} credits so far` : ""}. You can close this and come back.{" "}
          {(task?.jobId ?? running.jobId) && <Follow id={(task?.jobId ?? running.jobId) as string} />}{" "}
          <button
            type="button"
            className="aut-link"
            onClick={() => {
              save(storageKey, null)
              setRunning(null)
              setNote("No longer waiting here. The task itself goes on; stop it in Automatio.")
            }}
          >
            Stop waiting
          </button>
        </p>
      )}
      {note && (
        <p role="alert" className="aut-note">
          {note} {!running && task && mode === "task" && answer === null && <Follow id={task.jobId} />}
        </p>
      )}
      {found && (
        <ul className="aut-found">
          {found.length === 0 && <li>Nothing found.</li>}
          {found.map(r => (
            <li key={r.url}>
              <a href={r.url} target="_blank" rel="noreferrer">
                {r.title}
              </a>
              <span>{r.description}</span>
              <button
                type="button"
                className="aut-link"
                onClick={() => {
                  setMode("page")
                  setText(r.url)
                  setFound(null)
                }}
              >
                Read this page
              </button>
            </li>
          ))}
        </ul>
      )}
      {answer !== null && (
        <>
          <label>
            <span>Answer. You can change it before you use it.</span>
            <textarea rows={10} value={answer} onChange={e => setAnswer(e.target.value)} />
          </label>
          {targets.length > 0 ? (
            <div className="aut-row">
              <select aria-label="Field" value={target} onChange={e => setTarget(e.target.value)}>
                {targets.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <button type="button" onClick={() => void put("append")}>
                Add to field
              </button>
              <button type="button" onClick={() => void put("replace")}>
                Replace field
              </button>
            </div>
          ) : (
            <p className="aut-hint">This document has no text field to write into. Copy the answer by hand.</p>
          )}
          <p className="aut-hint">Written by an AI model. Check facts before you publish.</p>
        </>
      )}
      {done && <p role="status">{done}</p>}
    </div>
  )
}

function Follow({ id }: { id: string }) {
  return (
    <a href={`${SITE}/chat/${encodeURIComponent(id)}`} target="_blank" rel="noreferrer">
      Open the task in Automatio
    </a>
  )
}

function explain(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) {
    return "Automatio refused the API key. Enter a working key in the settings of this plugin."
  }
  return error instanceof Error ? error.message : String(error)
}

function restore(key: string): Running | null {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null")
    if (saved && typeof saved === "object" && "goal" in saved && "idempotencyKey" in saved) return saved as Running
  } catch {
    // Storage can be blocked inside a frame. Then a closed panel forgets its task.
  }
  return null
}

function save(key: string, running: Running | null) {
  try {
    if (running) sessionStorage.setItem(key, JSON.stringify(running))
    else sessionStorage.removeItem(key)
  } catch {
    // See restore.
  }
}
