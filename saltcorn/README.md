# Automatio for Saltcorn

An action for triggers and workflows in [Saltcorn](https://saltcorn.com): an [Automatio](https://automatio.ai) agent does a task on the web and writes the answer into a field of the row. Plus functions for JavaScript code: search the web, read a page, take a screenshot, start a task and get a task.

## Install

In Settings, Modules, press "Add another module", choose the source `npm` and enter `saltcorn-automatio`. Or on the server:

```bash
saltcorn install-plugin -p saltcorn-automatio
```

Then open the settings of the module and enter an [API key](https://automatio.ai/integrations?tab=api-keys). Tick "Agent runs" for tasks and the web tools for the other functions. An account starts with 1,000 free credits, no card. Give the key a credit limit: each run of the action spends credits.

## The action `automatio_task`

Create a trigger, for example on Insert in the table `products`, and choose the action `automatio_task`.

| Setting | Example |
|---|---|
| What the agent should do | `Look up {{ name }} on the web and describe it in 60 words.` |
| Answer field | `description` |
| Wait at most (minutes) | `15` |

Saving the row does not wait. The answer is written into the field when the task ends, and this starts no other trigger, so a trigger on Update does not start itself again. If the task gives no answer, the reason is in Settings, Crash log. If Saltcorn restarts while a task runs, the answer is not written; it is still in Automatio.

In a workflow the step waits for the answer and puts it into a variable.

## Functions for code

```js
const found = await automatio_search("standing desks", "de") // [{ title, url, description }]
const page = await automatio_read_page(found[0].url)         // { url, title, content }
const shot = await automatio_screenshot(found[0].url, true)  // { screenshotUrl, expiresAt }
const task = await automatio_start_task("Compare these desks", "order-" + row.id) // { id, status, ... }
const now = await automatio_get_task(task.id)                // { status, result, creditsSpent, ... }
```

The second value of `automatio_start_task` is a key of your own: the same key never starts a second task.

## Good to know

- The key stays on the Saltcorn server. The text of the task is sent to Automatio, see the [privacy policy](https://automatio.ai/privacy).
- A task takes from ten seconds to many minutes. Answers are written by an AI model: check the facts.

Questions: support@automatio.ai. MIT licence.
