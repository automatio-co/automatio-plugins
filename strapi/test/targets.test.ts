import assert from "node:assert/strict"
import { test } from "node:test"
import { textTargets } from "../admin/src/targets.ts"

test("only text fields a person can write are offered", () => {
  const got = textTargets({
    title: { type: "string" },
    summary: { type: "text" },
    body: { type: "richtext" },
    blocks: { type: "blocks" },
    slug: { type: "uid" },
    secret: { type: "string", visible: false },
    fixed: { type: "string", writable: false },
    documentId: { type: "string" },
    locale: { type: "string" },
    price: { type: "decimal" },
  })
  assert.deepEqual(got.map(t => t.path), ["title", "summary", "body"])
})
