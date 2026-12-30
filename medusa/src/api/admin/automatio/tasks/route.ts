import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { AUTOMATIO_MODULE } from "../../../../modules/automatio"
import type AutomatioModuleService from "../../../../modules/automatio/service"
import { answer } from "./answer"
import type { StartTask } from "./schema"

export async function POST(req: AuthenticatedMedusaRequest<StartTask>, res: MedusaResponse): Promise<void> {
  const automatio = req.scope.resolve<AutomatioModuleService>(AUTOMATIO_MODULE)
  await answer(res, () => automatio.startTask(req.validatedBody.goal, req.validatedBody.idempotency_key))
}
