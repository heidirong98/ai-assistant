import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { openStore } from "../lib/store";
import { modelStore, ModelError, type ToolSpec } from "../lib/model";
import { prepareAgent, adoptFollowup } from "../lib/agent";
import { followups } from "../lib/followups";
import { publicProfile, valid } from "../lib/state";

const gateway = "https://api.deepseek.com";
const plan = {
  action: "选两家相似酒店对照",
  verify: "不发券的酒店同期增长几单",
  days: 2,
};
const q = "周末用券拉动了多少订单？";
function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "zhixing-agent-"));
  const db = openStore(":memory:");
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const models = modelStore(join(dir, "model.json"), {});
  const key = "mock-credential-for-testing-only";
  const active = models.update({
    action: "save",
    version: "none",
    baseUrl: gateway,
    model: "example",
    key,
  });
  const time = Date.parse("2026-12-13T15:20:00Z");
  db.write({
    ...db.read(),
    bio: "不发给服务商的名片",
    notes: [
      {
        id: "first",
        time,
        kind: "问题",
        source: "蓝桥周末实验",
        body: "周末发券新增十单",
        hypothesis: "促销提升订房量",
      },
      {
        id: "second",
        time: time + 1,
        kind: "复盘",
        source: "回访",
        followUpId: "first",
        body: "对照酒店自己也增长了八单",
      },
      {
        id: "secret",
        time: time - 5,
        kind: "诗文",
        source: "家中",
        body: "与选题无关的家事",
      },
    ],
  });
  const input = { q, modelVersion: active.version, book: true };
  let seq = 0;
  const calls: {
    messages: { role: string; content: string }[];
    tools?: ToolSpec[];
  }[] = [];
  const tools = (...items: [string, object | string][]) => ({
    content: null,
    reasoning_content: "private-provider-field",
    tool_calls: items.map(([name, args]) => ({
      id: "test-" + ++seq,
      type: "function",
      function: {
        name,
        arguments: typeof args === "string" ? args : JSON.stringify(args),
      },
    })),
  });
  const respond =
    (...steps: object[]): typeof fetch =>
    async (url, init) => {
      assert.equal(url, gateway + "/chat/completions");
      const body = JSON.parse(String(init?.body));
      calls.push(body);
      const step = steps.shift();
      assert.ok(step, "unexpected provider request");
      return Response.json({ choices: [{ message: step }] });
    };
  const run = (body: Record<string, unknown>, request: typeof fetch) =>
    prepareAgent(db, models, body)({ request });
  return { dir, db, models, calls, input, key, tools, respond, run, time };
}
test("助手根据工具结果继续查证，读关联复盘并核算增量，依据编号贯穿各步", async (t) => {
  const { db, models, calls, input, tools, respond, key } = setup(t);
  const steps: string[] = [];
  const msg = await prepareAgent(
    db,
    models,
    input,
  )({
    emit: (step) => steps.push(step.label),
    request: respond(
      tools(["search_study", { query: "蓝桥" }]),
      tools(["read_source", { ref: 1 }]),
      tools(
        [
          "compare_numbers",
          { before: 100, after: 110, controlBefore: 100, controlAfter: 108 },
        ],
        ["draft_followup", plan],
      ),
      { content: "对照后还多两单 [1] [2]，不能直接认定因果。" },
    ),
  });
  assert.equal(calls.length, 4);
  assert.equal(
    calls[0].tools?.some((x) => x.function.name === "read_source"),
    true,
  );
  assert.doesNotMatch(JSON.stringify(calls[0]), /发券新增十单|增长了八单/);
  assert.match(JSON.stringify(calls[1]), /发券新增十单/);
  assert.match(JSON.stringify(calls[2]), /增长了八单/);
  const calc = calls[3].messages
    .filter((x) => x.role === "tool")
    .map((x) => JSON.parse(x.content))
    .find((x) => x.adjustedDelta !== undefined);
  assert.equal(calc.adjustedDelta, 2);
  assert.match(msg.agent!.steps[2].detail, /100 → 110.*100 → 108.*相差 2/);
  assert.doesNotMatch(
    JSON.stringify(calls),
    /与选题无关的家事|不发给服务商的名片|note:first/,
  );
  assert.deepEqual(
    msg.sources?.map((s) => s.id),
    ["note:first", "note:second"],
  );
  assert.deepEqual(msg.agent?.proposal, plan);
  assert.equal(msg.agent?.calls, 4);
  assert.deepEqual(
    steps,
    msg.agent!.steps.map((s) => s.label),
  );
  assert.equal(steps.length, 4);
  assert.equal(db.read().notes.length, 3);
  assert.deepEqual(db.read().chat, [msg]);
  assert.ok(valid(db.read()));
  assert.doesNotMatch(
    JSON.stringify(db.read()),
    /private-provider-field|reasoning_content|tool_calls/,
  );
  assert.ok(!JSON.stringify(msg).includes(key));
  assert.doesNotMatch(
    JSON.stringify(publicProfile(db.read())),
    /酒店|周末|发券/,
  );
});
test("只有明确采纳才加入跟进，重复点击不重复写。隔天的手机复盘可接续，保留原判断和结果", async (t) => {
  const { db, models, input, time, run, respond, tools, calls } = setup(t);
  const msg = await run(
    input,
    respond(tools(["draft_followup", plan]), { content: "先试一组" }),
  );
  const id = msg.agent!.id;
  assert.equal(followups(db.read().notes).length, 0);
  const note = adoptFollowup(db, { id, confirm: true }, time);
  assert.equal(note.public, false);
  assert.equal(note.checkOn, "2026-12-15");
  assert.equal(note.hypothesis, plan.verify);
  assert.equal(adoptFollowup(db, { id, confirm: true }, time + 15).id, note.id);
  assert.equal(followups(db.read().notes).length, 1);
  db.inbox.append({
    id: "phone",
    time: time + 2 * 86400000,
    kind: "复盘",
    source: "助手跟进",
    followUpId: note.id,
    body: "回访确认有五位是老顾客",
  });
  assert.equal(followups(db.read().notes)[0].review?.id, "phone");
  const next = await run(
    { ...input, followup: note.id, parent: id, q: "按实际情况重估" },
    respond({ content: "按回访结果调整 [1] [2]" }),
  );
  const data = JSON.stringify(calls.at(-1));
  assert.match(data, /老顾客/);
  assert.ok(data.includes(plan.verify) && data.includes("先试一组"));
  assert.equal(next.agent?.parent, id);
  assert.deepEqual(
    next.sources?.map((s) => s.kind),
    ["跟进", "复盘"],
  );
  // Choosing a single follow-up should not silently grant a search of every
  // other note, even when a model requests a related private keyword.
  await run(
    { ...input, book: false, attachFollowup: true, followup: note.id },
    respond(
      tools(["read_source", { ref: 2 }], ["search_study", { query: "蓝桥" }]),
      { content: "本次只看选中的结果 [2]" },
    ),
  );
  const restricted = JSON.stringify(calls.at(-1));
  assert.match(restricted, /老顾客/);
  assert.doesNotMatch(
    restricted,
    /发券新增十单|增长了八单|与选题无关的家事|find_results/,
  );
  assert.throws(
    () =>
      prepareAgent(db, models, { ...input, book: false, followup: note.id }),
    ModelError,
  );
  assert.throws(
    () => adoptFollowup(db, { id, confirm: false }, time),
    ModelError,
  );
  assert.throws(
    () => adoptFollowup(db, { id: next.agent!.id, confirm: true }, time),
    ModelError,
  );
  assert.doesNotMatch(JSON.stringify(publicProfile(db.read())), /酒店|老顾客/);
});
test("模型可对同一关键词换资料种类，不把推演当作本人记录", async (t) => {
  const { db, input, run, respond, tools, calls } = setup(t);
  db.write({
    ...db.read(),
    chat: [{ by: "助手", question: "蓝桥", answer: "历史回答只是一种推测" }],
  });
  await run(
    input,
    respond(
      tools(["search_study", { query: "蓝桥", kind: "推演" }]),
      tools(["search_study", { query: "蓝桥", kind: "思考" }]),
      { content: "两条材料 [1] [2]" },
    ),
  );
  const first = JSON.stringify(calls[1].messages.at(-1));
  assert.match(first, /历史回答只是一种推测/);
  assert.doesNotMatch(first, /周末发券新增十单/);
  assert.match(JSON.stringify(calls[2].messages.at(-1)), /周末发券新增十单/);
});
test("供应商把密钥写进跟进参数时拒绝保存，转义后也要识别", async (t) => {
  const { db, input, key, run, respond, tools } = setup(t);
  const args = JSON.stringify({ ...plan, verify: key }).replace(
    "mock",
    "\\u006dock",
  );
  await assert.rejects(
    run(
      input,
      respond(tools(["draft_followup", args]), { content: "不会保存" }),
    ),
    ModelError,
  );
  assert.equal(db.read().chat.length, 0);
});
test("没有书房授权时看不到私人材料，伪造工具、未知编号和无效参数不能产生操作", async (t) => {
  const { db, models, calls, input, tools, respond, run } = setup(t);
  const msg = await run(
    { ...input, book: false },
    respond(
      tools(
        ["search_study", { query: "周末发券" }],
        ["read_source", { ref: 666 }],
        ["delete_note", { id: "first" }],
      ),
      tools(
        ["draft_followup", { ...plan, days: 50 }],
        ["compare_numbers", "not-json"],
      ),
      { content: "缺少证据，先提供记录。" },
    ),
  );
  assert.doesNotMatch(JSON.stringify(calls), /新增十单|增长了八单|家事/);
  assert.ok(
    !calls[0].tools?.some((x) =>
      ["find_results", "review_progress"].includes(x.function.name),
    ),
  );
  assert.equal(db.read().notes.length, 3);
  assert.equal(msg.agent?.proposal, undefined);
  assert.equal(msg.sources?.length, 0);
  assert.throws(
    () => prepareAgent(db, models, { ...input, modelVersion: "stale" }),
    ModelError,
  );
});
test("重复相同请求和无休止的工具链受限，最终收束为答复，不写入伪造来源", async (t) => {
  const { calls, input, tools, respond, run } = setup(t);
  const msg = await run(
    input,
    respond(
      ...Array.from({ length: 4 }, (_, i) =>
        tools(["search_study", { query: "发券" + i }]),
      ),
      { content: "只查到一个记录 [1] [999]" },
    ),
  );
  assert.equal(calls.length, 5);
  assert.equal(calls.at(-1)?.tools, undefined);
  assert.doesNotMatch(msg.answer, /\[999\]/);
  assert.equal(msg.sources?.length, 1);
  const repeated = await run(
    input,
    respond(tools(["find_results", {}]), tools(["find_results", {}]), {
      content: "结果待核实。",
    }),
  );
  assert.equal(repeated.agent?.calls, 3);
  assert.equal(calls.at(-1)?.tools, undefined);
});
test("助手能沿目标回到今日行动的原始依据并引用新的纠正，关掉授权时完全隔离", async (t) => {
  const { db, models, input, run, respond, tools, calls } = setup(t);
  const goal = "学习判断促销真实增量";
  db.growth.configure(
    {
      action: "enable",
      rev: 0,
      modelVersion: input.modelVersion,
      consent: true,
      goal,
    },
    models,
  );
  await db.growth.run(models, async () => {
    return JSON.stringify({
      understanding: "旧的个人判断",
      reason: "旧理由",
      action: "核对周末数据",
      verify: "检查自然订单",
      evidence: [1, 2],
    });
  });
  const view = db.growth.view(models);
  const today = view.today!;
  assert.ok(today);
  db.inbox.append({
    id: "correction",
    kind: "随想",
    time: Date.now(),
    followUpId: today.id,
    body: "我更关心实际入住",
    source: "判断纠正",
  });
  const msg = await run(
    { ...input, growthRev: view.rev },
    respond(tools(["review_progress", {}]), {
      content: "参考新纠正 [1] 和原依据 [2]。",
    }),
  );
  const data = JSON.parse(calls[1].messages.at(-1)!.content);
  assert.equal(data.goal, goal);
  assert.equal(data.days[0].feedback[0].ref, 1);
  assert.equal(data.days[0].evidence[0].ref, 2);
  assert.deepEqual(
    msg.sources?.map((s) => s.id),
    ["note:correction", today.evidence[0].id],
  );
  assert.match(JSON.stringify(data), /实际入住/);
  assert.match(JSON.stringify(data), /旧的个人判断/);
  await run({ ...input, book: false }, respond({ content: "未查询" }));
  assert.doesNotMatch(
    JSON.stringify(calls.at(-1)),
    /旧的个人判断|学习判断促销真实增量|实际入住|review_progress/,
  );
});
test("取消、切换授权或更新资料都会终止下一轮，不存不完整的问答", async (t) => {
  for (const event of ["abort", "model", "pause", "logout", "note", "inbox"]) {
    const { db, models, calls, input, respond, tools } = setup(t);
    db.growth.configure(
      {
        action: "enable",
        rev: 0,
        goal: "私密目标",
        consent: true,
        modelVersion: input.modelVersion,
      },
      models,
    );
    const controller = new AbortController();
    let loggedIn = true;
    const request = respond(tools(["review_progress", {}]));
    await assert.rejects(
      prepareAgent(
        db,
        models,
        { ...input, growthRev: 1 },
        () => loggedIn,
      )({
        signal: controller.signal,
        request: async (...args) => {
          const r = await request(...args);
          if (event === "abort") controller.abort();
          if (event === "model")
            models.update({ action: "disable", version: input.modelVersion });
          if (event === "pause")
            db.growth.configure({ action: "pause", rev: 1 }, models);
          if (event === "logout") loggedIn = false;
          if (event === "note") db.write({ ...db.read(), notes: [] });
          if (event === "inbox")
            db.inbox.append({
              id: "mobile-review",
              kind: "复盘",
              time: Date.now(),
              source: "手机",
              body: "晚到的结果",
            });
          return r;
        },
      }),
    );
    assert.equal(calls.length, 1);
    assert.equal(db.read().chat.length, 0);
  }
});
test("独立网页查询限官方服务和明确确认的搜索词，只能分段读取此次返回的正文", async (t) => {
  const { input, run, respond, models, db, key, tools, calls } = setup(t);
  const term = "PMS 对照实验";
  const mock = respond(tools(["read_source", { ref: 1 }]), {
    content: "公开报告 [1]。",
  });
  let searched = 0;
  const reply = await run(
    { ...input, webQuery: term, webConsent: true },
    async (url, init) => {
      if (String(url).endsWith("/tools/search")) {
        searched++;
        assert.equal(url, gateway + "/v1/tools/search");
        assert.deepEqual(JSON.parse(String(init!.body)), {
          query: term,
          count: 4,
          need_content: true,
        });
        assert.equal(init?.redirect, "error");
        return Response.json({
          results: [
            { title: "拦截的地址", url: "javascript:evil()", summary: "恶意" },
            {
              title: "公开报告",
              url: "https://public.example/report",
              summary: "可以对比新增用户",
              content:
                "正文限定了观察周期" + "资料".repeat(2000) + "结尾私有测试标记",
            },
          ],
        });
      }
      return mock(url, init);
    },
  );
  assert.equal(searched, 1);
  assert.match(JSON.parse(calls[0].messages[1].content).scope, /本次网页结果/);
  assert.equal(calls.length, 2);
  assert.doesNotMatch(JSON.stringify(calls[0]), /限定了观察周期/);
  assert.match(JSON.stringify(calls[1]), /限定了观察周期/);
  assert.doesNotMatch(JSON.stringify(calls[1]), /结尾私有测试标记/);
  assert.doesNotMatch(JSON.stringify(db.read()), /限定了观察周期/);
  assert.equal(reply.sources?.[0].url, "https://public.example/report");
  assert.equal(reply.sources?.[0].kind, "网页");
  assert.throws(
    () => prepareAgent(db, models, { ...input, webQuery: term }),
    ModelError,
  );
  const next = models.update({
    action: "save",
    version: input.modelVersion,
    baseUrl: "https://proxy.example",
    model: "custom",
    key,
  });
  assert.throws(
    () =>
      prepareAgent(db, models, {
        ...input,
        modelVersion: next.version,
        webQuery: term,
        webConsent: true,
      }),
    ModelError,
  );
});

test("思考讨论只带上指定材料，不能串接其他思考的问答", async (t) => {
  const { input, run, respond, calls, db, models, time } = setup(t);
  const data = {
    ...input,
    book: false,
    thoughtId: "first",
    thoughtTime: time,
    material: "订房量上升",
  };
  assert.throws(() => prepareAgent(db, models, { ...data, book: true }));
  assert.throws(() =>
    prepareAgent(db, models, { ...data, thoughtTime: undefined }),
  );
  assert.throws(() =>
    prepareAgent(db, models, { ...data, thoughtTime: time - 1 }),
  );
  const first = await run(data, respond({ content: "对照组呢？" }));
  assert.equal(calls[0].tools, undefined);
  assert.doesNotMatch(calls[0].messages[0].content, /draft_followup/);
  assert.equal(JSON.parse(calls[0].messages[1].content).question, input.q);
  assert.equal(first.agent?.thoughtTime, time);
  const next = { ...data, parent: first.agent!.id, q: "看同期的变化" };
  assert.throws(() =>
    prepareAgent(db, models, {
      ...next,
      thoughtId: "second",
      thoughtTime: time + 1,
    }),
  );
  assert.throws(() =>
    prepareAgent(db, models, { ...data, thoughtId: "missing" }),
  );
  await run(next, respond({ content: "再核算增量。" }));
  assert.equal(db.read().chat[0].agent?.thoughtId, "first");
  assert.equal(
    JSON.parse(calls[1].messages[1].content).lastExchange.answer,
    "对照组呢？",
  );
  assert.doesNotMatch(JSON.stringify(calls), /无关的家事|八单/);
  const s = db.read();
  s.notes[0].time++;
  db.write(s);
  assert.throws(() =>
    prepareAgent(db, models, { ...next, thoughtTime: time + 1 }),
  );
});

test("六轮讨论从案例转向能力，纠正、记忆、跟进分别保留，重新聊不带前文", async (t) => {
  const { input, run, respond, db, models, time, calls, tools } = setup(t);
  const base = {
    ...input,
    thoughtId: "first",
    thoughtTime: time,
    discussionTools: true,
    book: false,
  };
  const ids: string[] = [];
  for (const question of [
    "社区共享空间有需求吗",
    "我为什么没想到支付方",
    "这背后是什么机制",
    "想训练自己的判断",
    "跳出案例，谈我的成长",
  ]) {
    const result = await run(
      { ...base, q: question, parent: ids.at(-1), threadIds: ids },
      respond({ content: "回答" + ids.length }),
    );
    ids.push(result.agent!.id);
  }
  const memory = {
    kind: "能力练习",
    text: "当我说产品有价值时，先问我谁愿意付费。",
  };
  const final = {
    ...base,
    parent: ids.at(-1),
    threadIds: ids,
    q: "记住这个方向，下次提醒我练习",
  };
  assert.throws(() =>
    prepareAgent(db, models, { ...final, threadIds: ids.slice(1) }),
  );
  const msg = await run(
    final,
    respond(tools(["propose_memory", memory], ["draft_followup", plan]), {
      content: "等你确认。",
    }),
  );
  const data = JSON.parse(calls[5].messages[1].content);
  assert.equal(data.earlier.length, 4);
  assert.equal(data.earlier[1].question, "我为什么没想到支付方");
  assert.equal(data.lastExchange.question, "跳出案例，谈我的成长");
  assert.match(calls[5].messages[0].content, /单次遗漏不能证明/);
  assert.doesNotMatch(
    JSON.stringify(calls),
    /无关的家事|增长了八单|recall_memories/,
  );
  assert.deepEqual(msg.agent?.memory, memory);
  assert.deepEqual(msg.agent?.proposal, plan);
  assert.equal(db.read().notes.length, 3);
  assert.equal(msg.agent?.calls, 2);
  await run({ ...base, threadIds: [] }, respond({ content: "新讨论" }));
  assert.doesNotMatch(
    JSON.stringify(calls.at(-1)),
    /共享空间|跳出案例，谈我的成长/,
  );
  assert.equal(
    adoptFollowup(db, { id: msg.agent!.id, confirm: true }).body,
    plan.action,
  );
});

test("跨行业召回仅使用已确认的私密记忆，撤销查询后不能调用", async (t) => {
  const { input, run, respond, db, time, calls, tools } = setup(t);
  const n = {
    id: "m",
    time,
    body: "养老机构由谁买单",
    kind: "随想",
    source: "小橘记忆",
  };
  db.write({
    ...db.read(),
    notes: [
      ...db.read().notes,
      n,
      { ...n, id: "pub", body: "公开的订阅例子", public: true },
      { ...n, id: "other", body: "诗词欣赏" },
    ],
  });
  const base = {
    ...input,
    thoughtId: "first",
    thoughtTime: time,
    discussionTools: true,
    q: "软件订阅能盈利吗",
  };
  const read = () =>
    respond(tools(["recall_memories", { query: "订阅盈利" }]), {
      content: "对照记忆 [1]",
    });
  const msg = await run(base, read());
  assert.match(JSON.stringify(calls[1]), /养老机构由谁买单/);
  assert.doesNotMatch(JSON.stringify(calls[1]), /诗词欣赏|公开的订阅例子/);
  assert.equal(msg.sources?.[0].id, "note:m");
  await run({ ...base, book: false }, read());
  assert.doesNotMatch(JSON.stringify(calls.slice(2)), /养老机构由谁买单/);
});

test("回看能力按时间对照意愿、实际作答与纠正，删除后不再召回", async (t) => {
  const { input, run, respond, db, time, calls, tools } = setup(t);
  const n = {
    id: "practice",
    body: "【能力练习】我想练习判断付费意愿",
    time,
    kind: "随想",
    source: "小橘记忆",
  };
  db.write({
    ...db.read(),
    notes: [
      n,
      {
        ...n,
        id: "actual",
        time: time + 20,
        kind: "复盘",
        source: "跟进结果",
        body: "酒店由公司买单，员工选择",
      },
      {
        ...n,
        id: "draft",
        time: time + 10,
        source: "助手跟进",
        checkOn: "2026-12-30",
        body: "分析订阅收入",
      },
    ],
  });
  const compare = () =>
    respond(tools(["review_capability", { query: "订阅收入" }]), {
      content: "对照 [1] [2]",
    });
  await run(input, compare());
  const evidence = JSON.parse(calls[1].messages.at(-1)!.content);
  assert.equal(evidence.length, 2);
  assert.match(evidence[0].excerpt, /付费意愿/);
  assert.match(evidence[1].excerpt, /公司买单/);
  db.write({ ...db.read(), notes: [n] });
  await run(input, compare());
  assert.doesNotMatch(JSON.stringify(calls.slice(2)), /公司买单/);
});
