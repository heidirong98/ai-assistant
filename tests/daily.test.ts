import test from "node:test";
import assert from "node:assert/strict";
import { dailyPlan, pickCourse } from "../lib/daily";
import { initial, valid } from "../lib/state";
import { courses } from "../lib/content";
import { openStore } from "../lib/store";

const sat = new Date(2026, 11, 12, 20);
const mon = new Date(2026, 11, 14, 20);
test("旧书房无需迁移，周末和工作日分别建议 60 和 30 分钟，手动选择只影响当天", () => {
  assert.ok(valid(initial));
  const s = { ...initial, day: "2026-12-12", pace: 0 };
  assert.equal(dailyPlan(initial, sat).minutes, 60);
  assert.equal(dailyPlan(s, sat).minutes, 10);
  assert.equal(dailyPlan(s, mon).minutes, 30);
  assert.equal(dailyPlan(s, new Date(2026, 11, 13)).minutes, 60);
});
test("选课接着未完成的练习，完成后刷新仍可复盘，明天接续", () => {
  const db = openStore(":memory:");
  try {
    const s = { ...initial, done: ["1-0"] };
    const plan = pickCourse(s, "2026-12-12", 1);
    assert.equal(plan.lesson, 1);
    assert.ok(valid({ ...s, plan }));
    db.write({ ...s, plan, done: ["1-0", "1-1"], focus: courses[1][0] });
    const today = dailyPlan(db.read(), sat);
    assert.equal(today.completed, true);
    assert.equal(today.lesson, 1);
    assert.equal(dailyPlan(db.read(), mon).lesson, 2);
    assert.equal(dailyPlan(db.read(), mon).course, 1);
  } finally {
    db.close();
  }
});
test("多个方向都有进度时能轮换，全部完成后可重温，不篡改历史", () => {
  const done = courses.flatMap((_, i) => [0, 1, 2].map((j) => i + "-" + j));
  const s = { ...initial, done };
  assert.equal(dailyPlan(s, sat).review, true);
  assert.equal(
    dailyPlan({ ...s, done: done.filter((x) => x !== "9-2") }, sat).course,
    9,
  );
  const choices = new Set(
    Array.from(
      { length: 10 },
      (_, i) => dailyPlan(initial, new Date(2026, 11, 12 + i)).course,
    ),
  );
  assert.equal(choices.size, 10);
});
test("拒绝越界、伪造及损坏的计划", () => {
  const plan = pickCourse(initial, "2026-12-12", 0);
  for (const bad of [
    null,
    {},
    { ...plan, course: courses.length },
    { ...plan, lesson: -1 },
    { ...plan, lesson: 0.5 },
    { ...plan, day: "invalid" },
  ])
    assert.equal(valid({ ...initial, plan: bad }), false);
});

test("复盘只关联今天同一节的记录，完成最后一节当天仍显示完成", () => {
  const plan = pickCourse(
    { ...initial, done: ["0-0", "0-1"] },
    "2026-12-12",
    0,
  );
  const s = { ...initial, plan, done: ["0-0", "0-1", "0-2"] };
  const today = dailyPlan(s, sat);
  assert.equal(today.review, false);
  const note = {
    id: "a",
    source: today.source,
    body: "我的解释",
    time: sat.getTime(),
    kind: "复盘",
  };
  const notes = [
    { ...note, kind: "随想" },
    { ...note, time: sat.getTime() - 86400000 },
    { ...note, source: "其他" },
    note,
  ];
  assert.equal(dailyPlan({ ...s, notes }, sat).reflection, note);
});
