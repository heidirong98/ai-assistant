import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { openStore } from "../lib/store";
import { publicProfile, valid } from "../lib/state";
import { parseReflections, identity } from "../lib/reflections.mjs";
import { reflectionNote } from "../lib/reflection-import";
import { coaching, dailyFocus, historyFor, practiceFor } from "../lib/coach";

const now = new Date("2026-12-12T21:00:00+08:00");
const sample = `# 飞象日总结
## 2026-12-11
- [知行] 做得好：先约好同步时间，再等同事回信。
## 2026-12-12
- [知行] 困境：我又想催进度
- [知行] 困境：我又想催进度
- [知行] 做得好：找了一家酒店观察实际使用情况
- [知行] 待改进：下次核对补贴成本
私密业务原文
~~~
- [知行] 困境：示例
~~~
`;
const parse = (text: string, file = "") =>
  parseReflections(text, file, "2026-12-12");
const rows = parse(sample).rows;
const notes = rows.map((row) => reflectionNote(row, now.getTime())!);

test("飞象和其他软件的日总结按日期、类别、内容去重，只选标记行", () => {
  assert.deepEqual(
    rows.map((row) => row.signal),
    ["做得好", "困境", "做得好", "待改进"],
  );
  assert.equal(rows[0].day, "2026-12-11");
  assert.equal(rows[3].day, "2026-12-12");
  assert.doesNotMatch(JSON.stringify(rows), /私密业务原文|示例/);
  const a = parse("- [知行] 有什么证据？", "2026-12-12.txt").rows[0];
  const b = parse("## 2026/12/12\r\n• [知行] 疑问：有什么证据？").rows[0];
  assert.equal(identity(a), identity(b));
  assert.notEqual(identity(a), identity({ ...a, day: "2026-12-11" }));
  assert.notEqual(identity(a), identity({ ...a, signal: "待改进" }));
  assert.equal(
    parse("## 2026-02-30\n- [知行] 无效\n## 2026-12-13\n- [知行] 未来").skipped,
    2,
  );
  assert.equal(parse("- [知行] " + "长".repeat(601)).skipped, 1);
  assert.throws(() => parse("a\u0000b"));
  for (const bad of [
    { signal: "外发" },
    { body: "" },
    { body: "A\nB" },
    { day: "2026-13-01" },
    { day: "2026-12-13" },
    { body: "字".repeat(601) },
  ])
    assert.equal(reflectionNote({ ...a, ...bad }, now.getTime()), null);
});
test("移动导入、Mac 追加共用指纹，批次冲突不写入半份数据，历史记录保留", (t) => {
  const db = openStore(":memory:");
  t.after(() => db.close());
  const raw = "兼容旧摘要";
  const id = createHash("sha256").update(raw).digest("hex");
  db.inbox.append({
    id,
    time: now.getTime(),
    body: raw,
    source: "Mac · 自选摘要",
    kind: "问题",
  });
  assert.equal(
    db.inbox.append(
      reflectionNote({ day: "", body: raw, signal: "困境" }, now.getTime())!,
    ),
    "duplicate",
  );
  assert.equal(db.inbox.importRows([notes[0], { ...notes[1], id }]), null);
  assert.equal(db.read().notes.length, 1);
  assert.deepEqual(db.inbox.importRows(notes), { created: 4, duplicates: 0 });
  const state = db.read();
  assert.ok(valid(state));
  assert.equal(publicProfile(state).entries.length, 0);
  assert.ok(db.write(state));
  assert.deepEqual(db.inbox.importRows(notes), { created: 0, duplicates: 4 });
  assert.equal(db.read().notes.length, 5);
});

test("教练找得到过去的有效做法，不把导入次数当作天数，也不对公开内容做推断", () => {
  const prompts = coaching([...notes, { ...notes[1], public: true }]);
  assert.equal(prompts.length, 4);
  assert.match(prompts[0].title, /做对/);
  assert.equal(prompts[3].practice.label, "商业判断");
  const more = { ...notes[1], id: "other", body: "想催进度" };
  const history = historyFor(
    [
      ...notes,
      more,
      { ...more, id: "old", time: now.getTime() - 15 * 86400000 },
    ],
    prompts[1],
    now,
  );
  assert.equal(history.days, 2);
  assert.equal(history.timeline.length, 14);
  assert.equal(history.timeline[0].day, "2026-11-29");
  assert.deepEqual(
    history.timeline.filter((t) => t.marked).map((t) => t.day),
    ["2026-12-11", "2026-12-12"],
  );
  assert.equal(history.experience.body, notes[0].body);
  const review = {
    ...more,
    kind: "复盘",
    id: "r",
    followUpId: more.id,
    body: "提前沟通，赶上了交付。",
  };
  assert.equal(
    historyFor([...notes, more, review], prompts[1], now).experience.body,
    review.body,
  );
  assert.equal(
    practiceFor({ ...more, body: "怎样重现接口故障" }).label,
    "技术验证",
  );
  assert.equal(coaching([more, review]).length, 0);
  assert.equal(
    coaching(Array.from({ length: 8 }, (_, i) => ({ ...more, id: String(i) })))
      .length,
    8,
  );
});

test("近两周的刻度以北京时间为准，排除公开、超期、其他视角和未来的记录", () => {
  const make = (day: string, id: string) => ({
    ...notes[1],
    id,
    source: "每日回顾 · " + day,
  });
  const records = [
    make("2026-11-29", "old"),
    make("2026-11-30", "first"),
    { ...make("2026-12-01", "public"), public: true },
    { ...make("2026-12-02", "other"), body: "同步接口故障排查" },
    make("2026-12-14", "later"),
    notes[1],
  ];
  const history = historyFor(
    records,
    coaching([notes[1]])[0],
    new Date("2026-12-12T16:01:00Z"),
  );
  assert.deepEqual(history.timeline[0], { day: "2026-11-30", marked: true });
  assert.deepEqual(history.timeline.at(-1), {
    day: "2026-12-13",
    marked: false,
  });
  assert.equal(history.days, 2);
  assert.deepEqual(
    history.recent.map((n) => n.id),
    ["first", notes[1].id],
  );
});

test("成长与今日优先回看已有判断，其次是最近一天的困境", () => {
  const ordered = [notes[2], notes[3], notes[0], notes[1]];
  assert.equal(dailyFocus(ordered, now).active?.note.id, notes[1].id);
  const saved = { ...notes[0], hypothesis: "约好时间后等对方回信" };
  assert.equal(
    dailyFocus([...ordered.slice(0, 2), notes[1], saved], now).active?.note.id,
    saved.id,
  );
  assert.equal(dailyFocus([{ ...saved, public: true }], now).active, undefined);
  assert.equal(dailyFocus([], now).active, undefined);
});

test("当天关联复盘后停在最新收获，保留其他练习，北京时间次日恢复", () => {
  const review = {
    id: "review",
    kind: "复盘",
    source: "回看",
    body: "提前同步后没有延误",
    time: now.getTime(),
    followUpId: notes[1].id,
  };
  const later = {
    ...review,
    id: "later",
    followUpId: notes[2].id,
    time: now.getTime() + 1,
  };
  const focus = dailyFocus([...notes, review, later], now);
  assert.equal(focus.completed?.id, later.id);
  assert.equal(focus.active, undefined);
  assert.equal(focus.prompts.length, 2);
  const tomorrow = dailyFocus(
    [...notes, review, later],
    new Date("2026-12-12T16:00:00Z"),
  );
  assert.equal(tomorrow.completed, undefined);
  assert.equal(tomorrow.active?.note.id, notes[3].id);
  for (const other of [
    { ...review, public: true },
    { ...review, followUpId: undefined },
    { ...review, body: "  " },
    { ...review, followUpId: "missing" },
  ]) {
    const resumed = dailyFocus([other, ...notes], now);
    assert.equal(resumed.completed, undefined);
    assert.equal(resumed.active?.note.id, notes[1].id);
  }
});
