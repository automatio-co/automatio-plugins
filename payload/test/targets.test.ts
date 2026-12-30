import assert from "node:assert/strict"
import { test } from "node:test"
import { textTargets } from "../src/targets.ts"

test("plain text fields are found, also inside rows and tabs without a name", () => {
  const got = textTargets([
    { name: "title", type: "text", label: "Title" },
    { name: "tags", type: "text", hasMany: true },
    { name: "locked", type: "text", admin: { readOnly: true } },
    { name: "body", type: "richText" },
    { type: "row", fields: [{ name: "summary", type: "textarea" }] },
    { type: "tabs", tabs: [
      { label: "SEO", fields: [{ name: "seo", type: "text" }] },
      { name: "deep", fields: [{ name: "inside", type: "text" }] },
    ] },
  ])
  assert.deepEqual(got, [
    { path: "title", label: "Title" },
    { path: "summary", label: "summary" },
    { path: "seo", label: "seo" },
  ])
})
