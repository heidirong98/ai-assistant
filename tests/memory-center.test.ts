import assert from "node:assert/strict";
import test from "node:test";
import { initial, publicProfile, valid, type State } from "../lib/state";
import { memoryView, updateMemory } from "../lib/memory-center";
import { reviewInput, parseReview } from "../lib/memory-review";
import { rankedMemories } from "../lib/discussion";
import type { GrowthView } from "../lib/growth";
const id = "00000000-0000-4000-b000-111111111111";
const growth: GrowthView = {
  goal: "分析交易",
  enabled: true,
  rev: 1,
  status: "ready",
  history: [],
  recaps: [],
  hasMore: false,
  today: {
    id: "growth:day",
    day: "2026-12-15",
    goal: "分析交易",
    action: "换个案例",
    verify: "识别使用者",
    understanding: "可能漏掉付费者",
    reason: "只提到使用者",
    evidence: [],
    updatedAt: 7,
  },
};
function sample(): State {
  return {
    ...initial,
    notes: [
      {
        id: "old",
        time: 1,
        body: "练习商业判断",
        source: "小橘记忆",
        kind: "随想",
      },
      {
        id: "other",
        time: 1,
        body: "无关私密内容",
        source: "快记",
        kind: "随想",
      },
    ],
    chat: [
      {
        question: "帮助我分析",
        by: "助手",
        answer: "旧回答",
        agent: {
          id,
          time: 1,
          calls: 1,
          steps: [],
          memory: { kind: "学习偏好", text: "先举例" },
        },
      },
    ],
  };
}
test("确认和放弃相互独立，历史不能复活已忘记的建议", () => {
  for (const action of ["accept", "dismiss"] as const) {
    const s = sample();
    assert.equal(memoryView(s, growth).pending.length, 1);
    assert.equal(
      updateMemory(s, growth, {
        action,
        id,
        kind: "学习偏好",
        text: "先听我的思路",
        rev: 0,
      }),
      200,
    );
    assert.equal(memoryView(s, growth).pending.length, 0);
    if (action === "accept") {
      assert.equal(memoryView(s, growth).saved[0].question, "帮助我分析");
      assert.equal(
        updateMemory(s, growth, { action: "forget", id, rev: 0 }),
        200,
      );
    }
    assert.equal(s.notes.length, 2);
    assert.equal(memoryView(s, growth).pending.length, 0);
    assert.equal(s.chat[0].answer, "旧回答");
    assert.ok(valid(s));
  }
});
test("旧记忆纠正、范围核对及私密隔离", () => {
  const s = sample();
  delete s.chat[0].agent!.memory;
  s.chat[0].agent!.thoughtId = "n";
  s.chat[0].answer = "建议记住：练习商业判断";
  const change = {
    action: "edit" as const,
    id: "old",
    kind: "能力练习" as const,
    text: "我会找付费人，想验证成本",
    rev: 0,
  };
  assert.equal(updateMemory(s, growth, { ...change, rev: 2 }), 409);
  assert.equal(updateMemory(s, growth, { ...change, cursor: "new" }), 409);
  assert.equal(updateMemory(s, growth, { ...change, id: "other" }), 409);
  assert.equal(updateMemory(s, growth, change), 200);
  const v = memoryView(s, growth);
  assert.equal(v.pending.length, 0);
  assert.equal(v.saved[0].corrected, true);
  assert.doesNotMatch(JSON.stringify(v), /无关私密内容|旧回答/);
  assert.equal(
    rankedMemories("订阅", s.notes)[0].note.body,
    "【能力练习】" + change.text,
  );
  assert.deepEqual(reviewInput(v, ["old"]), [
    { ref: 1, kind: change.kind, text: change.text, corrected: true },
  ]);
  for (const ids of [[], ["old", "old"], ["other"], [id]])
    assert.equal(reviewInput(v, ids), undefined);
  assert.equal(publicProfile(s).entries.length, 0);
});
test("暂时判断可纠正，保留原判断和单条最新反馈，过期判断不能修改", () => {
  const s = sample();
  const change = {
    action: "correct" as const,
    id: "growth:day",
    kind: "本人纠正" as const,
    text: "我考虑过支付方",
    rev: 0,
    judgmentTime: 7,
  };
  assert.equal(updateMemory(s, growth, { ...change, judgmentTime: 5 }), 409);
  assert.equal(updateMemory(s, growth, change), 200);
  assert.equal(
    updateMemory(s, growth, { ...change, text: "需要验证支付频率" }),
    200,
  );
  const v = memoryView(s, growth);
  assert.equal(v.saved.length, 2);
  assert.equal(v.judgments[0].text, "可能漏掉付费者");
  assert.equal(v.saved[0].text, "需要验证支付频率");
  assert.equal(
    memoryView(s, { ...growth, enabled: false }).judgments.length,
    0,
  );
  assert.ok(valid(s));
});
test("小橘核对理解必须标出本次勾选的依据", () => {
  const answer = {
    understanding: "希望先讲思路",
    uncertain: "适用于所有题目吗？",
    refs: [1],
  };
  assert.deepEqual(parseReview(JSON.stringify(answer), 1), answer);
  for (const refs of [[], [2], [1, 1], ["1"]])
    assert.throws(() => parseReview(JSON.stringify({ ...answer, refs }), 1));
});
test("忘记旧长笔记无需截断原文，同文记录只移除选中项", () => {
  const s = sample();
  const text = "旧记忆".repeat(220);
  s.notes[0].body = text;
  s.notes.push({ ...s.notes[0], id: "copy" });
  assert.equal(
    updateMemory(s, growth, {
      action: "forget",
      id: "old",
      kind: "其他",
      text,
      rev: 0,
    }),
    200,
  );
  assert.equal(memoryView(s, growth).saved[0].id, "copy");
});
