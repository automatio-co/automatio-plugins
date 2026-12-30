import type { Config, PayloadHandler, PayloadRequest } from "payload"
import { AutomatioClient, AutomatioError, type Task } from "./automatio.js"
import { textTargets } from "./targets.js"

export interface AutomatioPluginOptions {
  /** An Automatio API key. It stays on the server. Create one at https://automatio.ai/integrations?tab=api-keys */
  apiKey: string | undefined
  /** The collections whose documents get the panel, by slug. */
  collections: string[]
  /** Who may start tasks and spend credits. Default: every signed-in user of the admin panel. */
  access?: (req: PayloadRequest) => boolean | Promise<boolean>
}

export const automatioPlugin =
  (options: AutomatioPluginOptions) =>
  (config: Config): Config => {
    const apiKey = options.apiKey?.trim()
    // Without a key there is nothing to show. The panel stores nothing, so the database schema stays the same.
    if (!apiKey) return config
    const client = new AutomatioClient(apiKey)

    const allowed =
      options.access ??
      ((req: PayloadRequest) => Boolean(req.user) && req.user?.collection === req.payload.config.admin.user)

    const guarded =
      (work: (req: PayloadRequest) => Promise<Task | Response>): PayloadHandler =>
      async req => {
        if (!(await allowed(req))) return Response.json({ message: "You may not use Automatio here." }, { status: 403 })
        try {
          const done = await work(req)
          return done instanceof Response ? done : Response.json({ task: done })
        } catch (error) {
          if (!(error instanceof AutomatioError)) throw error
          // Automatio's 401 and 403 are about the site's key, not about the visitor.
          const status = error.status === 401 || error.status === 403 ? 502 : error.status
          return Response.json({ message: error.message }, { status })
        }
      }

    const start = guarded(async req => {
      const body: unknown = await req.json?.().catch(() => null)
      const { goal, idempotencyKey } = (body ?? {}) as Record<string, unknown>
      if (typeof goal !== "string" || !goal.trim() || goal.length > 20_000 || typeof idempotencyKey !== "string" || idempotencyKey.length < 8) {
        return Response.json({ message: "Send a goal and an idempotencyKey." }, { status: 400 })
      }
      return client.startTask(goal.trim(), idempotencyKey)
    })
    const look = guarded(async req => client.getTask(String(req.routeParams?.id ?? "")))

    return {
      ...config,
      collections: (config.collections ?? []).map(collection => {
        if (!options.collections.includes(collection.slug)) return collection
        const targets = textTargets(collection.fields)
        if (targets.length === 0) return collection
        return {
          ...collection,
          fields: [
            ...collection.fields,
            {
              name: "automatio",
              type: "ui",
              admin: {
                position: "sidebar",
                components: {
                  Field: { path: "@automatio-ai/payload-plugin-automatio/client#AutomatioPanel", clientProps: { targets } },
                },
              },
            },
          ],
        }
      }),
      endpoints: [
        ...(config.endpoints ?? []),
        { path: "/automatio/tasks", method: "post", handler: start },
        { path: "/automatio/tasks/:id", method: "get", handler: look },
      ],
    }
  }
