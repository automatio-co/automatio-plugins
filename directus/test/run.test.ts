import assert from "node:assert/strict";
import { test } from "node:test";
import { fromError, type Reply, run, type Send } from "../src/run.ts";

const sleep = async () => {};
function fake(...replies: (Reply | Error)[]) {
  const calls: { url: string; init: Parameters<Send>[1] }[] = [];
  const send: Send = async (url, init) => {
    calls.push({ url, init });
    const next = replies.shift();
    if (!next) throw new Error("no more replies");
    if (next instanceof Error) throw next;
    return next;
  };
  return { send, calls };
}
const ok = (data: unknown): Reply => ({ status: 200, data });

test("a task is started once, watched and returned", async () => {
  const { send, calls } = fake(
    { status: 202, data: { jobId: "j1" } },
    ok({ status: "running" }),
    ok({ status: "completed", result: "Paris", creditsSpent: 4 })
  );
  const out = await run({ action: "task", apiKey: "k", goal: "capital of France" }, send, sleep);
  assert.deepEqual(out, { taskId: "j1", status: "completed", result: "Paris", creditsSpent: 4 });
  assert.equal(calls.length, 3);
  assert.equal(calls[0]?.init.headers.Authorization, "Bearer k");
});

test("a repeated start keeps its key, so it starts one task", async () => {
  const { send, calls } = fake(new Error("reset"), { status: 202, data: { jobId: "j1" } }, ok({ status: "completed" }));
  await run({ apiKey: "k", goal: "g" }, send, sleep);
  assert.equal(calls[0]?.init.body?.idempotencyKey, calls[1]?.init.body?.idempotencyKey);
});

test("a task that outlasts the wait returns its ID", async () => {
  const { send } = fake({ status: 202, data: { jobId: "j1" } }, ok({ status: "running" }));
  const out = (await run({ apiKey: "k", goal: "g", waitSeconds: 0 }, send, sleep)) as { status: string };
  assert.equal(out.status, "running");
});

test("a failed task takes the reject path", async () => {
  const { send } = fake({ status: 202, data: { jobId: "j1" } }, ok({ status: "failed", result: "no page" }));
  await assert.rejects(run({ apiKey: "k", goal: "g" }, send, sleep), /j1 failed. no page/);
});

test("a refusal shows what to do, also when the reply is text", async () => {
  const data = JSON.stringify({ error: "No credits left.", remedy: { action: "Add credits.", url: "https://automatio.ai/pricing" } });
  const { send } = fake({ status: 402, data });
  await assert.rejects(
    run({ action: "search", apiKey: "k", query: "x" }, send, sleep),
    /Automatio \(402\): No credits left. Add credits. https:\/\/automatio.ai\/pricing/
  );
});

test("a paid call is not repeated after a server error", async () => {
  const { send, calls } = fake({ status: 500, data: {} });
  await assert.rejects(run({ action: "read_page", apiKey: "k", url: "https://a.b" }, send, sleep));
  assert.equal(calls.length, 1);
});

test("empty fields are named before anything is sent", async () => {
  const { send, calls } = fake();
  await assert.rejects(run({ action: "search", apiKey: "k" }, send, sleep), /"Query" is empty/);
  await assert.rejects(run({ action: "search", query: "x" }, send, sleep), /enter an API key/);
  assert.equal(calls.length, 0);
});

test("a status that arrives only as an error text is explained", async () => {
  const reply = fromError(new Error("Request failed with status code 401"));
  assert.deepEqual(reply, { status: 401, data: {} });
  assert.equal(fromError(new Error("socket hang up")), undefined);
  const { send } = fake(reply as Reply);
  await assert.rejects(run({ action: "search", apiKey: "k", query: "x" }, send, sleep), /\(401\): the API key is wrong/);
});
