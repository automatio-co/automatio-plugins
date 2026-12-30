import type { MedusaResponse } from "@medusajs/framework/http"
import { AutomatioError, type Task } from "../../../../modules/automatio/client"

/** Hands a task to the admin, or the reason Automatio gave. Its 401 is about the shop's key, not about the visitor. */
export async function answer(res: MedusaResponse, work: () => Promise<Task>): Promise<void> {
  try {
    res.json({ task: await work() })
  } catch (error) {
    if (!(error instanceof AutomatioError)) throw error
    res.status(error.status === 401 || error.status === 403 ? 502 : error.status).json({ message: error.message })
  }
}
