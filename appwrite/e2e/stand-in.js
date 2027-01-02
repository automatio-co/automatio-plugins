// The function with made-up answers from Automatio; every other address is the real one.
import main from "../src/main.js"

const real = globalThis.fetch
globalThis.fetch = async (url, options) => {
  if (!String(url).startsWith("https://automatio.ai/")) return real(url, options)
  const goal = options.body && JSON.parse(options.body).goal
  return Response.json(goal ? { jobId: "job-1", status: "running" } : { jobId: "job-1", status: "completed", result: "I have the facts. Here is the text:\n\n=== TEXT ===\n\nA mug for tests.", creditsSpent: 1 })
}
export default main
