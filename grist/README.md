# Automatio for Grist

A custom widget for [Grist](https://www.getgrist.com). Select a row, press a button, and an [Automatio](https://automatio.ai) agent looks up the answer on the web and writes it into a column.

## Use it

1. Add a widget to a page: **Add new > Add widget to page > Custom**, choose your table, and link it to the table's own view with **Select by**.
2. Choose **Custom URL** and enter `https://automatio-co.github.io/automatio-plugins/grist/`
3. Give it **Full document access**. It needs that to write the answer; it changes nothing but the Answer column of the row you run.
4. In the panel on the right choose the columns: **Input** (what the row is about, for example a company name) and **Answer** (a text column).
5. Enter an Automatio [API key](https://automatio.ai/integrations?tab=api-keys) with "Agent runs" ticked. An account is free to start, with 1,000 credits and no card.
6. Write what should be found out, for example "Open the company's website and say in one sentence what it sells.", select a row and press **Run for this row**.

## Good to know

- One row at a time. A task takes from ten seconds to many minutes, and the page has to stay open until it ends.
- The key stays in your browser and is not saved in the document. The instruction is saved in the document.
- The instruction and the row's input are sent to Automatio. See the [privacy policy](https://automatio.ai/privacy).
- Answers are written by an AI model. Check the facts.

Questions: support@automatio.ai. MIT licence.
