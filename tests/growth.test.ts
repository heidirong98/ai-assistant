import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openStore } from "../lib/store";
import { modelStore, type complete } from "../lib/model";
import { publicProfile } from "../lib/state";
import { agentTools } from "../lib/agent-tools";
import { growthPrompt } from "../lib/growth-prompt";

const goal = "在定价项目里分清自然订单和真实增量";
const plan = {
  understanding: "现有材料只说明你在比较转化，增量仍待验证",
  reason: "产品假设需要和定价练习中的基线对照",
  action: "从两组相近订单中标出自然预订",
  verify: "明天能否指出一笔不会带来额外收入的订单",
  evidence: [1, 2],
};
function setup(t: TestContext, start = "2026-12-13T15:55:00Z") {
  const dir = mkdtempSync(join(tmpdir(), "zhixing-growth-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let time = Date.parse(start);
  const file = join(dir, "growth.db");
  const connect = () => {
    const db = openStore(file, () => time);
    t.after(() => db.close());
    return db;
  };
  const db = connect();
  const models = modelStore(join(dir, "model.json"), {});
  const active = models.update({
    action: "save",
    version: "none",
    model: "demo",
    baseUrl: "https://example.com/v1",
    key: "private-test-credential",
  });
  const consent = {
    action: "enable",
    rev: 0,
    modelVersion: active.version,
    consent: true,
    goal,
  };
  const input = {
    ...db.read(),
    name: "不会发送的名字",
    notes: [
      {
        id: "initial",
        kind: "问题",
        source: "工作",
        time,
        body: "折扣提高了转化吗？",
        hypothesis: "订单数会增加",
      },
    ],
  };
  assert.ok(db.write(input));
  const calls: string[] = [];
  const generate: typeof complete = async (_, messages) => {
    calls.push(messages.map((m) => m.content).join("\n"));
    return JSON.stringify(plan);
  };
  const feedback = (id: string, body: string, kind = "复盘") => {
    assert.equal(
      db.inbox.append({
        id: "entry-" + time++,
        kind,
        source: "每日行动",
        followUpId: id,
        body,
        time,
      }),
      "created",
    );
  };
  return {
    db,
    file,
    connect,
    models,
    consent,
    generate,
    calls,
    feedback,
    advance: (ms: number) => (time += ms),
  };
}

test("首次生成把多方向目标作为私密材料，只按当天节奏选一个可验证的小尝试", (t) => {
  const { db } = setup(t);
  const day = "2026-12-13";
  const state = { ...db.read(), notes: [], pace: 0, day };
  const directions =
    "多观察身边的植物。\n\n练习讲好一个故事。\n\n周末试着画画。";
  for (const [date, minutes] of [
    [day, 10],
    ["2026-12-14", undefined],
  ] as const) {
    const [rules, data] = growthPrompt(state, directions, date, []).messages;
    assert.equal(rules.role, "system");
    assert.doesNotMatch(rules.content, /植物|画画/);
    assert.match(rules.content, /minutes/);
    assert.match(rules.content, /未提供.*10 分钟/);
    assert.match(rules.content, /不.*编造个人经历/);
    const input = JSON.parse(data.content);
    assert.equal(input.goal, directions);
    assert.equal(input.minutes, minutes);
    assert.ok(input.sources.length >= 2);
    assert.equal(input.prior, undefined);
  }
});

test("默认不调用模型；仅接受绑定目标和模型的单独授权，不能通过工作区或旧页面开启", async (t) => {
  const { db, models, consent, calls, generate } = setup(t);
  assert.ok(db.growth);
  const g = db.growth;
  assert.equal(g.view(models).enabled, false);
  for (const edit of [
    { consent: false },
    { modelVersion: "stale" },
    { goal: " " },
    { rev: 1 },
    { goal: "x".repeat(501) },
  ]) {
    assert.throws(() => g.configure({ ...consent, ...edit }, models));
  }
  await g.run(models, generate);
  assert.equal(calls.length, 0);
  g.configure(consent, models);
  assert.equal(g.view(models).status, "pending");
  assert.throws(() => g.configure(consent, models));
  assert.doesNotMatch(JSON.stringify(db.read()), /在定价项目里|private-test/);
  assert.doesNotMatch(
    JSON.stringify(publicProfile(db.read())),
    /在定价项目里|private-test/,
  );
});
test("并发和重启不重复生成，跨北京零点等到早上七点再使用上次经验", async (t) => {
  const { db, models, consent, generate, calls, connect, advance, feedback } =
    setup(t);
  assert.ok(db.growth);
  db.growth.configure(consent, models);
  const peer = connect().growth;
  await Promise.all([
    db.growth.run(models, generate),
    peer.run(models, generate),
  ]);
  await connect().growth.run(models, generate);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /真实增量/);
  assert.match(calls[0], /订单数会增加/);
  assert.doesNotMatch(calls[0], /不会发送的名字|private-test-credential/);
  const before = peer.view(models).today!;
  assert.equal(before.day, "2026-12-13");
  assert.equal(before.action, plan.action);
  assert.equal(before.evidence.length, 2);
  assert.equal(db.read().rev, 1);
  feedback(before.id, "对照组也有八笔自然预订");
  assert.equal(peer.view(models).status, "pending");
  await peer.run(models, async (c, m) => {
    await generate(c, m);
    return (
      "```json\n" +
      JSON.stringify({
        ...plan,
        action: "不应追加的行动",
        verify: "不应修改的判据",
        understanding: "学会主动找基线了",
      }) +
      "\n```"
    );
  });
  assert.equal(calls.length, 2);
  assert.match(calls[1], /对照组也有八笔/);
  assert.ok(calls[1].includes(plan.understanding));
  const updated = peer.view(models).today!;
  assert.equal(updated.id, before.id);
  assert.equal(updated.action, before.action);
  assert.equal(updated.verify, before.verify);
  assert.equal(updated.previous, plan.understanding);
  assert.equal(updated.understanding, "学会主动找基线了");
  assert.equal(updated.applied, "复盘");
  assert.match(updated.evidence[0].excerpt, /对照组也有八笔/);
  const s = db.read();
  assert.ok(db.write(s)); // move inbox into the snapshot, no new evidence
  await peer.run(models, generate);
  assert.equal(calls.length, 2);
  advance(6 * 60 * 1000);
  await peer.run(models, generate);
  assert.equal(calls.length, 2);
  assert.equal(peer.view(models).status, "scheduled");
  assert.equal(peer.view(models).today, undefined);
  advance(6 * 3600000 + 58 * 60000);
  await connect().growth.run(models, generate);
  assert.equal(calls.length, 2);
  advance(60000);
  await Promise.all([
    peer.run(models, generate),
    db.growth.run(models, generate),
  ]);
  assert.equal(calls.length, 3);
  assert.match(calls[2], /学会主动找基线了/);
  assert.match(calls[2], /对照组也有八笔/);
  const after = peer.view(models);
  assert.equal(after.today?.day, "2026-12-14");
  assert.equal(after.history.length, 1);
  assert.equal(after.today?.applied, undefined);
  assert.equal(after.today?.previous, "学会主动找基线了");
  assert.notEqual(after.today?.id, before.id);
});
test("助手跟进的实测结果连同原行动和判据进入成长复盘，保留今日行动", async (t) => {
  const { db, models, consent, generate, calls, feedback, advance } = setup(t);
  const id = "agent:6042cdee-54f8-4100-84be-d176f7130c20";
  const action = "选两家相邻门店核实新增订单";
  const verify = "两家都要报告取消后的净值";
  db.inbox.append({
    id,
    kind: "问题",
    body: action,
    hypothesis: verify,
    source: "助手跟进",
    public: false,
    time: Date.parse("2026-12-12T16:00:00Z"),
    checkOn: "2026-12-14",
  });
  db.growth.configure(consent, models);
  await db.growth.run(models, generate);
  feedback("other", "整理门店名单", "随想");
  await db.growth.run(models, generate);
  assert.equal(calls.length, 1);
  feedback(id, "两店扣去取消后各只多一单");
  await db.growth.run(models, generate);
  assert.equal(calls.length, 2);
  const updated = db.growth.view(models).today!;
  assert.equal(updated.applied, "复盘");
  assert.equal(updated.action, plan.action);
  assert.match(updated.evidence[0].excerpt, /扣去取消/);
  const data = JSON.parse(calls[1].split("\n").at(-1)!);
  assert.deepEqual(data.practice, [
    { kind: "跟进结果", day: "2026-12-13", action, verify, ref: 1 },
  ]);
  advance(8 * 3600000);
  await db.growth.run(models, generate);
  assert.match(calls[2], /扣去取消/);
});
test("伪造来源、无依据的回答和非 JSON 不写入判断，不循环扣费，可主动重试", async (t) => {
  const { db, models, consent, generate } = setup(t);
  assert.ok(db.growth);
  const g = db.growth;
  g.configure(consent, models);
  let errors = 0;
  for (const bad of [
    "secret-response",
    JSON.stringify({ ...plan, evidence: [1, 500] }),
    JSON.stringify({ ...plan, evidence: [2, 2] }),
    JSON.stringify({ ...plan, action: "" }),
  ]) {
    await g.run(models, async () => {
      errors++;
      return bad;
    });
    const view = g.view(models);
    assert.equal(view.status, "error");
    assert.equal(view.today, undefined);
    assert.doesNotMatch(JSON.stringify(view), /secret-response/);
    await g.run(models, generate);
    assert.equal(g.view(models).status, "error");
    g.configure({ ...consent, rev: view.rev, action: "retry" }, models);
  }
  assert.equal(errors, 4);
  await g.run(models, generate);
  assert.equal(g.view(models).status, "ready");
});
test("切换模型、暂停、忘记成长记录以及迟到的回答均不会恢复旧授权", async (t) => {
  const { db, models, consent, generate, calls } = setup(t);
  assert.ok(db.growth);
  const g = db.growth;
  g.configure(consent, models);
  await g.run(models, async (c, m) => {
    g.configure({ action: "pause", rev: g.view(models).rev }, models);
    return generate(c, m);
  });
  assert.equal(g.view(models).today, undefined);
  assert.equal(g.view(models).enabled, false);
  g.configure({ ...consent, rev: g.view(models).rev }, models);
  await g.run(models, generate);
  const next = models.update({
    action: "save",
    version: consent.modelVersion,
    baseUrl: "https://else.example/v1",
    model: "other",
    key: "another-test-key",
  });
  assert.equal(g.view(models).enabled, false);
  await g.run(models, generate);
  assert.equal(calls.length, 2);
  assert.throws(() =>
    g.configure({ ...consent, rev: g.view(models).rev }, models),
  );
  g.configure(
    { action: "reset", rev: g.view(models).rev, modelVersion: next.version },
    models,
  );
  assert.equal(g.view(models).goal, "");
  assert.equal(g.view(models).today, undefined);
  assert.equal(db.read().notes.length, 1);
});

test("普通新材料只积累，结果或纠正当天最多复核两次，超过额度顺延", async (t) => {
  const { db, models, consent, generate, calls, feedback, advance } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  await g.run(models, generate);
  const entry = g.view(models).today!;
  for (const item of ["周末客群变了", "同期成本也变了"]) {
    feedback("other", item);
    await g.run(models, generate);
  }
  assert.equal(calls.length, 1);
  assert.equal(g.view(models).status, "ready");
  for (const item of [
    "这不是我定的价格",
    "我的假设是扣除补贴后有增量",
    "再换一个对照",
  ]) {
    feedback(entry.id, item, "随想");
    await g.run(models, generate);
  }
  assert.equal(calls.length, 3);
  assert.equal(g.view(models).status, "tomorrow");
  assert.equal(g.view(models).today?.applied, "纠正");
  advance(86400000);
  await g.run(models, generate);
  assert.equal(calls.length, 4);
  assert.match(calls.at(-1)!, /再换一个对照/);
});

test("模型返回时资料又变了，丢弃旧结果，后台尝试次数有上限", async (t) => {
  const { db, models, consent, generate, calls, feedback, advance } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  for (let i = 0; i < 6; i++) {
    await g.run(models, async (c, m) => {
      feedback("other", "录入中的材料" + i);
      return generate(c, m);
    });
  }
  assert.equal(g.view(models).today, undefined);
  assert.equal(calls.length, 3);
  assert.equal(g.view(models).status, "error");
  advance(86400000);
  await g.run(models, generate);
  assert.equal(calls.length, 4);
});

test("删除原记录后，相关摘录和判断不再参与推演；其他用户记录保留", async (t) => {
  const { db, models, consent, generate } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  await g.run(models, generate);
  const old = g.view(models);
  assert.match(JSON.stringify(old), /订单数会增加/);
  const kept = {
    id: "retained",
    kind: "随想",
    time: 10,
    body: "独立的手记",
    source: "",
  };
  assert.ok(db.write({ ...db.read(), notes: [kept] }));
  const after = g.view(models);
  assert.doesNotMatch(JSON.stringify(after), /订单数会增加|现有材料只说明/);
  const recall = g.recall(models, after.rev, consent.modelVersion, "继续");
  assert.doesNotMatch(JSON.stringify(recall), /订单数会增加|现有材料只说明/);
  assert.deepEqual(db.read().notes, [kept]);
});

test("主动换目标后不会把旧行动挂在新目标下，未切换前旧授权不能访问新目标", async (t) => {
  const { db, models, consent, generate } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  await g.run(models, generate);
  const rev = g.view(models).rev;
  g.configure({ ...consent, rev, goal: "用短诗记录生活" }, models);
  assert.throws(() => g.recall(models, rev, consent.modelVersion, "chat"));
  assert.equal(g.view(models).today, undefined);
  await g.run(models, generate);
  assert.equal(g.view(models).today?.goal, "用短诗记录生活");
});

test("跨天对照多次实践，延伸阅读只能指向真实藏书、选读或课程", async (t) => {
  const { db, models, consent, advance, calls, generate } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  for (const n of [1, 2, 3]) {
    await g.run(models, async (c, m) => {
      await generate(c, m);
      const { sources } = JSON.parse(m[1].content);
      const study = sources.find((x: { kind: string }) => x.kind === "练习");
      return JSON.stringify({
        ...plan,
        understanding: "第" + n + "轮观察",
        study: { ref: study.ref, why: "回到对照组练习，检查基线。" },
      });
    });
    advance(86400000);
  }
  assert.match(calls[2], /第1轮观察/);
  assert.match(calls[2], /第2轮观察/);
  const past = g.view(models).history[0];
  assert.equal(past.study?.kind, "练习");
  assert.ok(past.study?.id.startsWith("lesson:"));
  await g.run(models, async () =>
    JSON.stringify({ ...plan, study: { ref: 999, why: "错误推荐" } }),
  );
  assert.equal(g.view(models).today?.study, undefined);
  assert.equal(g.view(models).today?.action, plan.action);
});

test("几周后的行动和问答仍能看到同一目标下的亲自纠正与结果，带上当时的验证方法", async (t) => {
  const { db, models, consent, advance, generate, feedback } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  await g.run(models, generate);
  const first = g.view(models).today!;
  feedback(first.id, "我当时只有工作日的样本", "随想");
  feedback(first.id, "后来发现两个样本的分母不同");
  for (let i = 0; i < 18; i++) {
    advance(86400000);
    feedback(
      "other",
      "定价决策，真实增量与订单数" + i,
      i % 2 ? "复盘" : "随想",
    );
    await g.run(models, generate);
  }
  const check = (context: {
    practice: { day: string; ref: number; verify: string }[];
    sources: { ref: number; excerpt: string }[];
  }) => {
    assert.equal(context.practice?.length, 2);
    const quotes = context.practice.map((item) => {
      assert.equal(item.day, first.day);
      assert.equal(item.verify, first.verify);
      return context.sources.find((s) => s.ref === item.ref)?.excerpt;
    });
    assert.match(quotes.join(" "), /我当时只有工作日的样本/);
    assert.match(quotes.join(" "), /两个样本的分母不同/);
    assert.doesNotMatch(JSON.stringify(context), /growth:|entry-\d+/);
  };
  advance(86400000);
  let input;
  await g.run(models, async (c, m) => {
    input = JSON.parse(m[1].content);
    return generate(c, m);
  });
  check(input!);
  const ask = () =>
    g.recall(
      models,
      g.view(models).rev,
      consent.modelVersion,
      "如何分清自然订单？",
    ).context;
  check(ask());
  g.configure(
    { ...consent, rev: g.view(models).rev, goal: "作一首短诗" },
    models,
  );
  assert.equal(ask().practice.length, 0);
});

test("换模型并重新授权后，用新模型复核当日判断，仍只保留一项行动", async (t) => {
  const { db, models, consent, generate } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  await g.run(models, generate);
  const first = g.view(models).today!;
  const next = models.update({
    action: "save",
    version: consent.modelVersion,
    baseUrl: "https://example.com/v1",
    model: "another",
  });
  g.disconnect();
  g.configure(
    { ...consent, rev: g.view(models).rev, modelVersion: next.version },
    models,
  );
  assert.equal(g.view(models).status, "pending");
  await g.run(models, async (c) =>
    JSON.stringify({ ...plan, understanding: c.model, action: "多余的任务" }),
  );
  const day = g.view(models).today!;
  assert.equal(day.id, first.id);
  assert.equal(day.action, first.action);
  assert.equal(day.understanding, "another");
});

test("手机首页只取授权中的当日行动，暂停后不再获取私密目标或依据", async (t) => {
  const { db, models, consent, generate, advance } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  await g.run(models, generate);
  advance(86400000);
  await g.run(models, generate);
  const desktop = g.view(models);
  assert.equal(desktop.history.length, 1);
  const today = g.view(models, true);
  assert.equal(today.today?.id, desktop.today?.id);
  assert.equal(today.goal, goal);
  assert.deepEqual(today.history, []);
  g.configure({ action: "pause", rev: desktop.rev }, models);
  const paused = g.view(models, true);
  assert.equal(paused.today, undefined);
  assert.equal(paused.goal, "");
  assert.deepEqual(paused.history, []);
  assert.equal(g.view(models).history.length, 1);
});

test("翻看较早行动并补交迟到的验证结果，优先修正当日判断，旧记录和今日行动均不改写", async (t) => {
  const { db, models, consent, advance, generate, feedback } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  for (let i = 0; i < 10; i++) {
    if (i) advance(86400000);
    await g.run(models, generate);
  }
  const latest = g.view(models);
  assert.equal(latest.hasMore, true);
  assert.equal(latest.history.length, 7);
  const boundary = latest.history.at(-1)!.day;
  const earlier = g.view(models, false, boundary);
  assert.equal(earlier.history.length, 2);
  assert.equal(earlier.hasMore, false);
  assert.ok(earlier.history.every((item) => item.day < boundary));
  assert.deepEqual(earlier.today, latest.today);
  const old = earlier.history.at(-1)!;
  feedback("other", "一般资料留到下一次选材");
  await g.run(models, generate);
  feedback(old.id, "跨周回款少了两成");
  assert.equal(g.view(models).status, "pending");
  await g.run(models, async (_, messages) => {
    const data = JSON.parse(messages[1].content);
    return JSON.stringify({
      ...plan,
      action: "额外行动",
      understanding: data.sources[0].excerpt,
    });
  });
  const revised = g.view(models, false, boundary);
  assert.match(revised.today!.understanding, /跨周回款少了两成/);
  assert.equal(revised.today!.applied, "复盘");
  assert.equal(revised.today!.action, latest.today!.action);
  assert.deepEqual(revised.history.at(-1), old);
});

test("凌晨主动开启立即生成，过早重启不提前安排下一天，停机多日只补今日", async (t) => {
  const { db, models, consent, generate, calls, advance, connect } = setup(t);
  advance(3600000);
  db.growth.configure(consent, models);
  await connect().growth.run(models, generate);
  assert.equal(db.growth.view(models).today?.day, "2026-12-14");
  advance(7 * 3600000);
  await db.growth.run(models, generate);
  assert.equal(calls.length, 1);
  advance(8 * 86400000);
  await connect().growth.run(models, generate);
  assert.equal(calls.length, 2);
  assert.equal(db.growth.view(models).today?.day, "2026-12-22");
  assert.equal(db.growth.view(models).history.length, 1);
});

test("笔记、阅读、收藏、推演不触发再生成，下个早晨仍可选中新增材料", async (t) => {
  const { db, models, consent, generate, calls, advance, connect } = setup(t);
  db.growth.configure(consent, models);
  await db.growth.run(models, generate);
  const old = db.read();
  assert.ok(
    db.write({
      ...old,
      read: ["定价"],
      stars: ["定价"],
      chat: [
        { question: "何为对照订单", by: "参谋", answer: "留一份原始记录" },
      ],
      notes: [
        {
          id: "late",
          source: "随想",
          kind: "随想",
          time: Date.parse("2026-12-13T15:56:00Z"),
          body: "定价项目增量需剔除团购订单",
        },
        ...old.notes,
      ],
    }),
  );
  assert.equal(db.growth.view(models).status, "ready");
  await connect().growth.run(models, generate);
  assert.equal(calls.length, 1);
  advance(86400000);
  await db.growth.run(models, generate);
  assert.equal(calls.length, 2);
  assert.match(calls[1], /剔除团购订单/);
});

test("切换目标后补交旧目标反馈，不能触发当前目标的即时复核", async (t) => {
  const { db, models, consent, generate, calls, feedback, advance } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  await g.run(models, generate);
  const first = g.view(models).today!;
  advance(86400000);
  g.configure(
    { ...consent, rev: g.view(models).rev, goal: "学习宋词" },
    models,
  );
  await g.run(models, generate);
  feedback(first.id, "上一目标的反馈");
  await g.run(models, generate);
  assert.equal(calls.length, 2);
  assert.equal(g.view(models).status, "ready");
});

test("成长任务运行中收到新反馈时安排有限补查，重启进程获知未过期任务的恢复时间", async (t) => {
  const { db, models, consent, generate, calls, feedback, connect } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  await g.run(models, generate);
  const first = g.view(models).today!;
  feedback(first.id, "第一条反馈");
  let lease;
  const retryAt = await g.run(models, async (c, m) => {
    lease = await connect().growth.run(models, generate);
    feedback(first.id, "验证期间另有取消");
    return generate(c, m);
  });
  assert.equal(typeof lease, "number");
  assert.equal(typeof retryAt, "number");
  assert.ok(Number(retryAt) < Number(lease));
  await g.run(models, generate);
  assert.equal(calls.length, 3);
  assert.match(calls.at(-1)!, /验证期间另有取消/);
  assert.equal(g.view(models).status, "ready");
});

test("书房原问题写入实测结果能触发复核，后续编辑标题不重复请求", async (t) => {
  const { db, models, consent, generate, calls } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  await g.run(models, generate);
  const first = db.read();
  first.notes[0].outcome = "扣除退款后只多了两单";
  assert.ok(db.write(first));
  await g.run(models, generate);
  assert.equal(calls.length, 2);
  assert.equal(g.view(models).today!.applied, "复盘");
  assert.match(calls.at(-1)!, /扣除退款后只多了两单/);
  const saved = db.read();
  saved.notes[0].title = "校正后的标题";
  assert.ok(db.write(saved));
  await g.run(models, generate);
  assert.equal(calls.length, 2);
});

const weekly = {
  change: "上周开始核实取消记录",
  concern: "仍容易把下单当成成交",
  direction: "本周关注实际入住",
  days: ["2027-01-25", "2027-01-31"],
};
const monthly = {
  change: "月末比月初多检查了一层基线",
  concern: "仅两家门店，尚不能确信长期目标已达成",
  direction: "下阶段扩大对照样本",
  days: ["2027-01-05", "2027-01-31"],
};
async function months(t: TestContext) {
  const context = setup(t, "2027-01-05T08:10:00+08:00");
  const { db, models, consent, generate, advance, feedback } = context;
  db.growth.configure(consent, models);
  for (const gap of [0, 20, 6]) {
    advance(gap * 86400000);
    await db.growth.run(models, generate);
  }
  const last = db.growth.view(models).today!;
  feedback(last.id, "实测只多一笔真实入住");
  await db.growth.run(models, generate);
  advance(86400000);
  return context;
}

test("周一恰逢月初，同一次调用产出一个行动和两个有据可查的回顾，后续可沿用", async (t) => {
  const { db, models, generate, calls, connect, advance, consent, feedback } =
    await months(t);
  const g = db.growth;
  const before = calls.length;
  const reflect: typeof complete = async (c, m) => {
    await generate(c, m);
    return JSON.stringify({ ...plan, week: weekly, month: monthly });
  };
  await Promise.all([
    g.run(models, reflect),
    connect().growth.run(models, reflect),
  ]);
  await connect().growth.run(models, reflect);
  assert.equal(calls.length, before + 1);
  const input = JSON.parse(calls.at(-1)!.split("\n").at(-1)!);
  assert.deepEqual(
    input.windows?.map(
      (w: { kind: string; from: string; to: string; days: unknown[] }) => [
        w.kind,
        w.from,
        w.to,
        w.days.length,
      ],
    ),
    [
      ["week", "2027-01-25", "2027-01-31", 2],
      ["month", "2027-01-01", "2027-01-31", 3],
    ],
  );
  assert.match(JSON.stringify(input.windows), /实测只多一笔真实入住/);
  assert.doesNotMatch(
    JSON.stringify(input.windows),
    /private-test|growth:|不会发送的名字/,
  );
  const view = connect().growth.view(models);
  assert.equal(view.today?.action, plan.action);
  assert.equal(view.today?.day, "2027-02-01");
  assert.equal(view.recaps.length, 2);
  const week = view.recaps.find((item) => item.kind === "week")!;
  assert.equal(week.concern, weekly.concern);
  assert.deepEqual(
    week.evidence.map((item) => item.day),
    weekly.days,
  );
  assert.match(week.evidence[1].feedback!, /实测只多一笔真实入住/);
  assert.equal(
    view.recaps.find((item) => item.kind === "month")?.direction,
    monthly.direction,
  );
  assert.deepEqual(g.view(models, true).recaps, []);
  assert.deepEqual(g.view(models, true, "", true).recaps, view.recaps);
  assert.doesNotMatch(
    JSON.stringify(publicProfile(db.read())),
    /扩大对照样本|核实取消记录/,
  );
  const recall = g.recall(models, view.rev, consent.modelVersion, "继续");
  assert.match(JSON.stringify(recall.context), /扩大对照样本/);
  const kit = agentTools(db.read(), true, view, () => {});
  const progress = kit.execute(
    {
      id: "step",
      type: "function",
      function: { name: "review_progress", arguments: "{}" },
    },
    () => false,
  );
  assert.match(JSON.stringify(progress), /扩大对照样本/);
  assert.match(JSON.stringify(progress), /关注实际入住/);
  feedback(view.today!.id, "补充修正", "随想");
  await g.run(models, generate);
  assert.deepEqual(g.view(models).recaps, view.recaps);
  advance(86400000);
  await g.run(models, generate);
  const next = JSON.parse(calls.at(-1)!.split("\n").at(-1)!);
  assert.equal(next.windows, undefined);
  assert.match(JSON.stringify(next.recaps), /关注实际入住/);
  assert.match(JSON.stringify(next.recaps), /扩大对照样本/);
});

test("引用日期越界、无复盘依据的周期总结不能写入，保留正常行动且不为回顾额外计费", async (t) => {
  const { db, models, generate, calls, advance } = await months(t);
  const g = db.growth;
  const before = calls.length;
  await g.run(models, async (c, m) => {
    await generate(c, m);
    return JSON.stringify({
      ...plan,
      week: { ...weekly, days: ["2027-01-05", "2027-01-31"] },
      month: { ...monthly, days: ["2027-01-05", "2027-01-25"] },
    });
  });
  const day = g.view(models);
  assert.deepEqual(day.recaps, []);
  assert.equal(day.today?.action, plan.action);
  assert.equal(day.today?.incompleteRecap, true);
  await g.run(models, generate);
  assert.equal(calls.length, before + 1);
  advance(86400000);
  await g.run(models, async () =>
    JSON.stringify({ ...plan, week: weekly, month: monthly }),
  );
  assert.equal(g.view(models).recaps.length, 2);
  assert.equal(g.view(models).today?.incompleteRecap, undefined);
});

test("授权、目标与材料删除隔离周月回顾，重启不恢复已清除的回顾", async (t) => {
  const { db, models, consent, connect } = await months(t);
  const g = db.growth;
  await g.run(models, async () =>
    JSON.stringify({ ...plan, week: weekly, month: monthly }),
  );
  const view = g.view(models);
  assert.ok(view.recaps?.length);
  g.configure({ action: "pause", rev: view.rev }, models);
  assert.deepEqual(g.view(models, true, "", true).recaps, []);
  assert.deepEqual(g.view(models).recaps, []);
  g.configure(
    { ...consent, rev: g.view(models).rev, goal: "观察宋词中的雨" },
    models,
  );
  assert.deepEqual(g.view(models).recaps, []);
  g.configure({ ...consent, rev: g.view(models).rev }, models);
  assert.equal(g.view(models).recaps.length, 2);
  const saved = db.read();
  saved.notes = saved.notes.filter((n) => !n.body.includes("实测只多一笔"));
  assert.ok(db.write(saved));
  assert.deepEqual(connect().growth.view(models).recaps, []);
  assert.doesNotMatch(
    JSON.stringify(
      g.recall(models, g.view(models).rev, consent.modelVersion, "目前如何"),
    ),
    /实测只多一笔|扩大对照样本/,
  );
});

test("清除成长记忆会清空周月回顾，不删除个人原文", async (t) => {
  const { db, models, consent, connect } = await months(t);
  const g = db.growth;
  await g.run(models, async () =>
    JSON.stringify({ ...plan, week: weekly, month: monthly }),
  );
  assert.equal(g.view(models).recaps?.length, 2);
  g.configure({ action: "reset", rev: g.view(models).rev }, models);
  g.configure({ ...consent, rev: g.view(models).rev }, models);
  assert.deepEqual(connect().growth.view(models).recaps, []);
  assert.equal(g.view(models).history.length, 0);
  assert.ok(db.read().notes.some((n) => n.body.includes("实测只多一笔")));
});

test("闰年跨月和跨年以北京时间的完整自然周、月取材，缺失的日子不虚构", async (t) => {
  for (const [start, next, expected] of [
    ["2028-02-29", "2028-03-01", [["month", "2028-02-01", "2028-02-29"]]],
    [
      "2027-12-31",
      "2028-01-03",
      [
        ["week", "2027-12-27", "2028-01-02"],
        ["month", "2027-12-01", "2027-12-31"],
      ],
    ],
  ] as const) {
    const { db, models, consent, generate, calls, advance } = setup(
      t,
      start + "T07:01:00+08:00",
    );
    db.growth.configure(consent, models);
    await db.growth.run(models, generate);
    advance(Date.parse(next) - Date.parse(start));
    await db.growth.run(models, generate);
    const data = JSON.parse(calls.at(-1)!.split("\n").at(-1)!);
    assert.deepEqual(
      data.windows?.map((w: { kind: string; from: string; to: string }) => [
        w.kind,
        w.from,
        w.to,
      ]),
      expected,
    );
    assert.ok(
      data.windows.every(
        (w: { days: { day: string }[] }) =>
          w.days.length === 1 && w.days[0].day === start,
      ),
    );
  }
});

test("删去今日行动的唯一手记来源后不遗留待处理状态，主动重试才重新选材", async (t) => {
  const { db, models, consent, generate, calls } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  await g.run(models, generate);
  assert.ok(db.write({ ...db.read(), notes: [] }));
  const view = g.view(models);
  assert.equal(view.today, undefined);
  assert.equal(view.status, "error");
  assert.match(view.error!, /移除/);
  await g.run(models, generate);
  assert.equal(calls.length, 1);
  g.configure({ ...consent, rev: view.rev, action: "retry" }, models);
  await g.run(models, generate);
  assert.equal(g.view(models).status, "ready");
  assert.equal(calls.length, 2);
});

test("离线补交较早的复盘仍应复核一次，并优先核对新收到的那条依据", async (t) => {
  const { db, models, consent, generate, calls, feedback, connect } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  await g.run(models, generate);
  const first = g.view(models).today!;
  feedback(first.id, "晚间更新，新增五笔");
  await g.run(models, generate);
  const late = {
    id: "offline",
    kind: "复盘",
    followUpId: first.id,
    time: first.updatedAt - 1000,
    body: "离线补交，午后只新增一笔",
    source: "每日行动",
  };
  assert.equal(db.inbox.append(late), "created");
  assert.equal(g.view(models).status, "pending");
  await connect().growth.run(models, generate);
  assert.equal(calls.length, 3);
  assert.match(g.view(models).today!.evidence[0].excerpt, /离线补交/);
  assert.equal(db.inbox.append(late), "duplicate");
  assert.equal(g.view(models).status, "ready");
});

test("从轮询版升级时保留当天行动，不能仅因摘要算法变化再次计费", async (t) => {
  const {
    db,
    file,
    models,
    consent,
    generate,
    calls,
    feedback,
    connect,
    advance,
  } = setup(t);
  const g = db.growth;
  g.configure(consent, models);
  await g.run(models, generate);
  const id = g.view(models).today!.id;
  feedback(id, "已经核过的反馈");
  await g.run(models, generate);
  const old = new DatabaseSync(file);
  try {
    old.exec(
      "UPDATE growth_days SET body=json_set(json_remove(body,'$.modelVersion'),'$.feedback','legacy-hash','$.revisions',1)",
    );
  } finally {
    old.close();
  }
  const peer = connect().growth;
  await peer.run(models, generate);
  assert.equal(calls.length, 2);
  assert.equal(peer.view(models).status, "ready");
  advance(5000);
  feedback(id, "后来又补了一笔");
  await peer.run(models, generate);
  assert.equal(calls.length, 3);
  assert.match(peer.view(models).today!.evidence[0].excerpt, /后来又补了一笔/);
});

test("手记和助手中的实测结果也能成为回顾依据，不能当作当天行动已完成", async (t) => {
  const { db, models, consent, generate, advance, feedback } = setup(
    t,
    "2027-01-30T08:00:00+08:00",
  );
  const g = db.growth;
  g.configure(consent, models);
  const id = "agent:6042cdee-54f8-4100-84be-d176f7130c20";
  db.inbox.append({
    id,
    kind: "问题",
    body: "核对门店回款",
    source: "助手跟进",
    public: false,
    time: Date.parse("2027-01-29T16:00:00Z"),
    checkOn: "2027-01-31",
  });
  await g.run(models, generate);
  const first = db.read();
  first.notes.find((n) => n.id === "initial")!.outcome = "退款后仅两单";
  assert.ok(db.write(first));
  await g.run(models, generate);
  advance(86400000);
  await g.run(models, generate);
  feedback(id, "门店复核，只有一笔到账");
  await g.run(models, generate);
  advance(86400000);
  await g.run(models, async () => {
    const days = ["2027-01-30", "2027-01-31"];
    return JSON.stringify({
      ...plan,
      week: { ...weekly, days },
      month: { ...monthly, days },
    });
  });
  const view = g.view(models);
  assert.equal(view.recaps.length, 2);
  for (const recap of view.recaps) {
    assert.match(recap.evidence[0].feedback!, /手记结果.*退款后仅两单/);
    assert.match(recap.evidence[1].feedback!, /跟进结果.*只有一笔到账/);
  }
});
