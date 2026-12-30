# Automatio for Medusa

An [Automatio](https://automatio.ai) agent looks up a product on the web and drafts its description, on the product page of the Medusa admin. You read it, change it and save it. The same agent is available to your own workflows as a module.

Medusa 2.17.2 or newer.

## Install

```bash
npm install @automatio-ai/medusa-plugin-automatio
```

Create an [API key](https://automatio.ai/integrations?tab=api-keys) with "Agent runs" ticked (an account starts with 1,000 free credits, no card), put it in `.env` as `AUTOMATIO_API_KEY`, and register the plugin in `medusa-config.ts`:

```ts
module.exports = defineConfig({
  // ...
  plugins: [
    {
      resolve: "@automatio-ai/medusa-plugin-automatio",
      options: { apiKey: process.env.AUTOMATIO_API_KEY },
    },
  ],
})
```

There is nothing to migrate. The key stays on your server; the browser never gets it.

## In the admin

Open a product. The section **Research with Automatio** is at the end of the page. Write what the agent should find out, press **Start**, and wait for the answer: from ten seconds to many minutes. **Save as description** replaces the product's description with the text in the box. Nothing is saved before that.

Every admin user of your shop can start tasks, and they use credits of the account the key belongs to. Set a credit limit on the key.

## In your own code

```ts
import { createStep, StepResponse } from "@medusajs/framework/workflows-sdk"

const searchStep = createStep("search-the-web", async (query: string, { container }) => {
  const automatio = container.resolve("automatio")
  return new StepResponse(await automatio.search(query))
})
```

| Method | What it does |
|---|---|
| `startTask(goal, idempotencyKey)` | Starts an agent and returns `{ id, status, result, creditsSpent, withheld }` at once. The same `idempotencyKey` returns the same task. |
| `getTask(id)` | Looks at a task. `status` is `running`, `awaiting_input`, `completed`, `failed` or `cancelled`. |
| `search(query, country?)` | One web search. |
| `readPage(url)` | The main text of one page as Markdown. |
| `screenshot(url, fullPage?)` | A link to a picture of the page. The link expires. |

`search`, `readPage` and `screenshot` need the matching web tools ticked on the key.

## What is sent

The instruction and the product's title, subtitle, description, collection, material and codes. See the [privacy policy](https://automatio.ai/privacy). Answers are written by an AI model: check the facts before you publish them.

Guide with a first task: https://automatio.ai/docs/integrations/medusa

Questions: support@automatio.ai. MIT licence.
