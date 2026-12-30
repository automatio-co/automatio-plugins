# Automatio for Directus

A Flow operation that gives a web task to an [Automatio](https://automatio.ai) agent and hands the result to the next step of the Flow.

| Action | What it does | What it returns |
|---|---|---|
| Run a task | An agent works on a goal you write in plain words. It opens pages in a real browser, reads them and answers. | `taskId`, `status`, `result`, `creditsSpent` |
| Get a task | Looks at a task that was still running. | the same |
| Search the web | One web search, for a country if you name one. | `results`: `title`, `url`, `description`, `date` |
| Read a page | The main text of one page as Markdown. | `url`, `title`, `content` |
| Take a screenshot | A picture of one page. | `screenshotUrl`, `title`, `expiresAt` |

## Install

In Directus open **Settings > Marketplace**, search for **Automatio** and install it. The extension runs in the Directus sandbox: it may send requests to `https://automatio.ai/api/v1/` and nowhere else.

For a manual install put this package in the `extensions` folder: `npm install @automatio-ai/directus-extension-automatio`.

## Set up

1. Create an account at [automatio.ai](https://automatio.ai). It starts with 1,000 free credits, no card.
2. Create an [API key](https://automatio.ai/integrations?tab=api-keys). Tick "Agent runs" for tasks, and the web tools for search, pages and screenshots. You can set a credit limit on the key.
3. Add the **Automatio** operation to a Flow and enter the key. To keep the key out of the Flow, set the environment variable `AUTOMATIO_API_KEY`, add its name to `FLOWS_ENV_ALLOW_LIST`, and enter `{{$env.AUTOMATIO_API_KEY}}`. Everyone who may edit Flows can read a key that is typed into one.

## Example: complete a new company record

1. Trigger: **Event Hook**, action, `items.create`, collection `companies`.
2. **Automatio**, key `research`, action **Run a task**, goal:
   `Open {{$trigger.payload.website}} and answer with two sentences: what the company sells and to whom.`
3. **Update Data**, collection `companies`, IDs `{{$trigger.key}}`, payload `{ "summary": "{{research.result}}" }`.

## Good to know

- A task takes from ten seconds to many minutes. "Wait for the result" sets how long the Flow waits (0 to 1800 seconds). After that the step returns `status: "running"` and the task goes on; use **Get a task** in a later Flow with the saved `taskId`.
- `status: "awaiting_input"` means that the agent has a question. Answer it in Automatio.
- A failed task and a refused call take the Flow's reject path, with the reason.
- Every call uses credits of your Automatio account. See [pricing](https://automatio.ai/pricing).
- The goal, query or address you enter is sent to Automatio. See the [privacy policy](https://automatio.ai/privacy).

Guide with a first task: https://automatio.ai/docs/integrations/directus

Questions: support@automatio.ai. MIT licence.
