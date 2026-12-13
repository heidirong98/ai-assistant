import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { modelStore, normalizeBase, ModelError, complete } from "../lib/model";
const example = {
  baseUrl: "https://vendor.example/v1",
  model: "demo-1",
  key: "unit-test-fixture",
};
test("规范地址，拒绝明文云地址、凭据、参数与不支持的协议", () => {
  assert.equal(
    normalizeBase(example.baseUrl + "/chat/completions/"),
    example.baseUrl,
  );
  assert.equal(
    normalizeBase("http://127.0.0.1:5555/v1/"),
    "http://127.0.0.1:5555/v1",
  );
  for (const value of [
    "http://unsafe.example",
    "https://a:b@vendor.example",
    "https://vendor.example?key=123",
    "https://vendor.example/#fragment",
    "file:///tmp/x",
    "https://{WorkspaceId}.example",
    "https://vendor.example/v1/responses",
  ]) {
    assert.throws(() => normalizeBase(value), ModelError);
  }
});
test("HTTPS 书房主人可直接配置模型，容器重启后仍可用，显式 env 模式仍锁定", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "zhixing-owner-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, ".zhixing/model.json");
  const env = { ZHIXING_ORIGIN: "https://study.example" };
  const store = modelStore(file, env);
  assert.equal(store.info().managed, false);
  const draft = {
    ...example,
    version: "none",
    baseUrl: "https://api.deepseek.com",
  };
  for (const baseUrl of [
    draft.baseUrl,
    "https://api.openai.com/v1",
    "https://my-workspace.cn-beijing.maas.aliyuncs.com/compatible-mode/v1",
    "https://dashscope.aliyuncs.com/compatible-mode/v1",
  ])
    assert.equal(store.candidate({ ...draft, baseUrl }).baseUrl, baseUrl);
  for (const baseUrl of [
    "http://localhost:3210",
    "https://127.0.0.1",
    "https://api.openai.com.invalid/v1",
    "https://api.openai.com:9000/v1",
    "https://api.openai.com/v1/extra",
    "https://x.cn-beijing.maas.aliyuncs.com.invalid/compatible-mode/v1",
    example.baseUrl,
  ])
    assert.throws(() => store.candidate({ ...draft, baseUrl }), ModelError);
  const saved = store.update({ ...draft, action: "save" });
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(modelStore(file, env).active(saved.version)?.key, example.key);
  assert.equal(
    modelStore(file, { ...env, ZHIXING_MODEL_MODE: "env" }).active(),
    null,
  );
  assert.ok(!JSON.stringify(saved).includes(example.key));
  const custom = modelStore(file, {
    ...env,
    ZHIXING_MODEL_BASE_URLS: example.baseUrl,
  });
  assert.equal(
    custom.candidate({ ...example, version: saved.version }).baseUrl,
    example.baseUrl,
  );
  assert.throws(
    () => custom.candidate({ ...example, key: "", version: saved.version }),
    /密钥/,
  );
  custom.update({ ...example, version: saved.version, action: "save" });
  assert.equal(store.active(), null, "移除许可后不能继续调用旧地址");
});
test("容器部署可写入持久化目录下的独立模型配置", () => {
  const docker = readFileSync("Dockerfile", "utf8");
  assert.doesNotMatch(docker, /ZHIXING_MODEL_MODE=env/);
  assert.match(docker, /ZHIXING_MODEL_FILE=\/data\/\.zhixing\/model.json/);
});
test("相同地址和模型下更换环境密钥，旧授权也会失效", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "zhixing-rotate-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "model.json");
  const env = {
    AI_KEY: example.key,
    AI_BASE_URL: example.baseUrl,
    AI_MODEL: example.model,
  };
  const original = modelStore(file, env);
  const changed = modelStore(file, {
    ...env,
    AI_KEY: "rotated-test-credential",
  });
  assert.notEqual(changed.info().version, original.info().version);
  const saved = original.update({
    ...example,
    key: "",
    version: original.info().version,
    action: "save",
  });
  assert.throws(() => changed.active(saved.version), /已变更/);
});
test("从服务端修改配置文件的地址、名称或密钥，也必须重新授权", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "zhixing-bind-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "model.json");
  const store = modelStore(file, {});
  const saved = store.update({ ...example, action: "save", version: "none" });
  const raw = JSON.parse(readFileSync(file, "utf8"));
  for (const change of [
    { key: "replacement-test-secret" },
    { baseUrl: "https://another.example/v1" },
    { model: "new-model" },
  ]) {
    writeFileSync(file, JSON.stringify({ ...raw, ...change }));
    assert.throws(() => store.active(saved.version), /已变更/);
  }
});
test("密钥隔离、版本冲突、停用、恢复和删除", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "zhixing-model-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "model.json"),
    store = modelStore(path, {});
  const start = store.info();
  assert.equal(start.source, "none");
  const saved = store.update({
    action: "save",
    version: start.version,
    ...example,
  });
  assert.equal(saved.enabled, true);
  assert.equal(saved.source, "file");
  assert.equal(statSync(path).mode & 0o777, 0o600);
  assert.doesNotMatch(JSON.stringify(saved), /unit-test-fixture/);
  assert.equal(modelStore(path, {}).active()?.key, example.key);
  assert.throws(
    () => store.update({ action: "clear", version: start.version }),
    /已变更/,
  );
  assert.throws(
    () =>
      store.candidate({
        ...example,
        key: "",
        baseUrl: "https://other.example",
        version: saved.version,
      }),
    /密钥/,
  );
  assert.throws(
    () =>
      store.candidate({
        ...example,
        key: "",
        baseUrl: example.baseUrl + "/other",
        version: saved.version,
      }),
    /密钥/,
  );
  const off = store.update({ action: "disable", version: saved.version });
  assert.equal(store.active(), null);
  const on = store.update({
    ...example,
    key: "",
    action: "save",
    version: off.version,
  });
  assert.equal(store.active()?.key, example.key);
  assert.equal(
    store.update({ action: "clear", version: on.version }).source,
    "none",
  );
});
test("保留旧的环境配置，停用不复制环境密钥，清除后可恢复", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "zhixing-env-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "model.json");
  const store = modelStore(path, {
    AI_MODEL: example.model,
    AI_KEY: example.key,
    AI_BASE_URL: example.baseUrl,
  });
  assert.equal(store.info().source, "env");
  const off = store.update({
    action: "disable",
    version: store.info().version,
  });
  assert.equal(store.active(), null);
  assert.equal(modelStore(path, {}).active(), null);
  assert.equal(
    store.update({ action: "clear", version: off.version }).source,
    "env",
  );
  writeFileSync(path, "bad config");
  assert.equal(store.active(), null);
  assert.equal(store.info().enabled, false);
});
test("服务端托管模型时只使用环境变量，忽略已有网页配置且拒绝网页写入和自选地址测试", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "zhixing-managed-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "model.json");
  const local = modelStore(path, {});
  const original = local.update({
    ...example,
    version: "none",
    action: "save",
  });
  const env = {
    ZHIXING_MODEL_MODE: "env",
    AI_BASE_URL: "https://cloud.example/v1",
    AI_KEY: "test-only-server-secret",
    AI_MODEL: "server-model",
  };
  const server = modelStore(path, env);
  const info = server.info();
  assert.equal(info.source, "env");
  assert.equal(server.active(info.version)?.model, env.AI_MODEL);
  assert.ok(!JSON.stringify(info).includes(env.AI_KEY));
  const data = { ...example, version: info.version };
  assert.throws(() => server.candidate(data), /服务端/);
  for (const action of ["clear", "disable", "save"]) {
    assert.throws(() => server.update({ ...data, action }), /服务端/);
  }
  const missing = modelStore(path, { ...env, AI_KEY: "" });
  assert.equal(missing.active(), null);
  assert.deepEqual(local.info(), original);
});
test("供应商错误不会把响应原文或密钥传回前端", async () => {
  for (const [status, pattern] of [
    [401, /401.*密钥/],
    [402, /402.*余额/],
    [429, /频率|额度/],
    [500, /服务/],
    [404, /地址|模型/],
    [200, /回答|内容/],
  ] as const) {
    const request = async () =>
      Response.json({ error: { message: example.key } }, { status });
    await assert.rejects(
      () => complete(example, [{ role: "user", content: "hi" }], request),
      (e) =>
        e instanceof ModelError &&
        pattern.test(e.message) &&
        !e.message.includes(example.key),
    );
  }
});
test("先隐藏模型回显的密钥，再截断长回复", async () => {
  const prefix = "文".repeat(11990);
  const answer = await complete(example, [], async () =>
    Response.json({
      choices: [
        { message: { content: prefix + example.key + "文".repeat(20) } },
      ],
    }),
  );
  assert.equal(answer.length, 12000);
  assert.ok(answer.startsWith(prefix + "[已隐藏]"));
});
test("读取响应正文时超时会提示稍后重试", async () => {
  const stream = new ReadableStream({
    start(controller) {
      controller.error(new DOMException("timeout", "TimeoutError"));
    },
  });
  await assert.rejects(
    () => complete(example, [], async () => new Response(stream)),
    (e) => e instanceof ModelError && e.status === 504,
  );
});
