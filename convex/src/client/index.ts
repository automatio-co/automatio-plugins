import {
  createFunctionHandle,
  type FunctionReference,
  type GenericDataModel,
  type GenericMutationCtx,
  type GenericQueryCtx,
} from "convex/server"
import { type Infer, v } from "convex/values"
import type { ComponentApi } from "../component/_generated/component.js"

export const taskStatus = v.union(
  v.literal("queued"),
  v.literal("running"),
  v.literal("awaiting_input"),
  v.literal("completed"),
  v.literal("failed"),
  v.literal("cancelled")
)

/** Use it for `returns`, and for the argument of an `onEnd` function. */
export const task = v.object({
  id: v.string(),
  goal: v.string(),
  status: taskStatus,
  owner: v.optional(v.string()),
  result: v.optional(v.string()),
  error: v.optional(v.string()),
  creditsSpent: v.number(),
  createdAt: v.number(),
  url: v.optional(v.string()),
})
export type Task = Infer<typeof task>

type QueryCtx = Pick<GenericQueryCtx<GenericDataModel>, "runQuery">
type MutationCtx = Pick<GenericMutationCtx<GenericDataModel>, "runMutation">

export interface StartOptions {
  /** What the agent should do, in plain words. */
  goal: string
  /** Whose task it is, for example a user id. `list` finds tasks by it. */
  owner?: string
  /** A mutation of your app that runs once when the task has ended. */
  onEnd?: FunctionReference<"mutation", "internal" | "public", { task: Task }>
}

/** These functions check no access. Check in your own function who may start and read tasks. */
export class Automatio {
  readonly component: ComponentApi
  constructor(component: ComponentApi) {
    this.component = component
  }

  /** Starts a task and returns its id at once. Every task spends credits of your Automatio account. */
  async start(ctx: MutationCtx, { goal, owner, onEnd }: StartOptions): Promise<string> {
    return await ctx.runMutation(this.component.tasks.start, {
      goal,
      ...(owner !== undefined && { owner }),
      ...(onEnd && { onEnd: await createFunctionHandle(onEnd) }),
    })
  }

  async get(ctx: QueryCtx, id: string): Promise<Task | null> {
    return await ctx.runQuery(this.component.tasks.get, { id })
  }

  /** The newest tasks of one owner: 20, or `limit` up to 100. */
  async list(ctx: QueryCtx, owner: string, limit?: number): Promise<Task[]> {
    return await ctx.runQuery(this.component.tasks.list, { owner, ...(limit !== undefined && { limit }) })
  }

  /** Removes the task from your app. The agent goes on; stop it in Automatio. */
  async remove(ctx: MutationCtx, id: string): Promise<void> {
    await ctx.runMutation(this.component.tasks.remove, { id })
  }
}
