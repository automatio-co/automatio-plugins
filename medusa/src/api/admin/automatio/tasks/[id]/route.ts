import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { AUTOMATIO_MODULE } from "../../../../../modules/automatio"
import type AutomatioModuleService from "../../../../../modules/automatio/service"
import { answer } from "../answer"

export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse): Promise<void> {
  const automatio = req.scope.resolve<AutomatioModuleService>(AUTOMATIO_MODULE)
  await answer(res, () => automatio.getTask(req.params.id))
}
