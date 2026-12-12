import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../lib/store";
import { valid } from "../lib/state";
import { role } from "../lib/guide";
test("存取和并发写保护", () => {
  const db = openStore(":memory:");
  const a = db.read();
  assert.ok(valid(a));
  assert.equal(db.write({ ...a, name: "小林" }), true);
  assert.equal(db.write({ ...a, name: "旧页" }), false);
  assert.equal(db.read().name, "小林");
  assert.equal(db.read().rev, 1);
  assert.ok(!valid({ ...a, notes: [{}] }));
  assert.ok(!valid({ ...a, pace: 3 }));
  db.close();
});
test("按问题分发角色", () => {
  assert.equal(role("酒店定价"), "酒店研究员");
  assert.equal(role("记忆偏差"), "心理学导师");
  assert.equal(role("Agent 的长期记忆"), "AI 研究员");
});
