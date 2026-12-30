import { defineOperationApp } from "@directus/extensions-sdk";

const ACTIONS = [
  { text: "Run a task", value: "task" },
  { text: "Get a task", value: "get_task" },
  { text: "Search the web", value: "search" },
  { text: "Read a page", value: "read_page" },
  { text: "Take a screenshot", value: "screenshot" },
];

/** Shows a field only for the actions that use it. */
const onlyFor = (...actions: string[]) => ({
  hidden: true,
  conditions: [{ rule: { action: { _in: actions } }, hidden: false }],
});

export default defineOperationApp({
  id: "automatio",
  name: "Automatio",
  icon: "travel_explore",
  description: "Give a web task to an agent, search, read a page, take a screenshot",
  overview: ({ action, goal, query, url, taskId }) => [
    { label: "Action", text: ACTIONS.find((a) => a.value === (action ?? "task"))?.text ?? action },
    ...[["Goal", goal], ["Query", query], ["Page", url], ["Task", taskId]]
      .filter(([, value]) => value)
      .slice(0, 1)
      .map(([label, value]) => ({ label, text: value })),
  ],
  options: [
    {
      field: "action",
      name: "Action",
      type: "string",
      schema: { default_value: "task" },
      meta: { width: "half", interface: "select-dropdown", required: true, options: { choices: ACTIONS } },
    },
    {
      field: "apiKey",
      name: "API key",
      type: "string",
      meta: {
        width: "half",
        interface: "input",
        required: true,
        note: "Create it at automatio.ai/integrations?tab=api-keys, or use {{$env.AUTOMATIO_API_KEY}}",
        options: { placeholder: "aut_...", masked: true },
      },
    },
    {
      field: "goal",
      name: "Goal",
      type: "text",
      meta: {
        width: "full",
        interface: "input-multiline",
        note: "What the agent should do, in plain words. It sees only this text.",
        options: { placeholder: "Find the opening hours of {{$trigger.payload.name}} and answer with one line." },
        hidden: false,
        conditions: [{ rule: { action: { _in: ["get_task", "search", "read_page", "screenshot"] } }, hidden: true }],
      },
    },
    {
      field: "waitSeconds",
      name: "Wait for the result, in seconds",
      type: "integer",
      schema: { default_value: 300 },
      meta: {
        width: "half",
        interface: "input",
        note: "0 to 1800. A task that takes longer goes on running: the step returns its ID with the status running.",
        options: { min: 0, max: 1800 },
        hidden: false,
        conditions: [{ rule: { action: { _in: ["get_task", "search", "read_page", "screenshot"] } }, hidden: true }],
      },
    },
    {
      field: "taskId",
      name: "Task ID",
      type: "string",
      meta: { width: "full", interface: "input", options: { placeholder: "{{$last.taskId}}" }, ...onlyFor("get_task") },
    },
    {
      field: "query",
      name: "Query",
      type: "string",
      meta: { width: "full", interface: "input", ...onlyFor("search") },
    },
    {
      field: "country",
      name: "Country",
      type: "string",
      meta: {
        width: "half",
        interface: "input",
        note: "Two letters, for local results",
        options: { placeholder: "de" },
        ...onlyFor("search"),
      },
    },
    {
      field: "url",
      name: "Page address",
      type: "string",
      meta: {
        width: "full",
        interface: "input",
        options: { placeholder: "https://example.com" },
        ...onlyFor("read_page", "screenshot"),
      },
    },
    {
      field: "fullPage",
      name: "Whole page",
      type: "boolean",
      schema: { default_value: false },
      meta: { width: "half", interface: "boolean", ...onlyFor("screenshot") },
    },
  ],
});
