/* eslint-disable */
/**
 * Generated `ComponentApi` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type { FunctionReference } from "convex/server";

/**
 * A utility for referencing a Convex component's exposed API.
 *
 * Useful when expecting a parameter like `components.myComponent`.
 * Usage:
 * ```ts
 * async function myFunction(ctx: QueryCtx, component: ComponentApi) {
 *   return ctx.runQuery(component.someFile.someQuery, { ...args });
 * }
 * ```
 */
export type ComponentApi<Name extends string | undefined = string | undefined> =
  {
    tasks: {
      get: FunctionReference<
        "query",
        "internal",
        { id: string },
        {
          createdAt: number;
          creditsSpent: number;
          error?: string;
          goal: string;
          id: string;
          owner?: string;
          result?: string;
          status:
            | "queued"
            | "running"
            | "awaiting_input"
            | "completed"
            | "failed"
            | "cancelled";
          url?: string;
        } | null,
        Name
      >;
      list: FunctionReference<
        "query",
        "internal",
        { limit?: number; owner: string },
        Array<{
          createdAt: number;
          creditsSpent: number;
          error?: string;
          goal: string;
          id: string;
          owner?: string;
          result?: string;
          status:
            | "queued"
            | "running"
            | "awaiting_input"
            | "completed"
            | "failed"
            | "cancelled";
          url?: string;
        }>,
        Name
      >;
      remove: FunctionReference<
        "mutation",
        "internal",
        { id: string },
        null,
        Name
      >;
      start: FunctionReference<
        "mutation",
        "internal",
        { goal: string; onEnd?: string; owner?: string },
        string,
        Name
      >;
    };
  };
