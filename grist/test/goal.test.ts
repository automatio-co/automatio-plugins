import assert from "node:assert/strict"
import { test } from "node:test"
import { asText, goalFor } from "../src/goal.ts"

test("the row's text follows the instruction", () => {
  assert.match(goalFor(" Say what it sells. ", " Acme "), /^Say what it sells\.\n\nThe row this is about:\nAcme\n/)
})
test("only text and numbers count as input", () => {
  assert.equal(asText(12), "12")
  assert.equal(asText(null), "")
  assert.equal(asText(["L", 1]), "")
})
