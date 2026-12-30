# Automatio for Vendure

A block on the product page of the Vendure Dashboard: an [Automatio](https://automatio.ai) agent looks the product up on the web and drafts its description. You check the text, change it, and put it into the description field with one click. Nothing is saved until you press Update.

Vendure 3 with the React Dashboard (`@vendure/dashboard`).

## Installation

```bash
npm install @automatio-ai/vendure-plugin-automatio
```

Create an [API key](https://automatio.ai/integrations?tab=api-keys) with "Agent runs" ticked (an account starts with 1,000 free credits, no card) and put it in `.env` as `AUTOMATIO_API_KEY`. Then add the plugin to your Vendure config:

```ts
// vendure-config.ts
import { AutomatioPlugin } from "@automatio-ai/vendure-plugin-automatio"

export const config = {
  // ...
  plugins: [AutomatioPlugin.init({ apiKey: process.env.AUTOMATIO_API_KEY! })],
}
```

There is no database migration. If you deploy a built Dashboard, build it again.

## Usage

Open a product. Under its name and description is the block "Research with Automatio". Say what should be found out or written, or keep the text that is there, and press Start. The answer goes into the description of the language you are editing.

The block is shown to administrators with the permission `UseAutomatio`. A super admin has it; give it to other roles under Settings, Roles. Everyone with this permission spends credits of the account the key belongs to, so set a credit limit on the key.

The plugin adds two operations to the Admin API, both behind this permission. The Shop API is not changed.

| Operation | What it does |
|---|---|
| `startAutomatioTask(goal, idempotencyKey)` | Starts a task and returns it. The same key returns the same task. |
| `automatioTask(id)` | The task's status, result and credits spent. |

## Good to know

- The key stays on the server.
- A task takes from ten seconds to many minutes. Keep the page open until it ends. "Stop waiting" does not stop the task; do that in Automatio.
- The instruction and the product's name and description are sent to Automatio. See the [privacy policy](https://automatio.ai/privacy).

Questions: support@automatio.ai. MIT licence.
