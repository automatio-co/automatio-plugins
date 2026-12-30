import { defineMiddlewares, validateAndTransformBody } from "@medusajs/framework/http"
import { StartTask } from "./admin/automatio/tasks/schema"

export default defineMiddlewares({
  routes: [
    { matcher: "/admin/automatio/tasks", method: "POST", middlewares: [validateAndTransformBody(StartTask)] },
  ],
})
