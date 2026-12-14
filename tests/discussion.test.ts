import test from "node:test";
import assert from "node:assert/strict";
import {
  discussionInput,
  threadContext,
  discussionTurn,
  noteArticle,
  relatedThought,
} from "../lib/discussion";
import { articles } from "../lib/content";
test("阅读和提问时提示相关思考，排除原条目和常用词", () => {
  const n = {
    id: "one",
    time: 1,
    source: "社区养老",
    kind: "问题",
    body: "我觉得托育服务以后会怎样？",
  };
  assert.equal(relatedThought("养老与托育如何结合？", [n])?.note.id, "one");
  assert.equal(relatedThought("养老与托育如何结合？", [n], "one"), undefined);
  assert.equal(relatedThought("我觉得以后可能需要讨论", [n]), undefined);
});

const note = {
  id: "first",
  time: 2,
  kind: "随想",
  body: "为什么要先选解法？",
  source: "Choosing a method",
};
const article = {
  ...articles[0],
  title: note.source,
  zh: { title: "选解法", summary: "先分析约束条件。" },
  body: ["Consider the constraints."],
};
test("随想以笔记原话开始讨论，按原题找中文摘译，缺失或重名不猜测", () => {
  assert.equal(noteArticle(note, [articles[0], article]), article);
  assert.equal(noteArticle(note, [articles[0]]), undefined);
  assert.equal(noteArticle(note, [article, { ...article }]), undefined);
  const input = discussionInput(note, "  ", article);
  assert.equal(input.q, note.body);
  assert.equal(input.topic, article.zh.title);
  assert.match(input.material, /先分析约束条件/);
  assert.match(input.material, /Consider the constraints/);
  const next = discussionInput(note, " 举个例子？ ");
  assert.equal(next.q, "举个例子？");
  assert.doesNotMatch(next.material, /Consider the constraints/);
});
test("长思考和长文章都留住首尾，连同选中的记忆不超过 8000 字", () => {
  const input = discussionInput(
    { ...note, body: "开头" + "甲".repeat(11000) + "笔记末尾" },
    "",
    { ...article, body: ["引文" + "乙".repeat(11000) + "文末"] },
    { ...note, body: "丙".repeat(600) },
  );
  assert.ok(input.q.length <= 2000 && input.material.length <= 8000);
  for (const part of ["开头", "笔记末尾", "引文", "文末", "丙".repeat(600)])
    assert.ok(input.material.includes(part));
});
test("旧版提问、修改前的回答和别的笔记不出现在当前讨论", () => {
  const m = {
    question: "问题",
    answer: "答复",
    by: "小橘",
    agent: { time: 3, id: "m", thoughtId: note.id, calls: 1, steps: [] },
  };
  const old = [
    m,
    { ...m, agent: { ...m.agent, thoughtTime: 1 } },
    { ...m, agent: { ...m.agent, thoughtId: "second", thoughtTime: 2 } },
  ];
  assert.equal(discussionTurn(note, old), undefined);
  const latest = { ...m, agent: { ...m.agent, thoughtTime: note.time } };
  assert.equal(discussionTurn(note, [...old, latest]), latest);
});

test("长对话压缩前文，隔离断链和循环", () => {
  const history = Array.from({ length: 20 }, (_, i) => ({
    question: "问题" + i,
    answer: "甲".repeat(5000) + "尾",
    by: "小橘",
    agent: {
      id: String(i),
      parent: String(i - 1),
      time: i,
      thoughtId: "a",
      thoughtTime: 1,
      calls: 1,
      steps: [],
    },
  }));
  const turns = threadContext(history.at(-1), history);
  assert.equal(turns.length, 16);
  assert.equal(turns[0].question, "问题4");
  assert.equal(turns.filter((t) => t.answer).length, 6);
  assert.ok(turns.at(-1)!.answer!.endsWith("尾"));
  history[18].agent.thoughtTime = 2;
  assert.equal(threadContext(history.at(-1), history).length, 1);
  history[19].agent.parent = "19";
  assert.equal(threadContext(history.at(-1), history).length, 1);
});
