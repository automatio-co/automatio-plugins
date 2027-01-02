// Loaded into the Payload server with NODE_OPTIONS: no key belongs in CI, so Automatio's answers are made here.
const real = globalThis.fetch
let looks = 0
globalThis.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input)
  if (!url.startsWith("https://automatio.ai/")) return real(input, init)
  const json = (status, body) => new Response(JSON.stringify(body), { status })
  if (new Headers(init?.headers).get("authorization") !== "Bearer made-up-key") return json(401, { error: "Invalid API key" })
  if (init.method === "POST") {
    const { goal } = JSON.parse(init.body)
    if (!goal.includes("Title:\nTest post")) return json(400, { error: "The goal does not hold the ticked field" })
    return json(202, { jobId: "job-1", status: "running", creditsSpent: 0 })
  }
  looks += 1
  return json(200, looks < 2
    ? { jobId: "job-1", status: "running", creditsSpent: 3 }
    : { jobId: "job-1", status: "completed", result: "I have the facts. Here is the text:\n\n=== TEXT ===\n\nA summary for tests.", creditsSpent: 7 })
}
