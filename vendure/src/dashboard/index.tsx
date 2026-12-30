import { defineDashboardExtension } from "@vendure/dashboard"
import { ProductResearch } from "./product-research"

defineDashboardExtension({
  pageBlocks: [
    {
      id: "automatio-product-research",
      title: "Research with Automatio",
      location: { pageId: "product-detail", column: "main", position: { blockId: "main-form", order: "after" } },
      requiresPermission: "UseAutomatio",
      // A new product has no name to look up yet.
      shouldRender: context => Boolean(context.entity?.id),
      component: ProductResearch,
    },
  ],
})
