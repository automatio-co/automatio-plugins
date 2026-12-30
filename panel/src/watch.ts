import { ApiError, ConnectionError, getTask, startTask, type Task, type TaskRequest } from "./api.ts"

const POLL_MS = 4_000
const RETRY_MS = 10_000

export interface WatchUpdate {
  task?: Task
  /** Why there is no news right now, while the plugin keeps trying. */
  trouble?: string
}

export interface WatchOptions {
  key: string
  request: TaskRequest
  /** Known once Automatio has accepted the task. */
  jobId: string | null
  signal: AbortSignal
  onUpdate: (update: WatchUpdate) => void
  wait?: (ms: number, signal: AbortSignal) => Promise<void>
}

export function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop)
      resolve()
    }, ms)
    if (signal.aborted) stop()
    else signal.addEventListener("abort", stop, { once: true })
  })
}

/** Worth trying again by itself: no answer, "slow down", or a fault on the server. */
function pauseBefore(error: unknown): number | null {
  if (error instanceof ConnectionError) return RETRY_MS
  if (error instanceof ApiError && (error.status === 429 || error.status >= 500)) {
    return error.retryAfterMs ?? RETRY_MS
  }
  return null
}

/**
 * Start the task (or pick up one that already runs) and follow it until it no
 * longer changes by itself. One request at a time. A lost connection is tried
 * again with the same idempotency key, so a task is never started twice.
 */
export async function watchTask(options: WatchOptions): Promise<Task> {
  const { key, request, signal, onUpdate, wait = sleep } = options
  let jobId = options.jobId
  for (;;) {
    let pause = POLL_MS
    try {
      const task = jobId ? await getTask(key, jobId, signal) : await startTask(key, request, signal)
      jobId = task.jobId
      onUpdate({ task })
      if (task.status !== "running") return task
    } catch (error) {
      const retry = signal.aborted ? null : pauseBefore(error)
      if (retry === null) throw error
      pause = retry
      onUpdate({ trouble: `${(error as Error).message} Trying again.` })
    }
    await wait(pause, signal)
  }
}
