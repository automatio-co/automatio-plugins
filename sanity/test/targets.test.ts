import assert from "node:assert/strict"
import { test } from "node:test"
import { textTargets, toOneLine } from "../src/targets.ts"

const string = { name: "string" }
const text = { name: "text" }

test("string and text fields are found, also behind types of the project's own", () => {
  const got = textTargets([
    { name: "title", type: { name: "string", title: "Title", type: string } },
    { name: "summary", type: { name: "text", type: text } },
    { name: "tagline", type: { name: "shortLine", type: { name: "string", type: string } } },
    { name: "body", type: { name: "array" } },
    { name: "link", type: { name: "url", type: string } },
    { name: "kind", type: { name: "string", type: string, options: { list: ["a"] } } },
    { name: "fixed", type: { name: "string", type: string, readOnly: true } },
    { name: "ruled", type: { name: "string", type: string, readOnly: () => false } },
  ])
  assert.deepEqual(got, [
    { id: "title", label: "Title", oneLine: true },
    { id: "summary", label: "summary", oneLine: false },
    { id: "tagline", label: "tagline", oneLine: true },
  ])
})

test("a one-line field gets one line", () => {
  assert.equal(toOneLine("One\n\n  two \n"), "One two")
})
