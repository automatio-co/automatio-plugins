import { z } from "@medusajs/framework/zod"

export const StartTask = z.object({
  goal: z.string().trim().min(1).max(20_000),
  idempotency_key: z.string().min(8).max(200),
})
export type StartTask = z.infer<typeof StartTask>
