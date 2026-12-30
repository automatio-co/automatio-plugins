import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"

export const status = v.union(
  v.literal("queued"),
  v.literal("running"),
  v.literal("awaiting_input"),
  v.literal("completed"),
  v.literal("failed"),
  v.literal("cancelled")
)

export default defineSchema({
  tasks: defineTable({
    goal: v.string(),
    status,
    /** Whose task it is, in the app's own words. */
    owner: v.optional(v.string()),
    /** The task's id at Automatio, once it is started there. */
    jobId: v.optional(v.string()),
    result: v.optional(v.string()),
    error: v.optional(v.string()),
    creditsSpent: v.number(),
    looks: v.number(),
    nextLook: v.optional(v.id("_scheduled_functions")),
    onEnd: v.optional(v.string()),
  }).index("owner", ["owner"]),
})
