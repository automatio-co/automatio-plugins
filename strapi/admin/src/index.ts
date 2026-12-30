import type { ContentManagerPlugin } from "@strapi/content-manager/strapi-admin"
import type { StrapiApp } from "@strapi/strapi/admin"
import { AutomatioPanel } from "./panel"

export default {
  register(app: StrapiApp) {
    app.registerPlugin({ id: "automatio", name: "Automatio" })
  },
  bootstrap(app: StrapiApp) {
    const { addEditViewSidePanel } = app.getPlugin("content-manager").apis as ContentManagerPlugin["config"]["apis"]
    addEditViewSidePanel([AutomatioPanel])
  },
}
