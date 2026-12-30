import assert from "node:assert/strict"
import { test } from "node:test"
import { type FieldInfo, readPath, textFields, toOneLine } from "../src/fields.ts"

const field = (over: Partial<FieldInfo>): FieldInfo => ({
  id: "1", label: "Title", apiKey: "title", type: "string", editor: "single_line",
  localized: false, position: 1, isChoice: false, ...over,
})

test("only plain text and Markdown fields are offered, long ones first", () => {
  const got = textFields(
    [
      field({}),
      field({ id: "2", label: "Body", apiKey: "body", type: "text", editor: "markdown", localized: true, position: 2 }),
      field({ id: "3", type: "text", editor: "wysiwyg" }),
      field({ id: "4", isChoice: true }),
      field({ id: "5", type: "integer", editor: "integer" }),
    ],
    "en"
  )
  assert.deepEqual(got.map(f => [f.label, f.path, f.oneLine]), [["Body (en)", "body.en", false], ["Title", "title", true]])
})

test("a value is read by its path, and anything else is empty", () => {
  assert.equal(readPath({ body: { en: "Hi" } }, "body.en"), "Hi")
  assert.equal(readPath({ body: null }, "body.en"), "")
  assert.equal(readPath({ n: 4 }, "n"), "")
})

test("a one-line field gets one line", () => assert.equal(toOneLine("a\n\n b \n"), "a b"))
