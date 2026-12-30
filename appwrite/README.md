# Automatio for Appwrite

An [Appwrite](https://appwrite.io) function that gives every new row an answer from an [Automatio](https://automatio.ai) agent. Example: someone adds a product with a name, the agent looks it up on the web, and a minute later the column `description` is filled.

It has no dependencies and works on Appwrite Cloud and on a self-hosted Appwrite.

## Set it up

1. Create an [API key](https://automatio.ai/integrations?tab=api-keys) and tick "Agent runs". An account starts with 1,000 free credits, no card. Give the key a credit limit: every new row spends credits.
2. In the Appwrite Console open Functions, Create function, Manual, and upload [`appwrite-automatio.tar.gz`](https://github.com/automatio-co/automatio-plugins/releases/download/appwrite-1.0.0/appwrite-automatio.tar.gz). Choose the runtime Node.js 22 and the entrypoint `src/main.js`. To deploy from Git instead, copy this folder into your repository.
3. In the settings of the function:

| Setting | Value |
|---|---|
| Events | `tablesdb.<your database>.tables.<your table>.rows.*.create` |
| Scopes | `rows.write` |
| Timeout | 900 seconds |
| Logging | On. It is off for a new function, and then you do not see why a run failed. |
| Execute access | Nobody. The event starts it. |

4. Add three variables:

| Variable | Example |
|---|---|
| `AUTOMATIO_API_KEY` | Your key. Mark it as secret. |
| `AUTOMATIO_GOAL` | `Look up {name} on the web and describe it in 60 words. Answer with the description only.` |
| `AUTOMATIO_COLUMN` | `description` |

`{name}` stands for the value of the column `name`. Every column of the row can be used this way.

## Good to know

- A task takes from ten seconds to many minutes. The function waits up to 14 minutes, because Appwrite stops it after 15. A task that takes longer goes on, and its answer is in Automatio.
- A row whose column is filled already is left alone.
- Appwrite may send the same event twice. The same row never starts a second task.
- Saving the answer updates the row. Do not add the event `rows.*.update` to this function, or it runs again for every change.
- What goes wrong is written in the function's executions, for example a wrong key or missing credits.
- The answer is text from the web, written by an AI agent. Check it before you publish it.

## Development

`npm test` runs the tests. The workflow [Appwrite, for real](../.github/workflows/appwrite.yml) puts the function into a new Appwrite, adds a row and waits for its description.

Guide with a first task: https://automatio.ai/docs/integrations/appwrite

Questions: support@automatio.ai. MIT licence. The text of the goal is sent to Automatio, see the [privacy policy](https://automatio.ai/privacy).
