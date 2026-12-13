import test from "node:test";
import assert from "node:assert/strict";
import { GET, POST } from "../app/api/auth/route";
import {
  GET as pushInfo,
  POST as changePush,
} from "../app/api/mobile/push/route";
import { store } from "../lib/store";
import { GET as modelInfo, POST as modelChange } from "../app/api/model/route";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("域名模式关闭初始化，并只签发带 Secure 的主机 Cookie", async (t) => {
  process.env.ZHIXING_DB = ":memory:";
  process.env.ZHIXING_ORIGIN = "https://study.example";
  t.after(() => store().close());
  const url = "https://study.example/api/auth";
  const headers = {
    host: "study.example",
    origin: "https://study.example",
    "content-type": "application/json",
  };
  const password = "a private test passphrase";
  const send = (action: string) =>
    POST(
      new Request(url, {
        method: "POST",
        headers,
        body: JSON.stringify({ username: "study", password, action }),
      }),
    );
  assert.deepEqual(await GET(new Request(url, { headers })).json(), {
    mode: "locked",
  });
  assert.equal((await send("setup")).status, 403);
  await store().auth.setup("study", password);
  const login = await send("login");
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie")!;
  assert.match(cookie, /^__Host-zhixing=/);
  assert.match(cookie, /; Secure/i);
  assert.doesNotMatch(cookie, /domain=/i);
  const signed = { ...headers, cookie: cookie.split(";")[0] };
  const dir = mkdtempSync(join(tmpdir(), "zhixing-hosted-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  process.env.ZHIXING_MODEL_FILE = join(dir, ".zhixing/model.json");
  process.env.ZHIXING_MODEL_MODE = "";
  process.env.AI_KEY = "";
  const api = "https://study.example/api/model";
  assert.equal(modelInfo(new Request(api, { headers })).status, 401);
  const config = await modelInfo(new Request(api, { headers: signed })).json();
  assert.equal(config.managed, false);
  assert.equal(config.restricted, true);
  const probe = {
    action: "test",
    baseUrl: "https://api.deepseek.com",
    model: "unit-test-model",
    key: "hosted-fixture-key",
    version: config.version,
  };
  const changeModel = (body: object) =>
    modelChange(
      new Request(api, {
        headers: signed,
        method: "POST",
        body: JSON.stringify(body),
      }),
    );
  const fetcher = t.mock.method(
    globalThis,
    "fetch",
    async (target: string, options: RequestInit) => {
      assert.equal(target, probe.baseUrl + "/chat/completions");
      assert.deepEqual(JSON.parse(String(options.body)).messages, [
        { role: "user", content: "请只回复 OK。" },
      ]);
      return Response.json({ choices: [{ message: { content: "OK" } }] });
    },
  );
  assert.equal(
    (await changeModel({ ...probe, baseUrl: "http://localhost" })).status,
    400,
  );
  assert.equal(fetcher.mock.calls.length, 0);
  const result = await (await changeModel(probe)).json();
  assert.ok(result.verification);
  const enabled = await (
    await changeModel({
      ...probe,
      action: "save",
      verification: result.verification,
    })
  ).json();
  assert.equal(enabled.enabled, true);
  assert.equal(fetcher.mock.calls.length, 1);
  assert.equal(JSON.stringify(enabled).includes(probe.key), false);
  process.env.AI_KEY = "environment-test-key";
  process.env.AI_MODEL = "environment-test-model";
  process.env.AI_BASE_URL = probe.baseUrl;
  const { modelStore } = await import("../lib/model");
  const models = modelStore();
  const disable = async () =>
    changeModel({ action: "disable", version: models.info().version });
  assert.equal(
    (await changeModel({ action: "clear", version: enabled.version })).status,
    200,
  );
  const original = models.info();
  store().growth.configure(
    {
      action: "enable",
      goal: "测试目标",
      consent: true,
      rev: 0,
      modelVersion: original.version,
    },
    models,
  );
  assert.equal(store().growth.view(models).enabled, true);
  assert.equal((await disable()).status, 200);
  assert.equal(
    (await changeModel({ action: "clear", version: models.info().version }))
      .status,
    200,
  );
  assert.equal(models.info().version, original.version);
  assert.equal(
    store().growth.view(models).enabled,
    false,
    "切换并恢复环境配置不允许自动恢复旧的资料授权",
  );
  process.env.ZHIXING_MODEL_MODE = "env";
  assert.equal((await changeModel(probe)).status, 403);
  const path = "https://study.example/api/mobile/push";
  const status = async () =>
    pushInfo(new Request(path, { headers: signed })).json();
  const info = await status();
  assert.match(info.key, /^B[\w-]{86}$/);
  assert.deepEqual(Object.keys(info).sort(), ["at", "key"]);
  const change = (data: object) =>
    changePush(
      new Request(path, {
        method: "POST",
        headers: signed,
        body: JSON.stringify(data),
      }),
    );
  const subscription = {
    endpoint: "https://web.push.apple.com/device",
    keys: { p256dh: info.key, auth: "x".repeat(22) },
  };
  assert.equal((await change({ subscription, at: "25:59" })).status, 400);
  assert.equal((await change({ subscription, at: "21:15" })).status, 204);
  assert.deepEqual(await status(), { ...info, at: "21:15" });
  assert.equal((await change({ action: "disable" })).status, 204);
  assert.deepEqual(await status(), info);
});
