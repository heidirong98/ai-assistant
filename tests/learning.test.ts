import { test } from "node:test";
import assert from "node:assert/strict";
import {
  begin,
  checkpoints,
  recommend,
  reviewIndex,
  updatePlan,
  validPlan,
  type Lesson,
} from "../lib/learning";
import { parseLesson, tutorPrompt } from "../lib/tutor-prompt";
import { captureFrom } from "../lib/pocket";
import { initial, publicProfile, valid, type Note } from "../lib/state";
import { openStore } from "../lib/store";
import { todayLetter, trail } from "../lib/letter";

const start = "2026-12-31";
const profile = {
  goal: "向第一次做项目的同事解释",
  level: "懂一点",
  minutes: 10,
};
const lesson: Lesson = {
  answer: "从一轮实验开始。",
  quiz: "如何选取对照？",
  path: [
    { title: "识别变量", aim: "找出发生变化的因素" },
    { title: "安排对照", aim: "说明其他因素如何保持一致" },
    { title: "解释结果", aim: "指出结论的适用范围" },
  ],
};
const plan = begin("有人说转化变好就一定是新文案的功劳", profile, lesson)!;
const grade = (value: "retry" | "partial" | "applied"): Lesson => ({
  answer: "针对回答的解释",
  quiz: "换个项目再试一次",
  assessment: { grade: value, evidence: "你提到了分组" },
});
const note: Note = {
  id: crypto.randomUUID(),
  time: Date.parse(start),
  body: "一段学习问答",
  kind: "随想",
  source: "学习问答 · 测试",
  study: plan,
  public: false,
};

test("学习步骤来自模型，缺失路径不伪造通用步骤，也不把追问当作通过", () => {
  assert.equal(validPlan(plan), true);
  assert.deepEqual(plan.profile, profile);
  assert.equal(plan.steps[1].title, lesson.path![1].title);
  assert.equal(recommend(plan, start).mode, "quiz");
  assert.equal(begin("问", profile, parseLesson("普通文本", "ask")), undefined);
  assert.throws(() => parseLesson('{"answer":"坏数据"', "plan"));
  assert.equal(
    parseLesson(
      JSON.stringify({ ...lesson, path: [lesson.path![0], lesson.path![0]] }),
      "plan",
    ).incomplete,
    true,
  );
  const forged = parseLesson(JSON.stringify(grade("applied")), "follow");
  assert.equal(forged.assessment, undefined);
  assert.equal(
    updatePlan(plan, 0, "follow", grade("applied"), start).steps[0].grade,
    "unseen",
  );
  assert.equal(
    updatePlan(
      plan,
      0,
      "grade",
      parseLesson(JSON.stringify({ answer: "很好", quiz: "试试" }), "grade"),
      start,
    ),
    plan,
  );
  assert.match(tutorPrompt("grade"), /本次作答/);
  assert.match(tutorPrompt("simplify"), /卡|基础/);
});
test("同一道题未懂补基础、部分理解再练、独立应用进下一步，复习跨年按北京时间", () => {
  const retry = updatePlan(plan, 0, "grade", grade("retry"), start);
  assert.equal(retry.steps[0].due, "2027-01-01");
  assert.deepEqual(recommend(retry, start), { index: 0, mode: "simplify" });
  const remedial = updatePlan(retry, 0, "simplify", lesson, start);
  assert.equal(remedial.steps[0].grade, "retry");
  assert.equal(recommend(remedial, start).mode, "quiz");
  const partial = updatePlan(plan, 0, "grade", grade("partial"), start);
  assert.equal(partial.steps[0].due, "2027-01-02");
  assert.deepEqual(recommend(partial, start), { index: 0, mode: "quiz" });
  const passed = updatePlan(plan, 0, "grade", grade("applied"), start);
  assert.deepEqual(recommend(passed, start), { index: 1, mode: "teach" });
  assert.equal(passed.steps[0].due, "2027-01-04");
  const second = updatePlan(
    passed,
    1,
    "teach",
    { answer: "做一次实验", quiz: "举例" },
    "2027-01-03",
  );
  assert.equal(second.current, 1);
  assert.equal(second.steps[0].grade, "applied");
  assert.deepEqual(recommend(second, "2027-01-04"), {
    index: 0,
    mode: "review",
  });
  const reviewed = updatePlan(
    second,
    0,
    "grade",
    grade("applied"),
    "2027-01-04",
  );
  assert.equal(reviewed.steps[0].due, "2027-01-11");
  const last = updatePlan(reviewed, 0, "grade", grade("applied"), "2027-01-11");
  assert.equal(last.steps[0].due, "2027-01-25");
  const again = updatePlan(last, 0, "grade", grade("retry"), "2027-01-25");
  assert.equal(again.steps[0].passes, 0);
  assert.equal(again.steps[0].due, "2027-01-26");
  assert.equal(plan.steps[0].grade, "unseen");
});
test("已保存的各题独立安排，最新进度替代旧建议，不被当成来信或实践结果", () => {
  const difficult = {
    ...note,
    study: updatePlan(plan, 0, "grade", grade("retry"), start),
  };
  const newTopic = {
    ...note,
    time: note.time + 1,
    id: crypto.randomUUID(),
    study: { ...plan, id: crypto.randomUUID(), topic: "另一件事" },
  };
  const day = "2027-01-01";
  assert.equal(checkpoints([difficult, newTopic], day)[0].id, note.id);
  const improved = {
    ...difficult,
    study: updatePlan(difficult.study, 0, "grade", grade("applied"), day),
    id: crypto.randomUUID(),
    time: note.time + 86400000,
  };
  const notes = [newTopic, difficult, improved];
  assert.equal(checkpoints(notes, day).length, 2);
  assert.equal(reviewIndex(checkpoints(notes, day)[0].study, day), -1);
  assert.equal(todayLetter(notes, new Date(day)).kind, "story");
  assert.equal(trail(notes, new Date(day), 7).length, 0);
});
test("手机增量保存、重复提交、跨端冲突和公开隔离", (t) => {
  const db = openStore(":memory:");
  t.after(() => db.close());
  const captured = captureFrom(note, note.time)!;
  assert.deepEqual(captured.study, plan);
  assert.equal(db.inbox.append(captured), "created");
  assert.equal(db.inbox.append(captured), "duplicate");
  assert.equal(
    db.inbox.append({ ...captured, study: { ...plan, topic: "换题" } }),
    "conflict",
  );
  const before = db.read();
  assert.equal(valid(before), true);
  assert.equal(db.write(before), true);
  assert.equal(db.write(before), false);
  assert.equal(db.read().notes[0].study?.profile.goal, profile.goal);
  assert.doesNotMatch(
    JSON.stringify(publicProfile(db.read())),
    /一段学习问答|做项目/,
  );
  assert.equal(
    valid({ ...initial, notes: [{ ...note, public: true }] }),
    false,
  );
  for (const study of [
    null,
    {},
    { ...plan, current: 8 },
    { ...plan, steps: [null, null] },
    { ...plan, profile: { ...profile, minutes: 31 } },
    { ...plan, topic: "字".repeat(2001) },
  ]) {
    assert.equal(captureFrom({ ...note, study }, note.time), null);
    assert.equal(valid({ ...initial, notes: [{ ...note, study }] }), false);
  }
});
