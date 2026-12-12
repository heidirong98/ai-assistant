import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../lib/store";
import {
  initial,
  publicProfile,
  settled,
  SETTLE_MS,
  valid,
} from "../lib/state";
import { local, role } from "../lib/guide";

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

test("按问题与跨职能透镜分发角色", () => {
  assert.equal(role("酒店定价"), "酒店研究员");
  assert.equal(role("记忆偏差"), "心理学导师");
  assert.equal(role("Agent 的长期记忆"), "AI 研究员");
  assert.equal(role("激励与二阶效应"), "经济与史学伴读");
  assert.equal(role("用跨职能方案评审"), "跨职能参谋");
  assert.equal(role("遇到DDL总想催进度"), "心理学导师");
  const triad = local("评估新功能", 1, "", "triad");
  assert.equal(triad.by, "跨职能参谋");
  assert.match(triad.answer, /技术边界/);
  assert.match(triad.answer, /商业与二阶效应/);
});

test("公开前庭投影严格隔离私密笔记、假设复盘与私人藏书，且校验12小时沉淀期", () => {
  const t0 = 1_700_000_000_000;
  assert.equal(settled({ time: t0, createdAt: t0 }, t0 + SETTLE_MS - 1), false);
  assert.equal(settled({ time: t0, createdAt: t0 }, t0 + SETTLE_MS), true);

  const state = {
    ...initial,
    name: "子瞻",
    bio: "少言求实，外静内深。",
    themes: ["技术×产品×商业", "历史与社会经济学"],
    library: [
      {
        id: "book-1",
        title: "私密史料札记",
        tag: "历史与经济",
        desc: "仅内院可见",
        body: ["货殖列传原文"],
        ask: "利益结构是什么？",
        time: t0,
      },
    ],
    notes: [
      {
        id: "private-1",
        kind: "问题",
        title: "未公开的业务疑问",
        body: "仅存内院的敏感推演",
        hypothesis: "先验假设不可外泄",
        outcome: "失败复盘不可外泄",
        time: t0,
        source: "",
        public: false,
      },
      {
        id: "public-1",
        kind: "观点",
        title: "促销增量的衡量边界",
        domain: "技术×商业",
        takeaway: "没有自然转化基线的促销统计，都是在把存量算成功劳。",
        hypothesis: "内院私密假设草稿",
        outcome: "内院私密实验过程",
        body: "衡量任何策略改动，先拆清自然发生与新增增量。",
        time: t0 + 100,
        createdAt: t0,
        publishedAt: t0 + SETTLE_MS,
        source: "酒店商业",
        public: true,
      },
    ],
  };

  assert.ok(valid(state));
  assert.equal(
    valid({ ...state, library: [{ ...state.library[0], body: [] }] }),
    false,
  );
  assert.equal(
    valid({
      ...state,
      notes: [{ ...state.notes[0], public: "yes" as unknown as boolean }],
    }),
    false,
  );

  const pub = publicProfile(state);
  assert.equal(pub.name, "子瞻");
  assert.equal(pub.bio, "少言求实，外静内深。");
  assert.equal(pub.entries.length, 1);
  assert.equal(pub.entries[0].title, "促销增量的衡量边界");
  assert.match(pub.entries[0].takeaway, /自然转化基线/);
  const dumped = JSON.stringify(pub);
  assert.doesNotMatch(
    dumped,
    /仅存内院|不可外泄|内院私密|私密史料札记|货殖列传/,
  );
});
