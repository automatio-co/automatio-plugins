# Automatio for Convex

A [Convex component](https://www.convex.dev/components) for [Automatio](https://automatio.ai): hand an agent a goal in plain words from a mutation, and read its progress and result as a live query. The component follows the task with Convex's own scheduler, so no page has to stay open.

```ts
const id = await automatio.start(ctx, {
  goal: "Find the official website of Example Ltd and say in two sentences what the company does.",
  owner: userId,
  onEnd: internal.research.save, // optional: runs once when the task has ended
})
```

## Install

```bash
npm install @automatio-ai/convex
```

Add it in `convex/convex.config.ts`:

```ts
import automatio from "@automatio-ai/convex/convex.config.js"
import { defineApp } from "convex/server"
import { v } from "convex/values"

const app = defineApp({ env: { AUTOMATIO_API_KEY: v.string() } })
app.use(automatio, { env: { AUTOMATIO_API_KEY: app.env.AUTOMATIO_API_KEY } })

export default app
```

Create an [API key](https://automatio.ai/integrations?tab=api-keys) with "Agent runs" ticked (an account starts with 1,000 free credits, no card). Then run this and paste the key when it asks:

```bash
npx convex env set AUTOMATIO_API_KEY
```

## Use

```ts
import { Automatio, task } from "@automatio-ai/convex"
import { v } from "convex/values"
import { components, internal } from "./_generated/api"
import { internalMutation, mutation, query } from "./_generated/server"

const automatio = new Automatio(components.automatio)

export const start = mutation({
  args: { company: v.string() },
  returns: v.string(),
  handler: async (ctx, { company }): Promise<string> =>
    await automatio.start(ctx, {
      goal: `Find the official website of ${company} and say in two sentences what the company does.`,
      owner: await userId(ctx), // your own sign-in check
      onEnd: internal.research.save,
    }),
})

// A page that uses this query shows the progress and the result by itself.
export const mine = query({
  args: {},
  returns: v.array(task),
  handler: async ctx => await automatio.list(ctx, await userId(ctx)),
})

export const save = internalMutation({
  args: { task },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.task.status === "completed") await ctx.db.insert("notes", { text: args.task.result ?? "" })
    return null
  },
})
```

The whole example is in [`example/convex`](https://github.com/automatio-co/automatio-plugins/tree/main/convex/example/convex).

| Method | What it does |
|---|---|
| `start(ctx, { goal, owner?, onEnd? })` | Starts a task and returns its id at once. |
| `get(ctx, id)` | One task, or `null`. |
| `list(ctx, owner, limit?)` | The newest tasks of one owner: 20, or `limit` up to 100. |
| `remove(ctx, id)` | Removes the task from your app. The agent goes on; stop it in Automatio. |

A task has `id`, `goal`, `status`, `owner`, `result`, `error`, `creditsSpent`, `createdAt` and `url` (the page at Automatio where the work can be watched). `status` is `queued`, `running`, `awaiting_input` (the agent has a question, answer it at `url`), `completed`, `failed` or `cancelled`.

## Good to know

- **These methods check no access.** Every task spends credits of the account the key belongs to, so check in your own functions who may start one, and set a credit limit on the key.
- A task takes from ten seconds to many minutes. It is looked at every 4 seconds at first, later every 30. After a day the component stops following it and marks it `failed`.
- A start that is repeated after a network fault does not start or bill a second task.
- The goal is sent to Automatio. See the [privacy policy](https://automatio.ai/privacy).
- In your own tests: `import { register } from "@automatio-ai/convex/test"`, then `register(t)` with `convex-test`.

Questions: support@automatio.ai. MIT licence.
