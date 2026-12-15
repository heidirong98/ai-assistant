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
function assertPrinciples(call) {
  const [rules] = JSON.parse(call.body).messages;
  assert.equal(rules.role, "system");
  assert.doesNotMatch(rules.content, /私密目标|仅存本机的笔记/);
  for (const title of [
    "感知",
    "学习",
    "融通",
    "内化",
    "应用",
    "自我认知",
    "陪伴",
  ])
    assert.ok(
      rules.content.includes("【" + title + "】"),
      "缺少行为准则 " + title,
    );
}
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
  const messages = JSON.parse(body).messages;
  let content = "模拟模型回答";
  if (messages[0].content.includes("read_marker")) {
    const reply =
      messages.length === 1
        ? {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                type: "function",
                id: "demo-check",
                function: { name: "read_marker", arguments: "{}" },
              },
            ],
          }
        : { role: "assistant", content: messages.at(-1).content };
    res.end(JSON.stringify({ choices: [{ message: reply }] }));
    return;
  }
  if (messages[0].content.includes("你是知行的个人助手")) {
    const context = JSON.parse(messages[1].content);
    if (context.lastExchange) {
      content = "根据实际结果重新判断 [1] [2]";
    } else {
      const done = messages.filter((m) => m.role === "tool").length;
      const tool = (name, args) => ({
        type: "function",
        id: name,
        function: { name, arguments: JSON.stringify(args) },
      });
      const tool_calls =
        done === 0
          ? [tool("search_study", { query: "自然预订" })]
          : done === 1
            ? [tool("read_source", { ref: 1 })]
            : done === 2
              ? [
                  tool("compare_numbers", { before: 10, after: 15 }),
                  tool("draft_followup", {
                    action: "再核对一批订单",
                    verify: "保留自然流量的对照",
                    days: 2,
                  }),
                ]
              : [];
      if (tool_calls.length) {
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  role: "assistant",
                  reasoning_content: "server-only-field",
                  tool_calls,
                  content: null,
                },
              },
            ],
          }),
        );
        return;
      }
      content = "助手核对完成 [1]";
    }
  } else if (messages[0].content.includes("长期成长教练")) {
    const input = JSON.parse(messages[1].content);
    content = JSON.stringify({
      understanding: input.feedback ? "我已根据你的反馈修正" : "私密的暂时判断",
      reason: "从阅读和实际结果看到的差异",
      action: input.current ? "不可替换原行动" : "找一笔对照订单",
      verify: "核实是否属于自然流量",
      evidence: [1, 2],
    });
  } else if (messages[0].content.includes("书房材料")) content += " [1]";
  res.end(
    JSON.stringify({
      choices: [{ message: { role: "assistant", content } }],
    }),
  );
});
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "0"],
  {
    env: {
      ...process.env,
      ZHIXING_READING_FEEDS: "off",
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
    ["readings", "GET"],
    ["readings", "POST"],
    ["readings/translate", "POST"],
    ["model", "GET"],
    ["model", "POST"],
    ["growth", "GET"],
    ["growth", "POST"],
    ["chat", "POST"],
    ["memory", "GET"],
    ["memory", "POST"],
    ["assistant", "GET"],
    ["assistant", "POST"],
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
  const list = async () => fetch(base + "/api/readings", { headers });
  const seen = async (title) =>
    fetch(base + "/api/readings", {
      headers,
      method: "POST",
      body: JSON.stringify([title]),
    });
  assert.equal((await seen("非书房文章")).status, 400);
  const title = "用面积看懂贝叶斯定理";
  assert.equal((await seen(title)).status, 204);
  const picks = await list();
  assert.match(picks.headers.get("cache-control"), /no-store/);
  assert.deepEqual((await picks.json()).seen, [title]);
  assert.equal((await (await load()).json()).state.rev, 0);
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
  assert.deepEqual(JSON.parse(calls[0].body).messages, [
    { role: "user", content: "请只回复 OK。" },
  ]);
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
  const studyRequest = {
    lens: "study",
    q: "解释原理",
    topic: "",
    pace: 1,
    material: "自选笔记",
    modelVersion: saved.version,
  };
  await request(
    "chat",
    post({ ...studyRequest, modelVersion: initial.version }),
    409,
  );
  await request("chat", post({ ...studyRequest, growthRev: 1 }), 400);
  await request("chat", post({ ...studyRequest, action: "fake" }), 400);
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
  assertPrinciples(calls[1]);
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
  assertPrinciples(calls[3]);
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
  const api = (path, data, status = 200) =>
    request(
      path,
      data ? post(data, finalSession) : { headers: finalSession },
      status,
    );
  const probeAgain = await api("model", test);
  const model = await api("model", {
    ...save,
    verification: probeAgain.verification,
  });
  const growth = () => api("growth");
  const waitForGrowth = async () => {
    for (let i = 0; i < 40; i++) {
      const view = await growth();
      if (view.status === "ready") return view;
      assert.notEqual(view.status, "error", view.error);
      await delay(200);
    }
    assert.fail("成长事件没有在写入后及时处理");
  };
  const initialGrowth = await growth();
  assert.equal(initialGrowth.enabled, false);
  const enable = {
    action: "enable",
    goal: "私密目标：提高对照意识",
    modelVersion: model.version,
    consent: true,
    rev: initialGrowth.rev,
  };
  const ask = {
    q: "如何核对酒店订单",
    pace: 1,
    topic: "",
    material: "",
    modelVersion: model.version,
  };
  await api("growth", { ...enable, consent: false }, 400);
  await api("growth", { ...enable, modelVersion: "wrong" }, 409);
  await request(
    "growth",
    post(enable, { ...finalSession, Origin: "https://invalid.example" }),
    403,
  );
  await request("growth", { headers: mac }, 401);
  await api("chat", { ...ask, growthRev: 0 }, 409);
  assert.equal(calls.length, 5);
  await api("growth", enable);
  const current = await waitForGrowth();
  assert.equal(current.today.action, "找一笔对照订单");
  assert.equal(current.today.evidence.length, 2);
  assert.equal((await api("growth?today=1")).today.id, current.today.id);
  const past = await api("growth?before=" + current.today.day);
  assert.deepEqual(past.history, []);
  assert.equal(past.today.id, current.today.id);
  await api("growth?before=invalid", undefined, 400);
  assert.equal(calls.length, 6);
  assertPrinciples(calls.at(-1));
  const context = calls.at(-1).body;
  assert.match(context, /私密目标/);
  assert.match(context, /内院私密藏书/);
  assert.match(context, /随身书房私密测试/);
  assert.ok(!context.includes(key));
  assert.equal((await api("state")).state.rev, shared.rev);
  assert.doesNotMatch(
    JSON.stringify(await api("mobile")),
    /私密目标|私密的暂时判断|mock-model/,
  );
  await api("chat", ask);
  assert.doesNotMatch(calls.at(-1).body, /私密目标|仅存本机的笔记/);
  const enriched = await api("chat", { ...ask, growthRev: current.rev });
  assertPrinciples(calls.at(-1));
  assert.match(calls.at(-1).body, /私密目标/);
  assert.match(calls.at(-1).body, /私密的暂时判断/);
  assert.equal(enriched.sources.length, 1);
  await phone({
    action: "capture",
    note: { ...note, id: "7".repeat(32), body: "日常随手记下的线索" },
  });
  assert.equal((await growth()).status, "ready");
  assert.equal(calls.length, 8);
  const review = {
    ...note,
    id: "b".repeat(32),
    kind: "复盘",
    body: "实践后发现是自然预订",
    followUpId: current.today.id,
    source: "每日行动",
  };
  await phone({ action: "capture", note: review });
  const revised = await waitForGrowth();
  assert.equal(revised.today.understanding, "我已根据你的反馈修正");
  assert.equal(revised.today.action, current.today.action);
  assertPrinciples(calls.at(-1));
  assert.match(calls.at(-1).body, /实践后发现是自然预订/);
  await phone({ action: "capture", note: review });
  assert.equal((await growth()).status, "ready");
  assert.equal(calls.length, 9);
  const editable = (await api("state")).state;
  const correction = {
    ...review,
    id: "desktop-correction",
    public: false,
    kind: "随想",
    source: "判断纠正",
    time: Date.now() + 1,
    body: "纠正后用实际入住衡量",
  };
  const saveWorkspace = (state) =>
    fetch(url, {
      method: "PUT",
      headers: finalSession,
      body: JSON.stringify(state),
    });
  const revisedState = { ...editable, notes: [correction, ...editable.notes] };
  assert.equal((await saveWorkspace(revisedState)).status, 204);
  const corrected = await waitForGrowth();
  assert.equal(corrected.today.applied, "纠正");
  assert.equal(corrected.today.id, current.today.id);
  assert.equal(corrected.today.verify, current.today.verify);
  assert.match(calls.at(-1).body, /纠正后用实际入住衡量/);
  assert.equal((await saveWorkspace(revisedState)).status, 409);
  assert.equal(calls.length, 10);
  assert.doesNotMatch(
    await (await fetch(publicUrl)).text(),
    /私密目标|私密的暂时判断|实践后发现|对照订单|纠正后用实际入住衡量/,
  );
  await api("growth", { action: "pause", rev: current.rev });
  await api("chat", { ...ask, growthRev: current.rev }, 409);
  assert.equal((await growth()).enabled, false);
  const pausedDaily = await api("growth?today=1");
  assert.equal(pausedDaily.today, undefined);
  assert.equal(pausedDaily.goal, "");
  assert.equal(calls.length, 10);
  const askAgent = {
    action: "ask",
    q: "查一下自然预订",
    modelVersion: model.version,
    book: true,
  };
  await request("assistant", post(askAgent, mac), 401);
  await request("assistant", { headers: mac }, 401);
  await request(
    "assistant",
    post(askAgent, { ...finalSession, Origin: "https://invalid.example" }),
    403,
  );
  await api("assistant", { ...askAgent, modelVersion: "stale" }, 409);
  await api("assistant", { ...askAgent, growthRev: current.rev }, 409);
  await api("assistant", { ...askAgent, webQuery: "未授权" }, 400);
  assert.equal(calls.length, 10);
  async function runAssistant(data) {
    const res = await fetch(base + "/api/assistant", post(data, finalSession));
    assert.equal(res.status, 200);
    assert.match(res.headers.get("cache-control"), /no-store/);
    assert.match(res.headers.get("content-type"), /ndjson/);
    const text = await res.text();
    assert.ok(!text.includes(key));
    assert.doesNotMatch(
      text,
      /server-only-field|reasoning_content|tool_calls|私密目标/,
    );
    const events = text
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    assert.equal(events.at(-1).type, "done", text);
    assert.deepEqual(
      events.slice(0, -1).map((e) => e.step),
      events.at(-1).message.agent.steps,
    );
    return events.at(-1).message;
  }
  const assistant = await runAssistant(askAgent);
  assert.equal(assistant.agent.calls, 4);
  assert.equal(assistant.agent.steps.length, 4);
  assert.equal(assistant.sources.length, 1);
  assert.equal(calls.length, 14);
  calls.slice(-4).forEach(assertPrinciples);
  assert.match(calls.at(-1).body, /实践后发现是自然预订/);
  assert.doesNotMatch(calls.at(-1).body, /私密目标/);
  assert.match(calls.at(-1).body, /server-only-field/);
  assert.deepEqual((await api("assistant")).recent, [assistant]);
  assert.equal((await api("assistant")).modelConfig.version, model.version);
  assert.doesNotMatch(
    JSON.stringify(await api("mobile")),
    /再核对一批订单|助手核对完成|server-only-field/,
  );
  const adopt = { action: "adopt", id: assistant.agent.id };
  await api("assistant", adopt, 400);
  await api("assistant", { ...adopt, confirm: true });
  await api("assistant", { ...adopt, confirm: true });
  const task = "agent:" + adopt.id;
  const results = (await api("mobile")).state.notes.filter(
    (n) => n.id === task,
  );
  assert.equal(results.length, 1);
  assert.equal(results[0].public, false);
  assert.ok(results[0].checkOn);
  await phone({
    action: "capture",
    note: {
      ...review,
      id: "a9".repeat(16),
      source: "助手跟进",
      followUpId: task,
      body: "新增订单已经取消",
    },
  });
  const continued = await runAssistant({
    ...askAgent,
    q: "参考新的结果",
    parent: adopt.id,
    followup: task,
  });
  assert.match(calls.at(-1).body, /新增订单已经取消/);
  assert.equal(continued.agent.parent, adopt.id);
  assert.equal(continued.sources.length, 2);
  assert.doesNotMatch(
    await (await fetch(publicUrl)).text(),
    /再核对一批订单|助手核对完成|新增订单已经取消/,
  );
  const beforeProbe = (await api("state")).state.rev;
  const countBefore = calls.length;
  await api("assistant", { action: "probe" }, 400);
  await api("assistant", { action: "probe", modelVersion: "stale" }, 409);
  assert.deepEqual(
    await api("assistant", { action: "probe", modelVersion: model.version }),
    { ok: true },
  );
  assert.equal(calls.length, countBefore + 2);
  assert.doesNotMatch(
    calls
      .slice(-2)
      .map((c) => c.body)
      .join(" "),
    /私密目标|订单|随身书房|search_study/,
  );
  assert.equal((await api("state")).state.rev, beforeProbe);
  const passage = {
    modelVersion: model.version,
    consent: true,
    text: "Only this excerpt.",
    history: "不外传的记录",
  };
  const countBeforeTranslate = calls.length;
  await api("readings/translate", { ...passage, consent: false }, 400);
  await api("readings/translate", { ...passage, modelVersion: "stale" }, 409);
  await api("readings/translate", { ...passage, text: "x".repeat(4001) }, 400);
  assert.equal(calls.length, countBeforeTranslate);
  const translated = await api("readings/translate", passage);
  assert.equal(translated.translation, "模拟模型回答");
  assert.equal(calls.length, countBeforeTranslate + 1);
  const translatedInput = JSON.parse(calls.at(-1).body);
  assert.equal(translatedInput.messages.length, 2);
  assert.equal(translatedInput.messages[1].content, passage.text);
  assert.doesNotMatch(calls.at(-1).body, /不外传的记录|私密目标|酒店|随身书房/);
  assert.equal((await api("state")).state.rev, beforeProbe);
  const beforeMemory = calls.length;
  const memories = await api("memory");
  const memoryChange = {
    action: "add",
    id: "",
    rev: memories.rev,
    cursor: memories.cursor,
    kind: "学习偏好",
    text: "记忆中心私密样例",
  };
  const savedMemory = await api("memory", memoryChange);
  assert.equal(savedMemory.saved[0].text, memoryChange.text);
  await api("memory", memoryChange, 409);
  await api("memory", {
    action: "forget",
    id: savedMemory.saved[0].id,
    rev: savedMemory.rev,
  });
  assert.equal(calls.length, beforeMemory);
  console.log(
    "PASS: confirmed translation only sends the selected passage and leaves the book unchanged",
  );
  console.log(
    "PASS: streamed assistant tools, access controls, confirmed follow-up, private phone result and continuation",
  );
  console.log(
    "PASS: opt-in knowledge recall, automatic daily action and private cross-device revision",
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
