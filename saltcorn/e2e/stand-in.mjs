// Loaded into Saltcorn with NODE_OPTIONS: no key belongs in CI, so Automatio's answers are made here.
const real = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input)
  if (!url.startsWith("https://automatio.ai/")) return real(input, init)
  const json = (status, body) => new Response(JSON.stringify(body), { status })
  if (init.headers.authorization !== "Bearer made-up-key") return json(401, { error: "Invalid API key" })
  const body = init.body && JSON.parse(init.body)
  if (url.endsWith("/tools/web_search")) {
    return json(200, { success: true, data: { results: [{ title: `About ${body.query}`, url: "https://example.com/", description: "D" }] } })
  }
  if (init.method === "POST") {
    if (!body.goal.startsWith("Describe the product Tom & Co mug\n\n")) return json(400, { error: `Unexpected goal: ${body.goal}` })
    return json(202, { jobId: "job-1", status: "running", creditsSpent: 0 })
  }
  return json(200, { jobId: "job-1", status: "completed", result: "I have the facts. Here is the text:\n\n=== TEXT ===\n\nA mug for tests.", creditsSpent: 7 })
}
