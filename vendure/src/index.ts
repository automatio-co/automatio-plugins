import { Args, Mutation, Query, Resolver } from "@nestjs/graphql"
import {
  Allow,
  PermissionDefinition,
  PluginCommonModule,
  RuntimeVendureConfig,
  Type,
  UserInputError,
  VendurePlugin,
} from "@vendure/core"
import { gql } from "graphql-tag"
import { AutomatioClient, type Task } from "./client"

/**
 * Options of the {@link AutomatioPlugin}.
 *
 * @category Plugin
 */
export interface AutomatioPluginOptions {
  /** An Automatio API key. It stays on the server. Create one at https://automatio.ai/integrations?tab=api-keys */
  apiKey: string
}

/**
 * The permission to start tasks. Every task spends credits of the Automatio account the key belongs to.
 *
 * @category Plugin
 */
export const useAutomatio = new PermissionDefinition({
  name: "UseAutomatio",
  description: "Start Automatio tasks (uses credits)",
})

/** @internal */
@Resolver()
export class AutomatioResolver {
  @Mutation()
  @Allow(useAutomatio.Permission)
  startAutomatioTask(@Args() args: { goal: string; idempotencyKey: string }): Promise<Task> {
    const goal = args.goal.trim()
    if (!goal || goal.length > 20_000 || args.idempotencyKey.length < 8) {
      throw new UserInputError("Send a goal and an idempotencyKey.")
    }
    return client().startTask(goal, args.idempotencyKey)
  }

  @Query()
  @Allow(useAutomatio.Permission)
  automatioTask(@Args() args: { id: string }): Promise<Task> {
    return client().getTask(args.id)
  }
}

function client(): AutomatioClient {
  const apiKey = AutomatioPlugin.options?.apiKey?.trim()
  if (!apiKey) throw new UserInputError("No Automatio API key is set for this shop.")
  return new AutomatioClient(apiKey)
}

/**
 * Adds a block to the product page of the Dashboard: an Automatio agent looks the product up on the web and
 * drafts its description.
 *
 * @category Plugin
 */
@VendurePlugin({
  imports: [PluginCommonModule],
  compatibility: "^3.0.0",
  adminApiExtensions: {
    schema: gql`
      type AutomatioTask {
        id: String!
        "running, awaiting_input, completed, failed or cancelled"
        status: String!
        result: String
        creditsSpent: Int!
        "Automatio finished but does not hand the answer to this key."
        withheld: Boolean!
      }
      extend type Query {
        automatioTask(id: String!): AutomatioTask!
      }
      extend type Mutation {
        "Starts a task. The same idempotencyKey returns the same task."
        startAutomatioTask(goal: String!, idempotencyKey: String!): AutomatioTask!
      }
    `,
    resolvers: [AutomatioResolver],
  },
  configuration: (config: RuntimeVendureConfig) => {
    config.authOptions.customPermissions.push(useAutomatio)
    return config
  },
  dashboard: "./dashboard/index.tsx",
})
export class AutomatioPlugin {
  /** @internal */
  static options: AutomatioPluginOptions | undefined

  /**
   * Sets the API key.
   *
   * @example
   * ```ts
   * AutomatioPlugin.init({ apiKey: process.env.AUTOMATIO_API_KEY! })
   * ```
   */
  static init(options: AutomatioPluginOptions): Type<AutomatioPlugin> {
    AutomatioPlugin.options = options
    return AutomatioPlugin
  }
}
