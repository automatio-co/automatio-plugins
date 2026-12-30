import { Automatio, task } from "@automatio-ai/convex"
import { v } from "convex/values"
import { components, internal } from "./_generated/api"
import { internalMutation, mutation, query } from "./_generated/server"

const automatio = new Automatio(components.automatio)

/** Your own access rule. Without one, everybody who knows the function's name could spend your credits. */
async function userId(ctx: { auth: { getUserIdentity: () => Promise<{ subject: string } | null> } }) {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) throw new Error("Sign in first.")
  return identity.subject
}

export const start = mutation({
  args: { company: v.string() },
  returns: v.string(),
  handler: async (ctx, { company }): Promise<string> =>
    await automatio.start(ctx, {
      goal: `Find the official website of ${company} and say in two sentences what the company does.`,
      owner: await userId(ctx),
      onEnd: internal.research.save,
    }),
})

/** A page that uses this query shows the progress and the result by itself. */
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
