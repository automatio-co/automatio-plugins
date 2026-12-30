import type { Core } from "@strapi/strapi"
import { AutomatioClient, AutomatioError, type Task } from "./automatio"

const PLUGIN = "automatio"
/** Super admins have it; they can give it to other roles under Settings, Roles. */
const PERMISSION = `plugin::${PLUGIN}.use`

type Context = {
  request: { body?: unknown }
  params: Record<string, string>
  body: unknown
  status: number
}

const refuse = (ctx: Context, status: number, message: string) => {
  ctx.status = status
  ctx.body = { error: { status, name: "AutomatioError", message } }
}

async function answer(ctx: Context, strapi: Core.Strapi, work: (client: AutomatioClient) => Promise<Task>) {
  const apiKey = strapi.config.get<string>(`plugin::${PLUGIN}.apiKey`)?.trim()
  if (!apiKey) return refuse(ctx, 503, "No Automatio API key is set for this site.")
  try {
    ctx.body = { task: await work(new AutomatioClient(apiKey)) }
  } catch (error) {
    if (!(error instanceof AutomatioError)) throw error
    // Automatio's 401 and 403 are about the site's key. The admin panel would sign the user out on a 401.
    refuse(ctx, error.status === 401 || error.status === 403 ? 502 : error.status, error.message)
  }
}

const route = (method: "POST" | "GET", path: string, handler: string) => ({
  method,
  path,
  handler,
  config: { policies: [{ name: "admin::hasPermissions", config: { actions: [PERMISSION] } }] },
})

export default {
  config: {
    default: { apiKey: "" },
    validator(config: { apiKey?: unknown }) {
      if (config.apiKey !== undefined && typeof config.apiKey !== "string") {
        throw new Error("The Automatio plugin needs its apiKey as text.")
      }
    },
  },

  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    await strapi
      .service("admin::permission")
      .actionProvider.registerMany([
        { section: "plugins", displayName: "Start Automatio tasks (uses credits)", uid: "use", pluginName: PLUGIN },
      ])
  },

  routes: {
    admin: { type: "admin", routes: [route("POST", "/tasks", "tasks.start"), route("GET", "/tasks/:id", "tasks.find")] },
  },

  controllers: {
    tasks: ({ strapi }: { strapi: Core.Strapi }) => ({
      async start(ctx: Context) {
        const { goal, idempotencyKey } = (ctx.request.body ?? {}) as Record<string, unknown>
        const usable =
          typeof goal === "string" && goal.trim() && goal.length <= 20_000 &&
          typeof idempotencyKey === "string" && idempotencyKey.length >= 8
        if (!usable) return refuse(ctx, 400, "Send a goal and an idempotencyKey.")
        await answer(ctx, strapi, client => client.startTask(goal.trim(), idempotencyKey))
      },
      async find(ctx: Context) {
        await answer(ctx, strapi, client => client.getTask(ctx.params.id ?? ""))
      },
    }),
  },
}
