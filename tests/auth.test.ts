import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { openStore } from "../lib/store";
import { initial } from "../lib/state";
import { allowed } from "../lib/server";

const password = "a private test passphrase";
test("旧版工作区升级后保留原数据，登录凭据不以明文落盘，重启后登录仍有效", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "zhixing-upgrade-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "store.db");
  const legacy = new DatabaseSync(file);
  legacy.exec(
    "CREATE TABLE workspace(id INTEGER PRIMARY KEY,rev INTEGER,body TEXT)",
  );
  const state = { ...initial, rev: 5, stars: ["山水"] };
  legacy
    .prepare("INSERT INTO workspace VALUES (1,5,?)")
    .run(JSON.stringify(state));
  legacy.close();
  const first = openStore(file);
  assert.ok(first.auth);
  const token = await first.auth.setup("书房", password);
  first.close();
  const raw = readFileSync(file);
  assert.ok(!raw.includes(password));
  assert.ok(!raw.includes(token));
  const second = openStore(file);
  t.after(() => second.close());
  assert.equal(second.auth.user(token), "书房");
  assert.equal(second.auth.user(""), null);
  assert.deepEqual(second.read(), state);
});

test("会话到期失效，连续失败暂时限制登录，无需重置账号", async (t) => {
  let now = 100000;
  const a = openStore(":memory:", () => now);
  t.after(() => a.close());
  const token = await a.auth.setup("owner", password);
  now += 8 * 24 * 3600 * 1000;
  assert.equal(a.auth.user(token), null);
  for (let i = 0; i < 5; i++)
    await assert.rejects(a.auth.login("other", password), /账号或密码/);
  await assert.rejects(
    a.auth.login("owner", password),
    (e) => (e as { status: number }).status === 429,
  );
  now += 61000;
  const renewed = await a.auth.login("owner", password);
  assert.equal(a.auth.user(renewed), "owner");
  await assert.rejects(
    a.auth.change(renewed, "incorrect", password),
    /账号或密码/,
  );
  assert.equal(a.auth.user(renewed), "owner");
});
test("所有写操作校验同源，域名模式只接受指定的 HTTPS 来源", () => {
  const post = (host: string, origin?: string) =>
    new Request("http://127.0.0.1/api/auth", {
      method: "POST",
      headers: {
        host,
        "content-type": "application/json",
        ...(origin ? { origin } : {}),
      },
    });
  assert.equal(allowed(post("localhost:3210"), ""), false);
  assert.equal(
    allowed(post("localhost:3210", "http://localhost:3210"), ""),
    true,
  );
  assert.equal(
    allowed(
      post("study.example", "https://study.example"),
      "https://study.example",
    ),
    true,
  );
  assert.equal(
    allowed(
      post("study.example", "http://study.example"),
      "http://study.example",
    ),
    false,
  );
  assert.equal(
    allowed(
      post("localhost:3210", "http://localhost:3210"),
      "https://study.example",
    ),
    false,
  );
  assert.equal(
    allowed(
      post("study.example", "https://other.example"),
      "https://study.example",
    ),
    false,
  );
});
