# Automatio for Strapi

A panel in the edit view of an entry: say what should be found out or written, an [Automatio](https://automatio.ai) agent looks it up on the web, and you put the answer into one of the entry's text fields. Nothing is saved until you save the entry.

Strapi 5.

## Install

```bash
npm install strapi-plugin-automatio
```

Create an [API key](https://automatio.ai/integrations?tab=api-keys) with "Agent runs" ticked (an account starts with 1,000 free credits, no card) and put it in `.env` as `AUTOMATIO_API_KEY`. Then, in `config/plugins.ts`:

```ts
import type { Core } from "@strapi/strapi"

export default ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Plugin => ({
  automatio: {
    enabled: true,
    config: { apiKey: env("AUTOMATIO_API_KEY") },
  },
})
```

Run `npm run build` and restart Strapi. The key stays on the server.

## Who may use it

Super admins see the panel. For other roles tick "Start Automatio tasks (uses credits)" under Settings, Roles, Plugins. Everyone with this permission spends credits of the account the key belongs to, so set a credit limit on the key.

## Good to know

- It writes into short text, long text and rich text (Markdown) fields at the top level of an entry. Rich text (Blocks) fields and fields inside components are left out.
- A task takes from ten seconds to many minutes. Keep the page open until it ends. "Stop waiting" does not stop the task; do that in Automatio.
- The instruction, and the text of the fields you tick, is sent to Automatio. See the [privacy policy](https://automatio.ai/privacy).
- Answers are written by an AI model. Check the facts before you publish.

Guide with a first task: https://automatio.ai/docs/integrations/strapi

Questions: support@automatio.ai. MIT licence.
