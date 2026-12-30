import type { FunctionHandle } from "convex/server"
import { v } from "convex/values"
import { internal } from "./_generated/api.js"
import type { Doc, Id } from "./_generated/dataModel.js"
import { env, internalAction, internalMutation, internalQuery, type MutationCtx, mutation, query } from "./_generated/server.js"
import { AutomatioClient, AutomatioError } from "./automatio.js"
import { status } from "./schema.js"

/** An action can die without a word, so the next look is planned before each one. */
const SAFETY_MS = 5 * 60_000
const FOLLOW_MS = 24 * 60 * 60_000
const LIST_LIMIT = 100

const taskView = v.object({
  id: v.string(),
  goal: v.string(),
  status,
  owner: v.optional(v.string()),
  result: v.optional(v.string()),
  error: v.optional(v.string()),
  creditsSpent: v.number(),
  createdAt: v.number(),
  /** The page at Automatio where the agent's work can be watched and its questions answered. */
  url: v.optional(v.string()),
})

const view = (task: Doc<"tasks">) => ({
  id: task._id as string,
  goal: task.goal,
  status: task.status,
  owner: task.owner,
  result: task.result,
  error: task.error,
  creditsSpent: task.creditsSpent,
  createdAt: task._creationTime,
  url: task.jobId && `https://automatio.ai/chat/${encodeURIComponent(task.jobId)}`,
})

const ended = (task: Doc<"tasks">) => ["completed", "failed", "cancelled"].includes(task.status)

/** First every 4 seconds, later every 30. A task that waits for a person is looked at once a minute. */
const pause = (task: Doc<"tasks">) =>
  task.status === "awaiting_input" ? 60_000 : Math.min(30_000, 4000 + Math.max(0, task.looks - 10) * 1000)

export const start = mutation({
  args: { goal: v.string(), owner: v.optional(v.string()), onEnd: v.optional(v.string()) },
  returns: v.string(),
  handler: async (ctx, args) => {
    const goal = args.goal.trim()
    if (!goal) throw new Error("Give the agent a goal.")
    const id = await ctx.db.insert("tasks", { ...args, goal, status: "queued", creditsSpent: 0, looks: 0 })
    await ctx.scheduler.runAfter(0, internal.tasks.look, { id })
    return id
  },
})

export const get = query({
  args: { id: v.string() },
  returns: v.union(taskView, v.null()),
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("tasks", args.id)
    const task = id && (await ctx.db.get(id))
    return task ? view(task) : null
  },
})

/** The newest tasks of one owner. */
export const list = query({
  args: { owner: v.string(), limit: v.optional(v.number()) },
  returns: v.array(taskView),
  handler: async (ctx, args) => {
    const tasks = await ctx.db
      .query("tasks")
      .withIndex("owner", q => q.eq("owner", args.owner))
      .order("desc")
      .take(Math.max(1, Math.min(args.limit ?? 20, LIST_LIMIT)))
    return tasks.map(view)
  },
})

/** Removes the task from this app. It does not stop the agent: that is done in Automatio. */
export const remove = mutation({
  args: { id: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("tasks", args.id)
    const task = id && (await ctx.db.get(id))
    if (!task) return null
    if (task.nextLook) await ctx.scheduler.cancel(task.nextLook)
    await ctx.db.delete(task._id)
    return null
  },
})

export const look = internalMutation({
  args: { id: v.id("tasks") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const task = await ctx.db.get(id)
    if (!task || ended(task)) return null
    if (Date.now() - task._creationTime > FOLLOW_MS) {
      await finish(ctx, id, { status: "failed", error: "The task did not end within a day. Look at it in Automatio." })
      return null
    }
    await ctx.scheduler.runAfter(0, internal.tasks.ask, { id })
    const nextLook = await ctx.scheduler.runAfter(SAFETY_MS, internal.tasks.look, { id })
    await ctx.db.patch(id, { looks: task.looks + 1, nextLook })
    return null
  },
})

export const read = internalQuery({
  args: { id: v.id("tasks") },
  returns: v.union(v.object({ goal: v.string(), jobId: v.optional(v.string()) }), v.null()),
  handler: async (ctx, { id }) => {
    const task = await ctx.db.get(id)
    return task && { goal: task.goal, jobId: task.jobId }
  },
})

export const ask = internalAction({
  args: { id: v.id("tasks") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const task = await ctx.runQuery(internal.tasks.read, { id })
    if (!task) return null
    const client = new AutomatioClient(env.AUTOMATIO_API_KEY)
    try {
      // The row's id is the idempotency key: a second start of the same row returns the same task.
      const seen = task.jobId ? await client.getTask(task.jobId) : await client.startTask(task.goal, `convex-${id}`)
      await ctx.runMutation(internal.tasks.note, {
        id,
        status: seen.status,
        jobId: seen.id,
        creditsSpent: seen.creditsSpent,
        result: seen.result ?? undefined,
        withheld: seen.withheld,
      })
    } catch (error) {
      if (!(error instanceof AutomatioError)) throw error
      const passing = error.status === 429 || error.status >= 500
      await ctx.runMutation(internal.tasks.note, passing ? { id } : { id, status: "failed", error: error.message })
    }
    return null
  },
})

export const note = internalMutation({
  args: {
    id: v.id("tasks"),
    status: v.optional(status),
    jobId: v.optional(v.string()),
    creditsSpent: v.optional(v.number()),
    result: v.optional(v.string()),
    error: v.optional(v.string()),
    withheld: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, { id, withheld, ...news }) => {
    const task = await ctx.db.get(id)
    if (!task || ended(task)) return null
    if (task.nextLook) await ctx.scheduler.cancel(task.nextLook)
    const now = { ...task, ...news }
    if (ended(now)) {
      const failedWith = now.status === "failed" ? (news.error ?? news.result) : undefined
      const error = withheld ? "Automatio did not hand the answer to this key. You can read it there." : failedWith
      await finish(ctx, id, { ...news, ...(error && { error }) })
      return null
    }
    const nextLook = await ctx.scheduler.runAfter(pause(now), internal.tasks.look, { id })
    await ctx.db.patch(id, { ...news, nextLook })
    return null
  },
})

async function finish(ctx: MutationCtx, id: Id<"tasks">, news: Partial<Doc<"tasks">>) {
  await ctx.db.patch(id, { ...news, nextLook: undefined })
  const task = await ctx.db.get(id)
  if (!task?.onEnd) return
  // On its own, so that a fault in the app's function does not undo the task's result.
  await ctx.scheduler.runAfter(0, task.onEnd as FunctionHandle<"mutation", { task: ReturnType<typeof view> }>, {
    task: view(task),
  })
}
