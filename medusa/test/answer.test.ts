import assert from "node:assert/strict"
import { test } from "node:test"
import { askForText, textOnly } from "../src/admin/lib/answer.ts"

test("a remark before the text is left out", () => {
  assert.match(askForText("Describe it."), /^Describe it\.\n\n.*=== TEXT ===/)
  assert.equal(textOnly("I have the facts. Here is the text:\n\n=== TEXT ===\n\nA heat pump moves heat.\n"), "A heat pump moves heat.")
  assert.equal(textOnly("**=== TEXT ===**\r\nA\n\nB"), "A\n\nB")
  assert.equal(textOnly("Title\n===\n\nA text without the line"), "Title\n===\n\nA text without the line")
  assert.equal(textOnly("All of it\n\n=== TEXT ==="), "All of it")
})
