import test from "node:test";
import assert from "node:assert/strict";
import { articles, courses } from "../lib/content";
import { initial, type State } from "../lib/state";
import { retrieve, promptSources, searchEvidence } from "../lib/knowledge";

const book: State = {
  ...initial,
  name: "不该作为材料的称呼",
  bio: "不该作为材料的名片",
  notes: [
    {
      id: "result",
      kind: "复盘",
      body: "没有对照组，可能是自然订单",
      source: "随身快记",
      time: 40,
      followUpId: "test",
    },
    {
      id: "test",
      kind: "问题",
      body: "怎么知道新功能有效",
      hypothesis: "提高本周转化",
      source: "定价手记",
      time: 39,
    },
    ...Array.from({ length: 50 }, (_, i) => ({
      id: "unrelated" + i,
      kind: "诗文",
      body: "晴日与白鹭",
      source: "湖边",
      time: 30 - i,
    })),
    {
      id: "old",
      kind: "观点",
      body: "历史样本".repeat(1300) + "折扣导致补贴虚增",
      source: "每日回顾 · 2026-01-01",
      time: 1,
      outcome: "这笔订单原来就有",
      takeaway: "扣掉自然订单和补贴",
      signal: "待改进",
    },
  ],
  library: [
    {
      id: "private",
      title: "定价手记",
      tag: "商业",
      desc: "样本",
      body: ["材料".repeat(1400), "折扣测试必须考虑补贴"],
      ask: "如何对账？",
      time: 9,
    },
  ],
  read: [articles[1].title],
  stars: [articles[1].title],
  done: ["3-2"],
  chat: [
    {
      question: "怎样核算补贴？",
      answer: "分渠道对比自然订单",
      by: "上次的助手",
    },
  ],
};

test("助手检索优先展示原始记录，不把本机摘录再次当作新证据", () => {
  const state: State = {
    ...book,
    chat: [
      {
        question: "自然订单",
        answer: "本机检索的摘录",
        by: "本机检索",
        agent: {
          id: "f5e01d29-e288-4031-aca7-15f21b5164f5",
          calls: 0,
          steps: [],
          time: 20,
        },
      },
      ...Array.from({ length: 20 }, (_, i) => ({
        question: "自然订单",
        answer: "旧回答 " + i,
        by: "助手",
      })),
    ],
  };
  const hits = searchEvidence(state, "自然订单");
  assert.equal(hits[0].kind, "复盘");
  assert.ok(hits.some((item) => item.kind === "推演"));
  assert.doesNotMatch(JSON.stringify(hits), /本机检索的摘录/);
  assert.deepEqual(searchEvidence(state, "xyzzy"), []);
});

test("从全库找出久远的反例、关联复盘、私人藏书、内置选读、练习和推演", () => {
  const hits = retrieve(book, "酒店折扣与补贴是否带来新增订单？");
  const text = JSON.stringify(promptSources(hits));
  assert.match(text, /扣掉自然订单和补贴/);
  assert.match(text, /折扣导致补贴虚增/);
  assert.match(text, /提高本周转化/);
  assert.match(text, /没有对照组/);
  assert.match(text, /折扣测试必须考虑补贴/);
  assert.ok(text.includes(articles[1].title));
  assert.match(text, /已读.*收藏/);
  assert.ok(text.includes(courses[3][5]));
  assert.match(text, /已完成/);
  assert.match(text, /怎样核算补贴/);
  assert.match(text, /分渠道对比自然订单/);
  assert.doesNotMatch(
    text,
    /不该作为材料|unrelated|followUpId|"rev"|inboxCursor/,
  );
  assert.ok(hits.length <= 16 && text.length < 14000);
  assert.equal(new Set(hits.map((h) => h.id)).size, hits.length);
});
test("优先提供指定反馈、关联原问题和阅读出处，随源材料删除而移除", () => {
  const hits = retrieve(book, "白鹭", ["note:result"]);
  assert.equal(hits[0]?.id, "note:result");
  assert.ok(hits.some((h) => h.id === "note:test"));
  assert.ok(hits.some((h) => h.id === "book:private"));
  const next = retrieve({ ...book, notes: book.notes.slice(1) }, "白鹭", [
    "note:result",
  ]);
  assert.ok(!next.some((h) => h.id === "note:result"));
});
test("召回按段截取且有总量上限，不因长问题、海量藏书或空白工作区失效", () => {
  const many = Array.from({ length: 100 }, (_, i) => ({
    ...book.library![0],
    id: String(i),
    body: ["无关".repeat(1300), "先算预订的机会成本"],
  }));
  const hits = retrieve(
    { ...book, library: many },
    "机会成本" + "x".repeat(1900),
  );
  assert.ok(
    hits.some(
      (h) => h.kind === "藏书" && h.excerpt.includes("先算预订的机会成本"),
    ),
  );
  assert.ok(
    hits.length <= 16 && JSON.stringify(promptSources(hits)).length < 14000,
  );
  const empty = retrieve(initial, "怎样建立 Agent 评测？");
  assert.ok(empty.some((h) => h.title.includes("建立评测")));
  assert.ok(empty.every((h) => ["短读", "练习"].includes(h.kind)));
});

test("无关的旧推演和私人藏书不会仅因类别不同被发送，关联原文仍能召回", () => {
  const s = {
    ...book,
    notes: book.notes.filter((n) => n.kind === "诗文"),
    library: [{ ...book.library![0], time: 1 }],
  };
  const hits = retrieve(s, "晴日与白鹭");
  assert.ok(hits.some((d) => d.kind === "思考"));
  assert.ok(hits.every((d) => !["藏书", "推演"].includes(d.kind)));
  const linked = retrieve(
    { ...s, notes: [...s.notes, book.notes[1]] },
    "晴日与白鹭",
    ["note:test"],
  );
  assert.ok(linked.some((d) => d.id === "book:private"));
});
