export interface Reply {
  status: number;
  data: unknown;
}
export type Send = (
  url: string,
  init: { method: "GET" | "POST"; headers: Record<string, string>; body?: Record<string, unknown> }
) => Promise<Reply>;
export type Sleep = (ms: number) => Promise<void>;

export interface Options {
  action?: string;
  apiKey?: string;
  goal?: string;
  waitSeconds?: number;
  taskId?: string;
  query?: string;
  country?: string;
  url?: string;
  fullPage?: boolean;
}

const BASE = "https://automatio.ai/api/v1";
const KEYS = "https://automatio.ai/integrations?tab=api-keys";
const POLL_MS = 5000;
const MAX_WAIT_SECONDS = 1800;
const TRIES = 3;

/** Runs one action. The value it returns goes to the next step of the Flow; a throw takes the Flow's reject path. */
export async function run(options: Options, send: Send, sleep: Sleep): Promise<unknown> {
  const apiKey = text(options.apiKey);
  if (!apiKey) throw new Error(`Automatio: enter an API key. Create one at ${KEYS}`);

  /** `again`: the call may be repeated after a server or network error, because a repeat costs nothing and starts nothing twice. */
  const call = async (method: "GET" | "POST", path: string, again: boolean, body?: Record<string, unknown>) => {
    for (let attempt = 1; ; attempt++) {
      const last = attempt >= TRIES;
      let reply: Reply;
      try {
        reply = await send(BASE + path, {
          method,
          headers: {
            Authorization: `Bearer ${apiKey}`,
            Accept: "application/json",
            ...(body ? { "Content-Type": "application/json" } : {}),
          },
          ...(body ? { body } : {}),
        });
      } catch (error) {
        if (last || !again) throw new Error(`Could not reach Automatio: ${message(error)}`);
        await sleep(attempt * 1000);
        continue;
      }
      if (reply.status >= 200 && reply.status < 300) return record(reply.data);
      if (!last && (reply.status === 429 || (again && reply.status >= 500))) {
        await sleep(attempt * 2000);
        continue;
      }
      throw new Error(refusal(reply));
    }
  };

  const tool = async (name: string, body: Record<string, unknown>) => {
    const answer = await call("POST", `/tools/${name}`, false, body);
    if (answer.success === false || !answer.data) {
      throw new Error(`Automatio: ${text(answer.error) || "the answer held no data"}`);
    }
    return record(answer.data);
  };

  const look = async (taskId: string) => {
    const task = await call("GET", `/agent/${encodeURIComponent(taskId)}`, true);
    return {
      taskId,
      status: text(task.status),
      result: task.result ?? null,
      creditsSpent: task.creditsSpent ?? 0,
      ...(task.awaitingInput ? { awaitingInput: task.awaitingInput } : {}),
      ...(task.resultWithheld ? { resultWithheld: task.resultWithheld } : {}),
    };
  };

  switch (options.action ?? "task") {
    case "task": {
      const goal = need(options.goal, "Goal");
      const wait = Math.min(Math.max(Number(options.waitSeconds ?? 300) || 0, 0), MAX_WAIT_SECONDS);
      const started = await call("POST", "/agent", true, { goal, idempotencyKey: newKey() });
      const taskId = text(started.jobId);
      for (let waited = 0; ; waited += POLL_MS) {
        const task = await look(taskId);
        if (task.status === "failed" || task.status === "cancelled") {
          throw new Error(`Automatio: task ${taskId} ${task.status}. ${text(task.result)}`.trim());
        }
        if (task.status !== "running" || waited + POLL_MS > wait * 1000) return task;
        await sleep(POLL_MS);
      }
    }
    case "get_task":
      return look(need(options.taskId, "Task ID"));
    case "search": {
      const country = text(options.country).toLowerCase();
      const data = await tool("web_search", {
        query: need(options.query, "Query"),
        ...(country ? { country } : {}),
      });
      const results = Array.isArray(data.results) ? data.results.map(record) : [];
      return {
        results: results.map(({ title, url, description, date }) => ({ title, url, description, date })),
      };
    }
    case "read_page": {
      const { url, title, content } = await tool("web_read_url", { url: need(options.url, "Page address") });
      return { url, title, content };
    }
    case "screenshot": {
      const { screenshotUrl, url, title, expiresAt } = await tool("web_screenshot", {
        url: need(options.url, "Page address"),
        fullPage: options.fullPage === true,
      });
      return { screenshotUrl, url, title, expiresAt };
    }
    default:
      throw new Error(`Automatio: unknown action "${options.action}"`);
  }
}

const MEANING: Record<number, string> = {
  400: "a field has a value it cannot use. Check the options of this step.",
  401: `the API key is wrong or was deleted. Create one at ${KEYS}`,
  402: "no credits are left, or the key has reached its limit. Look at https://automatio.ai/pricing and at the key's limit.",
  403: `this key may not do that. Tick "Agent runs" for tasks and the web tools for the other actions at ${KEYS}`,
  404: "no task with this ID belongs to the key.",
  429: "too many calls in a short time, or the key has reached its limit for today.",
};

function refusal({ status, data }: Reply): string {
  const body = record(data);
  const remedy = record(body.remedy);
  const said = text(body.error) || MEANING[status] || "the call failed on Automatio's side. Try again later.";
  return [`Automatio (${status}): ${said}`, text(remedy.action), text(remedy.url)].filter(Boolean).join(" ");
}

/** Reads the status out of "Request failed with status code 402". */
export function fromError(error: unknown): Reply | undefined {
  const status = Number(/status code (\d{3})/.exec(message(error))?.[1]);
  return status ? { status, data: {} } : undefined;
}

function need(value: unknown, label: string): string {
  const found = text(value);
  if (!found) throw new Error(`Automatio: "${label}" is empty`);
  return found;
}

/** The sandbox hands a reply over as an object or as its JSON text. */
function record(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      return record(JSON.parse(value));
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The sandbox has no crypto object. The key only has to differ from this account's other tasks. */
function newKey(): string {
  const part = () => Math.random().toString(36).slice(2, 12);
  return `directus-${Date.now().toString(36)}-${part()}${part()}`;
}
