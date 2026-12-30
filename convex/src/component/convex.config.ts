import { defineComponent } from "convex/server"
import { v } from "convex/values"

export default defineComponent("automatio", { env: { AUTOMATIO_API_KEY: v.string() } })
