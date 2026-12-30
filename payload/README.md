# Automatio for Payload

A panel in the sidebar of a document: say what should be found out or written, an [Automatio](https://automatio.ai) agent looks it up on the web, and you put the answer into one of the document's text fields. Nothing is saved until you save the document.

Payload 3.

## Install

```bash
npm install @automatio-ai/payload-plugin-automatio
```

Create an [API key](https://automatio.ai/integrations?tab=api-keys) with "Agent runs" ticked (an account starts with 1,000 free credits, no card) and put it in `.env` as `AUTOMATIO_API_KEY`. Then add the plugin in `payload.config.ts`:

```ts
import { automatioPlugin } from "@automatio-ai/payload-plugin-automatio"

export default buildConfig({
  // ...
  plugins: [
    automatioPlugin({
      apiKey: process.env.AUTOMATIO_API_KEY,
      collections: ["posts"],
    }),
  ],
})
```

Run `npx payload generate:importmap` once. There is no database migration: the panel stores nothing.

## Options

| Option | What it does |
|---|---|
| `apiKey` | Your Automatio key. It stays on the server. Without it the plugin does nothing. |
| `collections` | The slugs of the collections whose documents get the panel. |
| `access` | `(req) => boolean`: who may start tasks. Default: every signed-in user of the admin panel. |

Everyone who passes `access` spends credits of the account the key belongs to. Set a credit limit on the key.

## Good to know

- It writes into `text` and `textarea` fields at the top level of a document, also inside rows, collapsibles and tabs without a name. Rich text fields are left out.
- A task takes from ten seconds to many minutes. Keep the page open until it ends. "Stop waiting" does not stop the task; do that in Automatio.
- The instruction, and the text of the fields you tick, is sent to Automatio. See the [privacy policy](https://automatio.ai/privacy).
- Answers are written by an AI model. Check the facts before you publish.

Questions: support@automatio.ai. MIT licence.
