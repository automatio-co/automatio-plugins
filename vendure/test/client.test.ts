import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"

test("the client is the one the other plugins use", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")
  assert.equal(read("../src/client.ts"), read("../../payload/src/automatio.ts"))
})
