/// <reference types="@directus/extensions/api.d.ts" />
import { request, sleep, type SandboxOperationConfig } from "directus:api";
import { fromError, run, type Send } from "./run.ts";

/** The sandbox throws for every status that is not 2xx and keeps only the status, inside the message. */
const send: Send = async (url, init) => {
  try {
    return await request(url, init as never);
  } catch (error) {
    const refused = fromError(error);
    if (refused) return refused;
    throw error;
  }
};

const operation: SandboxOperationConfig = {
  id: "automatio",
  handler: async (options) => {
    try {
      return await run(options, send, sleep);
    } catch (error) {
      // An Error object reaches the next step as {}. Text arrives as it is.
      throw error instanceof Error ? error.message : String(error);
    }
  },
};

export default operation;
