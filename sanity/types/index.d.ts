import type { PluginOptions } from "sanity"

export interface AutomatioOptions {
  /** The document types that get the panel, by schema name. Default: every type with a text field. */
  types?: string[]
}

export declare const automatio: (options?: AutomatioOptions | void) => PluginOptions
