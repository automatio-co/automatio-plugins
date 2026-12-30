# Automatio for Sanity Studio

A panel above the form of a document: say what should be found out or written, an [Automatio](https://automatio.ai) agent looks it up on the web, and you put the answer into one of the document's text fields. It can also run one web search or read one page.

Sanity Studio v7.

## Install

```bash
npm install sanity-plugin-automatio
```

Add it in `sanity.config.ts`:

```ts
import { automatio } from "sanity-plugin-automatio"
import { defineConfig } from "sanity"

export default defineConfig({
  // ...
  plugins: [automatio()],
})
```

To show the panel for some document types only, name them: `automatio({ types: ["post"] })`.

## The API key

Each editor enters their own key in the panel. Create an [API key](https://automatio.ai/integrations?tab=api-keys) with "Agent runs" ticked for tasks, and the web tools for search and pages. An account starts with 1,000 free credits, no card.

The key is kept in the editor's browser. It is not written into your dataset or into the Studio's code, and it is sent to automatio.ai only. Other plugins in the same Studio run in the same page and could read it, so give the key a credit limit.

## Good to know

- It writes into `string` and `text` fields at the top level of a document. Portable Text, fields with a fixed list of values and read-only fields are left out.
- As with everything you type in the Studio, the text is saved to the draft at once. Nothing is published.
- A task takes from ten seconds to many minutes. "Stop waiting" does not stop the task; do that in Automatio.
- The instruction, and the text of the fields you tick, is sent to Automatio. See the [privacy policy](https://automatio.ai/privacy).
- Answers are written by an AI model. Check the facts before you publish.

Guide with a first task: https://automatio.ai/docs/integrations/sanity

Questions: support@automatio.ai. MIT licence.
