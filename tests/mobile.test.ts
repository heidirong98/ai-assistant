import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { openStore } from "../lib/store";
import { captureFrom, coaching } from "../lib/pocket";
import { publicProfile, valid } from "../lib/state";
import { subscription } from "../lib/reminders";

const now = Date.parse("2026-12-12T12:30:00Z");
const item = {
  id: "a".repeat(32),
  time: now,
  body: " 今天我为什么着急催进度？ ",
  kind: "问题",
  source: "随身快记",
};
const first = captureFrom(item, now)!;
const second = captureFrom(
  { ...item, id: "b".repeat(32), time: now + 1, body: "怎样核对产品指标？" },
  now,
)!;

test("快记只允许私密文字，建议有出处，复盘完成后不再重复提示", () => {
  assert.equal(first.body, item.body.trim());
  assert.deepEqual(
    captureFrom(
      { ...item, public: true, token: "ignored", outcome: "ignore" },
      now,
    ),
    first,
  );
  assert.equal(first.public, false);
  for (const bad of [
    { id: "" },
    { body: "  " },
    { body: "x".repeat(12001) },
    { source: "a".repeat(129) },
    { kind: "公开" },
    { time: now + 300001 },
    { followUpId: 0 },
  ]) {
    assert.equal(captureFrom({ ...item, ...bad }, now), null);
  }
  const prompts = coaching([first, second]);
  assert.match(prompts[0].title, /沟通/);
  assert.match(prompts[1].action, /用户行为/);
  assert.ok(prompts.every((p) => p.reading.body.length));
  const review = {
    ...first,
    id: "review",
    kind: "复盘",
    body: "观察到进度没有变化",
    followUpId: first.id,
  };
  assert.deepEqual(
    coaching([review, first, { ...second, outcome: "已验证" }]),
    [],
  );
  assert.equal(coaching([{ ...review, kind: "随想" }, first]).length, 1);
});

test("旧网页快照不覆盖手机快记，后到消息保留，重试不重复也不复活已删除的笔记", (t) => {
  const db = openStore(":memory:");
  t.after(() => db.close());
  const desktop = db.read();
  assert.equal(db.inbox.append(first), "created");
  assert.equal(db.inbox.append({ ...first, time: now + 2 }), "duplicate");
  assert.equal(db.inbox.append({ ...first, body: "不同文字" }), "conflict");
  assert.equal(db.read().rev, desktop.rev);
  assert.ok(db.write({ ...desktop, name: "小舟" }));
  const current = db.read();
  assert.ok(valid(current));
  assert.equal(current.notes[0].id, first.id);
  assert.equal(current.name, "小舟");
  assert.deepEqual(publicProfile(current).entries, []);
  db.inbox.append(second);
  assert.ok(
    db.write({ ...current, notes: [{ ...first, hypothesis: "先试一次" }] }),
  );
  assert.equal(db.write({ ...current, inboxCursor: second.id }), false);
  const next = db.read();
  assert.deepEqual(
    next.notes.map((n) => n.id),
    [second.id, first.id],
  );
  assert.equal(next.notes[1].hypothesis, "先试一次");
  assert.equal(next.inboxCursor, second.id);
  assert.ok(db.write({ ...next, notes: [second] }));
  assert.equal(db.inbox.append(first), "duplicate");
  assert.deepEqual(
    db.read().notes.map((n) => n.id),
    [second.id],
  );
  assert.equal(db.read().inboxCursor, undefined);
});

const device = {
  endpoint: "https://web.push.apple.com/sample",
  keys: { p256dh: "B" + "a".repeat(86), auth: "x".repeat(22) },
};
test("只接受合法推送服务的订阅，拒绝其他地址和异常密钥", () => {
  assert.deepEqual(subscription(device), device);
  for (const endpoint of [
    "https://web.push.apple.com.invalid/test",
    "http://web.push.apple.com/test",
    "https://web.push.apple.com@localhost/test",
    "https://127.0.0.1/test",
  ]) {
    assert.equal(subscription({ ...device, endpoint }), null);
  }
  assert.equal(subscription({ ...device, keys: {} }), null);
});

test("提醒只在北京时间约定分钟触发一次，登出、过期或端点失效后停止，改密撤销配对", async (t) => {
  const db = openStore(":memory:", () => now);
  t.after(() => db.close());
  const password = "only a local test passphrase";
  const token = await db.auth.setup("行者", password);
  const sub = db.reminders;
  sub.enable(token, device, "20:30");
  let sent = 0;
  const send = async () => {
    sent++;
  };
  await sub.deliver(new Date(now - 60000), send);
  assert.equal(sent, 0);
  await Promise.all([
    sub.deliver(new Date(now), send),
    sub.deliver(new Date(now + 30000), send),
  ]);
  assert.equal(sent, 1);
  await sub.deliver(new Date(now + 8 * 86400000), send);
  assert.equal(sent, 1);
  await sub.deliver(new Date(now + 86400000), async () => {
    throw { statusCode: 410 };
  });
  assert.equal(sub.setting(token), undefined);
  sub.enable(token, device, "20:30");
  db.auth.logout(token);
  assert.equal(sub.setting(token), undefined);
  const session = await db.auth.login("行者", password);
  const old = db.inbox.pair();
  const pair = db.inbox.pair();
  assert.ok(!db.inbox.permits(old) && db.inbox.permits(pair));
  sub.enable(session, device, "20:30");
  await db.auth.change(session, password, "another local test passphrase");
  assert.equal(db.inbox.permits(pair), false);
  assert.equal(sub.setting(session), undefined);
});

test("离线只缓存静态快记页资源，桌面、私有接口、相邻前缀和第三方均不拦截", async () => {
  const origin = "https://example.org";
  const handlers: Record<string, (event: object) => void> = {};
  const files: string[] = [];
  const cache = {
    addAll: (paths: string[]) => files.push(...paths),
    match: (url: string) => url,
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    URL,
    self: {
      location: { origin },
      addEventListener: (key: string, fn: (event: object) => void) => {
        handlers[key] = fn;
      },
      skipWaiting() {},
    },
    caches: { open: async () => cache },
    fetch: async () => {
      throw Error("offline");
    },
  });
  let installed: Promise<void> | undefined;
  handlers.install({
    waitUntil: (p: Promise<void>) => {
      installed = p;
    },
  });
  await installed;
  assert.deepEqual(files, [
    "/mobile/offline.html",
    "/mobile/offline.js",
    "/mobile/outbox.js",
    "/mobile/icon-180.png",
  ]);
  function attempt(path: string, method = "GET", mode = "navigate") {
    let result: Promise<string> | undefined;
    handlers.fetch({
      request: { url: new URL(path, origin).href, method, mode },
      respondWith: (p: Promise<string>) => {
        result = p;
      },
    });
    return result;
  }
  for (const path of ["/app", "/app/capture", "/app/growth?test=1"])
    assert.equal(await attempt(path), "/mobile/offline.html");
  for (const path of [
    "/",
    "/apple",
    "/api/mobile",
    "/api/auth",
    "/api/state",
    "https://other.example/app",
  ])
    assert.equal(attempt(path), undefined);
  assert.equal(attempt("/app", "POST"), undefined);
  assert.equal(attempt("/app", "GET", "cors"), undefined);
});
