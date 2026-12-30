# Automatio plugins

Plugins that bring [Automatio](https://automatio.ai) into content systems, shop software and databases. Automatio is an AI agent: you describe a job in plain words, and it opens a real browser, does the research and brings back the result.

| Plugin | Where | What it does |
|---|---|---|
| [Directus](directus) | `@automatio-ai/directus-extension-automatio` | A Flow operation: run a task, search the web, read a page, take a screenshot |
| [Grist](grist) | https://automatio-co.github.io/automatio-plugins/grist/ | A custom widget: an agent answers a question about the selected row |
| [Medusa](medusa) | `@automatio-ai/medusa-plugin-automatio` | A widget on the product page: an agent looks a product up and drafts its description |
| [Strapi](strapi) | `strapi-plugin-automatio` | A panel in the edit view: an agent drafts text for an entry's fields |
| [Vendure](vendure) | `@automatio-ai/vendure-plugin-automatio` | A block on the product page: an agent looks a product up and drafts its description |
| [Payload](payload) | `@automatio-ai/payload-plugin-automatio` | A panel in a document's sidebar: an agent drafts text for its fields |
| [Sanity](sanity) | `sanity-plugin-automatio` | A panel above a document's form: an agent drafts text for its fields |
| [Convex](convex) | `@automatio-ai/convex` | A component: start tasks from a mutation, read progress and result as a live query |
| [Appwrite](appwrite) | a function to upload | Every new row gets an answer from an agent in one of its columns |
| [Saltcorn](saltcorn) | `saltcorn-automatio` | An action that writes an agent's answer into a row, and functions for search, pages and screenshots |
| [Budibase](https://github.com/automatio-co/budibase-datasource-automatio) | own repository | A datasource: search the web, read a page, take a screenshot, start and read a task |
| [DatoCMS](datocms) | `datocms-plugin-automatio` (early version) | A record sidebar: run a task, search or read a page, and write the answer into a field |

Every plugin needs an Automatio account (free to start, 1,000 credits, no card) and an [API key](https://automatio.ai/integrations?tab=api-keys). Calls use credits of that account.

All plugins and packages: https://automatio.ai/docs/integrations/plugins

Questions: support@automatio.ai. MIT licence.
