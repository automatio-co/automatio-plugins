/// <reference types="vite/client" />
import type { TestConvex } from "convex-test"
import type { GenericSchema, SchemaDefinition } from "convex/server"
import schema from "./component/schema.js"

const modules = import.meta.glob("./component/**/*.ts")

/** Registers the component with `convexTest`, for the tests of your own app. */
export function register(t: TestConvex<SchemaDefinition<GenericSchema, boolean>>, name = "automatio") {
  t.registerComponent(name, schema, modules)
}
export default { register, schema, modules }
