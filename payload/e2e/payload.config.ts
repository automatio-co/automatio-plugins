import { automatioPlugin } from "@automatio-ai/payload-plugin-automatio"
import { sqliteAdapter } from "@payloadcms/db-sqlite"
import path from "path"
import { buildConfig } from "payload"
import { fileURLToPath } from "url"

const dirname = path.dirname(fileURLToPath(import.meta.url))

export default buildConfig({
  admin: { user: "users", importMap: { baseDir: path.resolve(dirname) } },
  collections: [
    { slug: "users", auth: true, admin: { useAsTitle: "email" }, fields: [] },
    { slug: "customers", auth: true, fields: [], access: { create: () => true } },
    { slug: "posts", admin: { useAsTitle: "title" }, fields: [
      { name: "title", type: "text", label: "Title" },
      { name: "summary", type: "textarea", label: "Summary" },
    ] },
  ],
  db: sqliteAdapter({ client: { url: "file:./test.db" } }),
  secret: "test-secret",
  typescript: { outputFile: path.resolve(dirname, "payload-types.ts") },
  plugins: [automatioPlugin({ apiKey: process.env.AUTOMATIO_API_KEY, collections: ["posts"] })],
})
