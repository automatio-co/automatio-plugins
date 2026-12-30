import automatio from "@automatio-ai/convex/convex.config.js"
import { defineApp } from "convex/server"
import { v } from "convex/values"

const app = defineApp({ env: { AUTOMATIO_API_KEY: v.string() } })
app.use(automatio, { env: { AUTOMATIO_API_KEY: app.env.AUTOMATIO_API_KEY } })

export default app
