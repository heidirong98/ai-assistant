// Build first. Runs in an isolated subprocess with a temporary SQLite file.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const temp = mkdtempSync(join(tmpdir(), "zhixing-test-"));
const key = "local-smoke-only-credential";
const calls = [];
const provider = createServer(async (req, res) => {
  let body = "";
  for await (const part of req) body += part;
  calls.push({ path: req.url, auth: req.headers.authorization, body });
  if (req.headers.authorization === "Bearer rejected-test-key") {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: "rejected-test-key" } }));
    return;
  }
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(
    JSON.stringify({
      choices: [{ message: { role: "assistant", content: "模拟模型回答" } }],
    }),
  );
});
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "0"],
  {
    env: {
      ...process.env,
      ZHIXING_DB: join(temp, "check.db"),
      ZHIXING_MODEL_FILE: join(temp, "model.json"),
      ZHIXING_MODEL_MODE: "",
      AI_MODEL: "",
      AI_KEY: "",
      AI_BASE_URL: "",
    },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
const exit = once(child, "exit");
try {
  const base = await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Error("启动超时")), 12000);
    child.stdout.on("data", (b) => {
      const found = b.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
      if (found) {
        clearTimeout(t);
        resolve(found[0]);
      }
    });
  });
  const url = base + "/api/state";
  let r;
  for (let i = 0; i < 50 && !r; i++) {
    try {
      r = await fetch(url);
    } catch {
      await delay(100);
    }
  }
  assert.equal(r.status, 200);
  const { state, online } = await r.json();
  assert.equal(online, false);
  assert.equal(state.rev, 0);
  const headers = { "Content-Type": "application/json", Origin: base };
  const write = (body, origin = base) =>
    fetch(url, {
      method: "PUT",
      headers: { ...headers, Origin: origin },
      body: JSON.stringify(body),
    });
  const next = {
    ...state,
    stars: ["收藏"],
    done: ["1-1"],
    notes: [
      {
        id: "n1",
        body: "仅存本机的笔记",
        kind: "观点",
        source: "阅读",
        time: Date.now(),
      },
    ],
  };
  assert.equal((await write(next, "https://invalid.example")).status, 403);
  assert.equal((await write({ ...next, pace: 5 })).status, 400);
  assert.equal((await write(next)).status, 204);
  assert.equal((await write(next)).status, 409);
  assert.deepEqual((await (await fetch(url)).json()).state, {
    ...next,
    rev: 1,
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  const config = {
    baseUrl: `http://127.0.0.1:${provider.address().port}/v1`,
    model: "mock-model",
    key,
  };
  const post = (body, requestHeaders = headers) => ({
    method: "POST",
    headers: requestHeaders,
    body: JSON.stringify(body),
  });
  async function request(path, options, status = 200) {
    const result = await fetch(base + "/api/" + path, options);
    const text = await result.text();
    assert.ok(!text.includes(key), `${path} leaked the API key`);
    assert.equal(result.status, status, `${path} returned ${result.status}`);
    return status === 200 ? JSON.parse(text) : null;
  }
  const chat = (modelVersion, status = 200) =>
    request(
      "chat",
      post({
        q: "酒店定价",
        pace: 2,
        topic: "预订案例",
        material: "仅供对话的文章",
        modelVersion,
      }),
      status,
    );
  const initial = await request("model");
  assert.equal(initial.source, "none");
  assert.equal(initial.enabled, false);
  assert.equal(typeof initial.version, "string");
  assert.match((await chat(initial.version)).by, /酒店研究员 · 本地引导/);
  const test = { ...config, action: "test", version: initial.version };
  await request(
    "model",
    post(test, { ...headers, Origin: "https://invalid.example" }),
    403,
  );
  await request(
    "model",
    post(test, { "Content-Type": "application/json" }),
    403,
  );
  assert.equal(calls.length, 0);

  const probe = await request("model", post(test));
  assert.equal(probe.ok, true);
  assert.ok(Number.isFinite(probe.elapsedMs));
  assert.equal(calls.length, 1);
  assert.doesNotMatch(
    calls[0].body,
    /酒店定价|预订案例|仅供对话的文章|仅存本机的笔记/,
  );
  assert.deepEqual(await request("model"), initial);

  const save = { ...test, action: "save" };
  await request("model", post(save), 400);
  assert.equal(typeof probe.verification, "string");
  const verified = { ...save, verification: probe.verification };
  for (const edit of [
    { model: "other-model" },
    { baseUrl: config.baseUrl + "/other" },
    { key: "rejected-test-key" },
  ]) {
    await request("model", post({ ...verified, ...edit }), 400);
  }
  assert.deepEqual(await request("model"), initial);
  const saved = await request("model", post(verified));
  assert.equal(saved.source, "file");
  assert.equal(saved.enabled, true);
  assert.equal(saved.model, config.model);
  assert.equal(saved.baseUrl, config.baseUrl);
  assert.notEqual(saved.version, initial.version);
  assert.deepEqual(await request("model"), saved);
  assert.equal((await request("state")).online, true);
  assert.equal(calls.length, 1, "save must not send a second probe");
  await request("model", post(verified), 409);
  await chat(initial.version, 409);
  await request(
    "model",
    post({
      ...test,
      version: saved.version,
      key: "",
      baseUrl: config.baseUrl + "/new",
    }),
    400,
  );
  assert.equal(
    calls.length,
    1,
    "stale chat and changed URL must not send requests",
  );
  assert.equal((await chat(saved.version)).answer, "模拟模型回答");
  assert.equal(calls.length, 2);
  assert.match(calls[1].body, /酒店定价/);
  assert.match(calls[1].body, /仅供对话的文章/);
  assert.doesNotMatch(calls[1].body, /仅存本机的笔记/);
  for (const call of calls) {
    assert.equal(call.path, "/v1/chat/completions");
    assert.equal(call.auth, "Bearer " + key);
    assert.equal(JSON.parse(call.body).model, config.model);
    assert.ok(!call.body.includes(key));
  }

  const failed = await fetch(
    base + "/api/model",
    post({
      ...test,
      key: "rejected-test-key",
      version: saved.version,
    }),
  );
  assert.equal(failed.status, 502);
  const failure = await failed.text();
  assert.match(failure, /401/);
  assert.doesNotMatch(failure, /rejected-test-key|verification/);
  assert.deepEqual(await request("model"), saved);
  assert.equal(calls.length, 3);
  const disabled = await request(
    "model",
    post({ action: "disable", version: saved.version }),
  );
  assert.equal(disabled.enabled, false);
  assert.equal((await request("state")).online, false);
  assert.match((await chat(disabled.version)).by, /本地引导/);
  assert.equal(calls.length, 3);
  const cleared = await request(
    "model",
    post({ action: "clear", version: disabled.version }),
  );
  assert.equal(cleared.source, "none");
  assert.equal(cleared.enabled, false);
  assert.deepEqual(await request("model"), cleared);
  console.log(
    "PASS: isolated store, origin, revision, local chat, model probe, verified save, chat, 401, disable, clear",
  );
} finally {
  child.kill("SIGTERM");
  provider.close();
  await exit;
  rmSync(temp, { recursive: true, force: true });
}
