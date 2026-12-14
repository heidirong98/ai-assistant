import assert from "node:assert/strict";
import test from "node:test";
import { answerBlocks, highlights } from "../lib/answer";

test("只看重点保留无强调卡片的首句，切换不改写原文和有序列表", () => {
  const content =
    "- **早上** 先去看店。再去买菜。\n- **晚上** 回家再做饭。**确认米缸还有米。**";
  const full = answerBlocks(content);
  const brief = highlights(full)?.[0];
  assert.ok(brief?.type === "points");
  assert.equal(brief.items[0].body[0].raw, "先去看店。");
  assert.equal(brief.items[1].body[0].raw, "**确认米缸还有米。**");
  assert.deepEqual(full, answerBlocks(content));
  assert.equal(
    answerBlocks("1. **早上** 备课\n2. **晚上** 复习")[0].type,
    "list",
  );
  assert.equal(highlights(answerBlocks("一条短回复。")), undefined);
});

test("中文标点紧贴正文时只强调原文标记的片段，保留数字引用", () => {
  const [p] = answerBlocks("先看**“哪条路更快？”**接着查**距离**。[3]");
  assert.ok(p.type === "paragraph");
  assert.deepEqual(
    p.tokens.map((t) => t.type),
    ["text", "strong", "text", "strong", "text"],
  );
  assert.equal(p.tokens.at(-1)?.raw, "。[3]");
});

test("旧回复并列段落可以变成要点，单个加粗词仍留在原句里", () => {
  const points = answerBlocks(
    "**到店人数。**新店开业时到访的人很多。\n\n**再访人数** 需要观察后续变化。\n\n**人数**和收入不总是成正比。",
  );
  assert.equal(points.length, 2);
  assert.ok(points[0].type === "points");
  assert.deepEqual(
    points[0].items.map((i) => i.title),
    ["到店人数。", "再访人数"],
  );
  assert.equal(points[1].type, "paragraph");
  assert.equal(answerBlocks("**只有一句话。**")[0].type, "paragraph");
});

test("只画原文中的明确顺序，保留前提、顺序和限定条件", () => {
  const [f] = answerBlocks("举个例子：**报名 → 到场 → 续费**。试用期另计。");
  assert.ok(f.type === "flow");
  assert.deepEqual(f.steps, ["报名", "到场", "续费"]);
  assert.equal(f.before[0].raw, "举个例子：");
  assert.equal(f.after[0].type, "text");
  assert.match(f.after[0].raw, /试用期另计/);
  assert.equal(answerBlocks("甲 → 乙 → 丙。")[0].type, "flow");
  for (const text of [
    "天晴，路干，开车。",
    "A → B",
    "A → → C",
    "\x60A → B → C\x60",
    "**A → B → C，条件是：晴天**",
    "x = a → b → c",
  ]) {
    assert.equal(answerBlocks(text)[0].type, "paragraph");
  }
});

test("长段按完整句子换行，代码块和表格保持各自的结构", () => {
  const source = "一次测量有误差，先观察多次结果。".repeat(18);
  const parts = answerBlocks(source);
  assert.ok(parts.length > 1);
  assert.equal(
    parts.map((t) => (t.type === "paragraph" ? t.text : "")).join(""),
    source,
  );
  const rich = answerBlocks(
    "### 实测\n\n|谁|数据|\n|--|--|\n|甲|3|\n\n- 对比\n- 复测\n\n> 结果\n\n~~~js\n**原文。**x → y → z\n~~~",
  );
  assert.deepEqual(
    rich.map((t) => t.type),
    ["heading", "table", "list", "blockquote", "code"],
  );
  assert.ok(rich[4].type === "code");
  assert.equal(rich[4].text, "**原文。**x → y → z");
});
