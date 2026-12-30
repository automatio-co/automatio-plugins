import { MedusaError } from "@medusajs/framework/utils"
import { AutomatioClient } from "./client"

export interface AutomatioOptions {
  /** An Automatio API key. Create one at https://automatio.ai/integrations?tab=api-keys */
  apiKey?: string
}

export default class AutomatioModuleService extends AutomatioClient {
  constructor(_container: Record<string, unknown>, options?: AutomatioOptions) {
    const apiKey = options?.apiKey?.trim()
    if (!apiKey) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Automatio plugin: the option apiKey is empty. Create a key at https://automatio.ai/integrations?tab=api-keys"
      )
    }
    super(apiKey)
  }
}
