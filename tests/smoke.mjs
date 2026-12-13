// Build first. Runs in an isolated subprocess with a temporary SQLite file.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { identity } from "../lib/reflections.mjs";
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
      ZHIXING_ORIGIN: "",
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
  assert.equal(
    r.status,
    401,
    "workspace must require login before first setup",
  );
  const publicUrl = base + "/api/public";
  const initialPublic = await fetch(publicUrl);
  assert.equal(initialPublic.status, 200);
  assert.deepEqual((await initialPublic.json()).entries, []);
  const anon = { "Content-Type": "application/json", Origin: base };
  const authUrl = base + "/api/auth";
  const home = await fetch(base);
  const desktopHtml = await home.text();
  assert.doesNotMatch(desktopHtml, /rel="manifest"|voyage\.[\w-]+\.webp/);
  for (const path of [
    "/app",
    "/app/explore",
    "/app/capture",
    "/app/growth",
    "/app/profile",
  ]) {
    const mobile = await fetch(base + path);
    assert.equal(mobile.status, 200);
    const html = await mobile.text();
    assert.match(html, /rel="manifest" href="\/mobile\/manifest.webmanifest"/);
    assert.doesNotMatch(html, /\/mountain\.png/);
    if (path === "/app") {
      // Public artwork must be discoverable before JS and authentication.
      assert.match(html, /aria-label="夜航"/);
      const river = html.match(
        /<image [^>]*href="(\/_next\/static\/media\/voyage\.[\w-]+\.webp)"/,
      );
      assert.ok(river, "expected fingerprinted mobile artwork");
      const preload = html.match(
        /<link [^>]*rel="preload"[^>]*as="image"[^>]*>/g,
      );
      assert.ok(preload?.some((link) => link.includes(river[1])));
      const picture = await fetch(base + river[1]);
      assert.equal(picture.status, 200);
      assert.equal(picture.headers.get("content-type"), "image/webp");
      assert.match(picture.headers.get("cache-control") || "", /immutable/);
      assert.ok((await picture.arrayBuffer()).byteLength < 80 * 1024);
    } else {
      assert.doesNotMatch(html, /voyage\.[\w-]+\.webp/);
    }
  }
  const manifest = await (
    await fetch(base + "/mobile/manifest.webmanifest")
  ).json();
  assert.equal(manifest.scope, "/app");
  assert.equal(manifest.start_url, "/app");
  assert.equal(manifest.display, "standalone");
  for (const path of [
    "/sw.js",
    "/mobile/offline.html",
    "/mobile/offline.js",
    "/mobile/outbox.js",
    "/mobile/icon-180.png",
    ...manifest.icons.map((icon) => icon.src),
  ])
    assert.equal((await fetch(base + path)).status, 200, path);
  assert.match(
    home.headers.get("content-security-policy") || "",
    /frame-ancestors 'none'/,
  );
  const auth = (action, fields = {}, headers = anon) =>
    fetch(authUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ action, ...fields }),
    });
  const me = async (headers) => (await fetch(authUrl, { headers })).json();
  const credentials = { username: "owner", password: "example for smoke test" };
  assert.deepEqual(await me(), { mode: "setup" });
  for (const [path, method] of [
    ["state", "PUT"],
    ["model", "GET"],
    ["model", "POST"],
    ["chat", "POST"],
    ["mobile", "GET"],
    ["mobile", "POST"],
    ["mobile/push", "GET"],
    ["mobile/push", "POST"],
    ["mobile/sync", "POST"],
    ["mobile/import", "POST"],
    ["mobile/coach", "POST"],
  ]) {
    assert.equal(
      (await fetch(base + "/api/" + path, { method, headers: anon })).status,
      401,
    );
  }
  assert.equal(
    (
      await auth("setup", credentials, {
        ...anon,
        Origin: "https://invalid.example",
      })
    ).status,
    403,
  );
  assert.equal(
    (await auth("setup", credentials, { "Content-Type": "application/json" }))
      .status,
    403,
  );
  assert.equal(
    (await auth("setup", { ...credentials, password: "short" })).status,
    400,
  );
  const setup = await auth("setup", credentials);
  assert.equal(setup.status, 200);
  const cookie = setup.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.equal((await auth("setup", credentials)).status, 409);
  assert.deepEqual(await me(), { mode: "login" });
  const headers = { ...anon, Cookie: cookie.split(";")[0] };
  assert.deepEqual(await me(headers), { mode: "ready", username: "owner" });
  assert.equal(
    (await auth("login", { ...credentials, password: "incorrect password" }))
      .status,
    401,
  );
  const load = async (h = headers) => fetch(url, { headers: h });
  const workspace = await load();
  assert.equal(workspace.status, 200);
  const { state, online } = await workspace.json();
  assert.equal(online, false);
  assert.equal(state.rev, 0);
  const write = (body, origin = base) =>
    fetch(url, {
      method: "PUT",
      headers: { ...headers, Origin: origin },
      body: JSON.stringify(body),
    });
  const next = {
    ...state,
    bio: "少言，求实，知行合一。",
    themes: ["技术×产品×商业", "历史与社会经济学"],
    plan: { day: "2026-12-12", course: 1, lesson: 1, review: false },
    stars: ["收藏"],
    done: ["1-1"],
    library: [
      {
        id: "lib1",
        title: "内院私密藏书",
        tag: "历史与经济",
        desc: "不对外公开",
        body: ["仅内院可见的藏书正文"],
        ask: "思考题",
        time: Date.now(),
      },
    ],
    notes: [
      {
        id: "n1",
        body: "仅存本机的笔记",
        hypothesis: "仅存内院的先验假设",
        outcome: "仅存内院的失败复盘",
        kind: "观点",
        source: "阅读",
        time: Date.now(),
      },
      {
        id: "n2",
        title: "公开前庭定见",
        domain: "技术×商业",
        takeaway: "先看激励方向，再谈执行快慢。",
        hypothesis: "不外露的内部假设",
        outcome: "不外露的内部复盘",
        body: "经过验证与隔夜沉淀后的公开正文。",
        kind: "观点",
        source: "",
        time: Date.now(),
        public: true,
      },
    ],
  };
  assert.equal((await write(next, "https://invalid.example")).status, 403);
  assert.equal((await write({ ...next, pace: 5 })).status, 400);
  assert.equal(
    (await write({ ...next, plan: { ...next.plan, course: 99 } })).status,
    400,
  );
  assert.equal((await write(next)).status, 204);
  assert.equal((await write(next)).status, 409);
  assert.deepEqual((await (await load()).json()).state, {
    ...next,
    rev: 1,
  });
  const pubAfterSave = await (await fetch(publicUrl)).json();
  assert.equal(pubAfterSave.bio, "少言，求实，知行合一。");
  assert.equal(pubAfterSave.entries.length, 1);
  assert.equal(pubAfterSave.entries[0].title, "公开前庭定见");
  assert.doesNotMatch(
    JSON.stringify(pubAfterSave),
    /仅存本机的笔记|仅存内院|不外露|内院私密藏书|仅内院可见/,
  );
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
    const result = await fetch(base + "/api/" + path, options ?? { headers });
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
  const prompt = {
    text: "仅预览的脱敏内容",
    modelVersion: saved.version,
    consent: true,
  };
  await request("mobile/coach", post({ ...prompt, consent: false }), 400);
  await request(
    "mobile/coach",
    post({ ...prompt, modelVersion: initial.version }),
    409,
  );
  await request("mobile/coach", post({ ...prompt, text: " " }), 400);
  assert.equal(calls.length, 3);
  const coached = await request(
    "mobile/coach",
    post({ ...prompt, history: "不外传的记录" }),
  );
  assert.equal(coached.answer, "模拟模型回答");
  assert.equal(JSON.parse(calls[3].body).messages[1].content, prompt.text);
  assert.doesNotMatch(
    calls[3].body,
    /不外传的记录|仅存本机的笔记|内院私密藏书|先验假设/,
  );
  const disabled = await request(
    "model",
    post({ action: "disable", version: saved.version }),
  );
  assert.equal(disabled.enabled, false);
  assert.equal((await request("state")).online, false);
  assert.match((await chat(disabled.version)).by, /本地引导/);
  await request(
    "mobile/coach",
    post({ ...prompt, modelVersion: disabled.version }),
    409,
  );
  assert.equal(calls.length, 4);
  const cleared = await request(
    "model",
    post({ action: "clear", version: disabled.version }),
  );
  assert.equal(cleared.source, "none");
  assert.equal(cleared.enabled, false);
  assert.deepEqual(await request("model"), cleared);
  const other = await auth("login", credentials);
  assert.equal(other.status, 200);
  const second = {
    ...anon,
    Cookie: other.headers.get("set-cookie").split(";")[0],
  };
  assert.notEqual(second.Cookie, headers.Cookie);
  assert.equal((await (await load(second)).json()).state.rev, 1);
  assert.equal((await auth("logout", {}, headers)).status, 200);
  assert.equal((await load()).status, 401);
  assert.equal((await load(second)).status, 200);
  const replacement = "another test password";
  const change = {
    currentPassword: credentials.password,
    password: replacement,
  };
  assert.equal((await auth("password", change, headers)).status, 401);
  const rotated = await auth("password", change, second);
  assert.equal(rotated.status, 200);
  assert.equal((await load(second)).status, 401);
  assert.equal((await auth("login", credentials)).status, 401);
  const updated = await auth("login", {
    ...credentials,
    password: replacement,
  });
  assert.equal(updated.status, 200);
  const finalSession = {
    ...anon,
    Cookie: updated.headers.get("set-cookie").split(";")[0],
  };
  const afterChange = await (await load(finalSession)).json();
  assert.deepEqual(afterChange.state, { ...next, rev: 1 });
  assert.ok(!JSON.stringify(afterChange).includes(replacement));
  const phone = (body, status = 200) =>
    request("mobile", post(body, finalSession), status);
  const note = {
    id: "f".repeat(32),
    time: Date.now(),
    body: "随身书房私密测试",
    kind: "问题",
    source: "随身快记",
    public: true,
  };
  const capture = { action: "capture", note };
  await request(
    "mobile",
    post(capture, { ...finalSession, Origin: "https://example.invalid" }),
    403,
  );
  await phone({ action: "capture", note: { ...note, body: "" } }, 400);
  assert.equal((await phone(capture)).result, "created");
  assert.equal((await phone(capture)).result, "duplicate");
  await phone({ action: "capture", note: { ...note, body: "另一段话" } }, 409);
  const feed = await fetch(base + "/api/mobile", { headers: finalSession });
  assert.match(feed.headers.get("cache-control"), /no-store/);
  const mobileState = (await feed.json()).state;
  assert.equal("chat" in mobileState, false);
  assert.equal(mobileState.notes.find((n) => n.id === note.id).public, false);
  assert.equal(mobileState.rev, afterChange.state.rev);
  const plan = {
    action: "hypothesis",
    id: note.id,
    rev: mobileState.rev,
    value: "我的私密验证思路",
  };
  await phone({ ...plan, value: "  " }, 400);
  await phone(plan);
  await phone({ ...plan, value: "旧版本不能覆盖" }, 409);
  const rows = [
    { day: "2026-01-01", signal: "做得好", body: "当天的有效做法" },
  ];
  const submitRows = (rows, status = 200) =>
    request("mobile/import", post({ rows }, finalSession), status);
  await submitRows([...rows, { ...rows[0], signal: "invalid" }], 400);
  await submitRows(Array(51).fill(rows[0]), 400);
  assert.deepEqual(await submitRows(rows), { created: 1, duplicates: 0 });
  assert.deepEqual(await submitRows(rows), { created: 0, duplicates: 1 });
  await phone({ action: "star", title: "内院私密藏书", value: true });
  await phone({ action: "read", title: "内院私密藏书", value: true });
  await phone({ action: "pace", day: "2026-12-12", pace: 3 }, 400);
  await phone({ action: "pace", day: "2026-12-12", pace: 0 });
  await phone({ action: "course", day: "2026-12-12", course: 1 });
  await phone({ action: "done", day: "2026-12-12", course: 1, lesson: 0 });
  const { token } = await phone({ action: "pair" });
  const mac = { ...anon, Authorization: "Bearer " + token };
  await request("mobile", { headers: mac }, 401);
  await request("mobile/import", post({ rows }, mac), 401);
  await request("mobile/coach", post(prompt, mac), 401);
  const id = createHash("sha256").update(identity(rows[0])).digest("hex");
  await request("mobile/sync", post({ ...rows[0], id }, mac), 204);
  await request(
    "mobile/sync",
    post({ ...rows[0], id, body: "不能伪造标识" }, mac),
    400,
  );
  const summary = { id: "e".repeat(64), body: "自选私密摘要", public: true };
  await request(
    "mobile/sync",
    post({ ...summary, body: "字".repeat(601) }, mac),
    400,
  );
  await request("mobile/sync", post(summary, mac), 204);
  await request("mobile/sync", post(summary, mac), 204);
  await phone({ action: "revoke" });
  await request("mobile/sync", post(summary, mac), 401);
  const shared = (await (await load(finalSession)).json()).state;
  assert.equal(shared.notes.filter((n) => n.id === note.id).length, 1);
  assert.equal(shared.notes.filter((n) => n.id === summary.id).length, 1);
  assert.equal(shared.notes.filter((n) => n.id === id).length, 1);
  assert.equal(
    shared.notes.find((n) => n.id === note.id).hypothesis,
    plan.value,
  );
  assert.ok(
    shared.read.includes("内院私密藏书") &&
      shared.stars.includes("内院私密藏书"),
  );
  assert.equal(shared.pace, 0);
  assert.ok(shared.done.includes("1-0"));
  assert.doesNotMatch(
    await (await fetch(publicUrl)).text(),
    /随身书房私密测试|自选私密摘要|当天的有效做法|我的私密验证思路/,
  );
  assert.equal(
    (await request("mobile/push", { headers: finalSession })).key,
    null,
  );
  await request("mobile/push", post({ at: "25:00" }, finalSession), 400);
  assert.equal(
    calls.length,
    4,
    "imports and plans must never trigger model calls",
  );
  console.log(
    "PASS: private multi-source import, deduplication, stale hypothesis, explicit coach preview",
  );
  console.log(
    "PASS: mobile routes, PWA assets, private captures, desktop sync, pairing and revocation",
  );
  console.log(
    "PASS: private setup, login, two sessions, logout, password rotation, data retention",
  );
  console.log(
    "PASS: isolated store, origin, revision, local chat, model probe, verified save, chat, 401, disable, clear",
  );
} finally {
  child.kill("SIGTERM");
  provider.close();
  await exit;
  rmSync(temp, { recursive: true, force: true });
}
