# Automatio for DatoCMS

A panel in the record sidebar: give a web task to an [Automatio](https://automatio.ai) agent, search the web or read a page, and write the answer into a text or Markdown field. You check it and save the record yourself.

> Early version 0.1.0. It is built and its own tests pass, but it has not run inside a DatoCMS project yet, so it is not in the DatoCMS plugin directory. Do not use it in a project that matters.

## Set up

The plugin asks for an Automatio [API key](https://automatio.ai/integrations?tab=api-keys) on its settings screen. Everyone who can edit records in the project uses that key and can read it with the tools of their browser, so make a key for this project only and give it a credit limit.

## What it writes

Only plain text and Markdown fields are offered, in the language that is open. HTML and structured text fields are left out. A one-line field gets one line. The answer is written into the form and not saved: check it, then save the record.

A task takes from ten seconds to many minutes. You can close the panel and come back in the same browser tab.

## Costs and data

Tasks, searches and pages use credits of the Automatio account the key belongs to ([pricing](https://automatio.ai/pricing)). What an editor types, and the field text they tick, is sent to Automatio. See the [privacy policy](https://automatio.ai/privacy).

Questions: support@automatio.ai. MIT licence.
