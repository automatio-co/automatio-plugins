// The few parts of Saltcorn this plugin uses. Saltcorn itself provides these modules.
declare module "@saltcorn/data/models/workflow" {
  const Workflow: new (options: { steps: { name: string; form: () => unknown }[] }) => unknown
  export default Workflow
}
declare module "@saltcorn/data/models/form" {
  const Form: new (options: { blurb?: string; fields: Record<string, unknown>[] }) => unknown
  export default Form
}
declare module "@saltcorn/data/models/crash" {
  const Crash: { create(error: Error, request: { url: string; headers: Record<string, unknown> }): Promise<unknown> }
  export default Crash
}
declare module "@saltcorn/data/utils" {
  export function interpolate(template: string, row: Record<string, unknown>, user?: unknown): string
}
declare module "@saltcorn/data/db" {
  const db: { getTenantSchema(): string; runWithTenant<T>(tenant: string, run: () => Promise<T>): Promise<T> }
  export default db
}
