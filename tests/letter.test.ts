import test from "node:test";
import assert from "node:assert/strict";
import type { Note } from "../lib/state";
import type { GrowthDay } from "../lib/growth-prompt";
import { captureFrom } from "../lib/pocket";
import * as letters from "../lib/letter";

const now = new Date("2026-12-13T14:30:00Z");
const day = "2026-12-13";
const note: Note = {
  id: "abc",
  kind: "问题",
  body: "大家都说好，是确认了吗？",
  time: now.getTime() - 86400000,
  source: "小记",
  hypothesis: "分工已清楚。",
};
const task: Note = {
  ...note,
  id: "agent:test",
  checkOn: day,
  body: "看一次实际操作",
};
const entry: GrowthDay = {
  day,
  id: "growth:trip",
  goal: "提出能验证的判断",
  action: "问清分工",
  verify: "谁在哪天交付",
  understanding: "大家对分工有共识",
  reason: "会议材料",
  updatedAt: now.getTime(),
  evidence: [],
};
const review: Note = {
  id: "r1",
  kind: "复盘",
  body: "有人接手，没约时间",
  source: "手记",
  followUpId: note.id,
  time: now.getTime(),
};
test("今日只选一件事，依据每日行动、到期跟进、自己的思考、当日小练习依次决定", () => {
  assert.equal(typeof letters.todayLetter, "function");
  const daily = letters.todayLetter([note, task], now, entry);
  assert.equal(daily.id, entry.id);
  assert.equal(daily.title, entry.action);
  assert.equal(daily.verify, entry.verify);
  assert.equal(letters.todayLetter([note, task], now).id, task.id);
  assert.equal(
    letters.todayLetter([note, { ...task, checkOn: "2026-12-14" }], now).id,
    note.id,
  );
  assert.equal(
    letters.todayLetter([{ ...note, public: true }], now).kind,
    "story",
  );
  assert.equal(
    letters.todayLetter([], now, { ...entry, day: "2026-12-12" }).kind,
    "story",
  );
  assert.notEqual(
    letters.todayLetter([], now).id,
    letters.todayLetter([], new Date("2026-12-13T16:00Z")).id,
  );
});
test("同日靠岸，补充以最新记录为准，纠正不当作完成", () => {
  const done = letters.todayLetter([note, task, review], now);
  assert.equal(done.id, note.id);
  assert.equal(done.reply?.body, review.body);
  const result = { ...review, followUpId: task.id };
  assert.equal(
    letters.todayLetter([task, result, note], now).reply?.id,
    result.id,
  );
  assert.equal(
    letters.todayLetter([task, result, note], new Date("2026-12-13T16:00Z")).id,
    note.id,
  );
  const correct = { ...review, kind: "随想", followUpId: entry.id };
  assert.equal(letters.todayLetter([correct], now, entry).reply, undefined);
  assert.equal(
    letters.todayLetter(
      [review, note, { ...review, id: "new", time: now.getTime() + 1 }],
      now,
    ).reply?.id,
    "new",
  );
  assert.equal(
    letters.todayLetter([{ ...review, public: true }, note], now).reply,
    undefined,
  );
});
test("选项产生不同追问，只有确认后的个人回应可作为私密复盘，纠正保留随想语义", () => {
  const daily = letters.todayLetter([], now, entry);
  assert.equal(new Set(daily.choices.map((c) => c.prompt)).size, 3);
  assert.equal(letters.replyNote(daily, { body: "   " }), null);
  const reply = letters.replyNote(daily, {
    choice: 1,
    body: " 后来定在周五 ",
  })!;
  assert.equal(reply.followUpId, entry.id);
  assert.equal(reply.public, false);
  assert.equal(reply.kind, "复盘");
  assert.ok(reply.body.includes(daily.choices[1].label));
  assert.ok(reply.body.endsWith("后来定在周五"));
  assert.equal(captureFrom(reply)?.body, reply.body);
  assert.equal(
    letters.replyNote(daily, { correct: true, body: "我没有参会" })?.kind,
    "随想",
  );
  const practice = letters.todayLetter([], now);
  const result = letters.replyNote(practice, { choice: 0, body: "" })!;
  assert.equal(
    letters.todayLetter(
      [{ ...result, time: now.getTime(), createdAt: now.getTime() }],
      now,
    ).reply?.id,
    result.id,
  );
  assert.match(result.source, /小橘/);
  assert.equal(
    letters.replyNote(daily, { choice: 0, body: "字".repeat(12000) }),
    null,
  );
});
test("快记仅按明确线索分型，足迹只呈现时间范围内有依据的真实变化", () => {
  assert.equal(letters.guessKind("我又想催进度了。"), "节奏");
  assert.equal(letters.guessKind("用户真的用了吗？"), "问题");
  assert.equal(letters.guessKind("今天晚霞好美"), "随想");
  assert.equal(letters.guessKind("我认为先做个小样更好"), "观点");
  const past = { ...review, id: "past", time: now.getTime() - 86400000 * 20 };
  const notes = [note, past, { ...note, id: "empty", hypothesis: "想法" }];
  assert.equal(letters.trail(notes, now, 7).length, 0);
  const row = letters.trail(notes, now, 30)[0];
  assert.equal(row.before, note.hypothesis);
  assert.equal(row.after, past.body);
  assert.equal(
    letters.trail([{ ...note, public: true }, review], now, 30).length,
    0,
  );
  assert.equal(
    letters.trail([note, { ...review, public: true }], now, 30).length,
    0,
  );
  assert.equal(
    letters.trail([note, review], new Date(now.getTime() + 91 * 86400000), 90)
      .length,
    0,
  );
});

test("会前来信给一句能直接说的话，不会替换授权的每日行动", () => {
  const meeting = { ...note, body: "会上都说没问题，就算分工清楚了吗？" };
  const letter = letters.todayLetter([meeting], now);
  assert.match(letter.verify, /谁来做/);
  assert.match(letter.choices[1].label, /没定/);
  assert.match(letter.choices[1].prompt, /哪天/);
  assert.equal(letter.context, meeting.hypothesis);
  const daily = letters.todayLetter([meeting], now, entry);
  assert.equal(daily.verify, entry.verify);
  assert.equal(letters.todayLetter([note], now).verify, note.hypothesis);
  const original = { ...note, hypothesis: undefined };
  assert.equal(letters.todayLetter([original], now).study, original.body);
  assert.match(
    letters.todayLetter([{ ...original, kind: "观点" }], now).verify,
    /例子/,
  );
});

test("足迹标清原话与出处，未找到行动时不会把标题伪装成判断", () => {
  const result = {
    ...review,
    followUpId: entry.id,
    source: "每日行动 · " + day,
  };
  const missing = letters.trail([result], now, 7)[0];
  assert.equal(missing.sourceOnly, true);
  const known = letters.trail([result], now, 7, [entry])[0];
  assert.equal(known.before, entry.action);
  assert.equal(known.sourceOnly, false);
  const story = letters.todayLetter([], now);
  const stamped = { ...result, followUpId: story.id, source: story.source };
  assert.equal(letters.trail([stamped], now, 7)[0].before, story.verify);
  assert.equal(
    letters.trail([{ ...stamped, followUpId: "unknown" }], now, 7).length,
    0,
  );
});

test("学习问题保留原话，旧回信不触发结果选择，也不覆盖每日行动", () => {
  const body = "我想了解下transformer这个底层原理";
  assert.equal(letters.guessKind(body), "问题");
  const saved = { ...note, kind: "随想", hypothesis: undefined, body };
  for (const notes of [[saved], [saved, review]]) {
    const letter = letters.todayLetter(notes, now);
    assert.equal(letter.study, body);
    assert.equal(letter.choices.length, 0);
    assert.equal(letter.verify, "");
  }
  assert.equal(letters.todayLetter([saved], now, entry).study, undefined);
  assert.equal(
    letters.todayLetter([{ ...saved, public: true }], now).study,
    undefined,
  );
});
test("已存讲解和自己的理解不再作为新问题，普通提问不附练习", () => {
  const body = "什么是贝叶斯定理？";
  const question = { ...note, body, hypothesis: undefined };
  assert.equal(letters.todayLetter([question], now).study, body);
  for (const source of ["学习问答 · 测试", "我的理解 · 概率"]) {
    const saved = { ...question, kind: "随想", source };
    assert.equal(letters.todayLetter([saved], now).kind, "story");
  }
});
