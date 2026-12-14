// Build first. Never connect to a running workspace, a real model or a user's browser.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, webkit } from "playwright";

const engine = process.env.ZHIXING_UI_ENGINE === "webkit" ? webkit : chromium;
const temp = mkdtempSync(join(tmpdir(), "zhixing-ui-"));
const shots = process.env.ZHIXING_UI_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

// A local stand-in exercises the normal authorization, scheduling and feedback path.
let calls = 0;
const assignment = "散会前，请接手的人说一下第一版什么时候可以一起看。";
const updated = "原来双方都在等，下一步要明确谁先动笔。";
const provider = createServer(async (req, res) => {
  let json = "";
  for await (const chunk of req) json += chunk;
  const { messages } = JSON.parse(json);
  let content = "模型连接正常";
  if (messages[0].content.includes("私人老师"))
    content = "先按相关程度分配权重，再汇总信息。";
  if (messages[0].content.includes("长期成长教练")) {
    const data = JSON.parse(messages[1].content);
    calls++;
    content = JSON.stringify({
      understanding: data.feedback ? updated : "会上点头不一定代表有人接手。",
      reason: "上次开会时没有约定负责人和时间。",
      action: assignment,
      verify: "对方能否说出负责人和交付时间？",
      evidence: [1, 2],
    });
  }
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(
    JSON.stringify({ choices: [{ message: { role: "assistant", content } }] }),
  );
});

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "0"],
  {
    env: {
      ...process.env,
      ZHIXING_DB: join(temp, "test.db"),
      ZHIXING_MODEL_FILE: join(temp, "model.json"),
      ZHIXING_MODEL_MODE: "",
      ZHIXING_ORIGIN: "",
      AI_KEY: "",
      AI_BASE_URL: "",
      AI_MODEL: "",
    },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
const exit = once(server, "exit");
let browser;
const errors = [];
const button = (root, name) => root.getByRole("button", { name, exact: true });
const visible = (target) => target.waitFor({ state: "visible" });
const letter = (page) => page.getByRole("region", { name: "今日来信" });
const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true });
async function until(predicate, message) {
  for (let i = 0; i < 60; i++) {
    if (await predicate()) return;
    await delay(100);
  }
  assert.fail(message);
}

async function shot(page, name, fullPage = false) {
  await page.mouse.move(1, 1);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    await Promise.all(
      [...document.images]
        .filter((i) => i.getClientRects().length)
        .map((i) => i.decode()),
    );
  });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 1,
    ),
    false,
    name + " 应无横向溢出",
  );
  if (shots)
    await page.screenshot({
      path: join(shots, name + ".png"),
      animations: "disabled",
      fullPage,
    });
}

try {
  const baseURL = await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("启动超时，请先构建")),
      15000,
    );
    server.stdout.on("data", (chunk) => {
      const url = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/);
      if (url) {
        clearTimeout(timeout);
        resolve(url[0]);
      }
    });
  });
  browser = await engine.launch();
  // Deterministic request failures use routing. A separate touch context
  // below keeps the real service worker enabled for the offline check.
  const ctx = await browser.newContext({
    baseURL,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  ctx.setDefaultTimeout(6000);
  ctx.on("page", (page) =>
    page.on("pageerror", (err) => errors.push(err.message)),
  );
  const mobile = await ctx.newPage();
  await mobile.setViewportSize({ width: 390, height: 844 });
  await mobile.goto("/app");
  await visible(button(mobile, "登录书房"));
  await visible(button(letter(mobile), "拆开来信"));
  await shot(mobile, "guest");
  await button(letter(mobile), "拆开小橘的信").click();
  await letter(mobile).getByRole("group").getByRole("button").first().click();
  await button(letter(mobile), "看看回礼").click();
  await visible(mobile.getByText("体验结束，未保存"));
  await button(letter(mobile), "再试一次").click();
  assert.equal((await ctx.request.get("/api/mobile")).status(), 401);
  const headers = { Origin: baseURL };
  const api = async (path, data) => {
    const response = await ctx.request.fetch("/api/" + path, {
      method: data ? "POST" : "GET",
      data,
      headers,
    });
    assert.equal(response.ok(), true, path + " " + response.status());
    return response.json();
  };
  await api("auth", {
    action: "setup",
    username: "tester",
    password: "isolated browser test",
  });
  const state = async () => (await api("state")).state;
  const seed = async (notes) => {
    const r = await ctx.request.put("/api/state", {
      headers,
      data: { ...(await state()), name: "小满", notes },
    });
    assert.equal(r.status(), 204);
  };
  // Empty books, a failed growth request, and a changing priority must all
  // leave a usable screen. Only the synthetic page is ever seeded.
  const topic = "我想了解下transformer这个底层原理";
  await seed([
    {
      id: "study",
      kind: "随想",
      body: topic,
      source: "测试",
      time: Date.now() - 10000,
      public: false,
    },
    {
      id: "old",
      kind: "复盘",
      followUpId: "study",
      body: "和下面有什么关系？",
      source: "旧回信",
      time: Date.now(),
      public: false,
    },
  ]);
  await mobile.setViewportSize({ width: 320, height: 568 });
  await mobile.reload();
  await visible(heading(mobile, topic));
  await visible(letter(mobile).getByText(/未接入模型/));
  assert.doesNotMatch(
    await letter(mobile).innerText(),
    /亲眼观察|试过之后|寄出回信/,
  );
  await shot(mobile, "study-phone", true);
  const step = button(letter(mobile), "看看 Q、K、V 怎么算");
  const rect = await step.boundingBox();
  assert.ok(
    rect.y + rect.height <=
      (await mobile.getByRole("navigation").boundingBox()).y,
  );
  await step.click();
  await visible(letter(mobile).getByText(/softmax/));
  await button(letter(mobile), "考考我").click();
  await letter(mobile).getByText("对照思路").click();
  await visible(letter(mobile).getByText(/提示电脑设备/));
  await button(letter(mobile), "保存这段问答").click();
  await visible(letter(mobile).getByText("已存入私密思考"));
  assert.equal((await state()).notes[0].kind, "随想");
  const recap = "上下文会改变同一个字的表示。";
  await letter(mobile).getByRole("textbox").fill(recap);
  await button(letter(mobile), "歇一歇").click();
  await button(letter(mobile), "继续学习").click();
  assert.equal(await letter(mobile).getByRole("textbox").inputValue(), recap);
  await button(letter(mobile), "记下我的理解").click();
  await visible(letter(mobile).getByText("已存入私密思考"));
  const insight = (await state()).notes[0];
  assert.equal(insight.body, recap);
  assert.equal(insight.public, false);
  assert.match(insight.source, /我的理解/);
  await shot(mobile, "study-recap", true);
  await mobile.setViewportSize({ width: 390, height: 844 });
  await seed([]);
  await mobile.reload();
  await visible(button(letter(mobile), "拆开来信"));
  await visible(button(mobile, "我的书房"));
  await shot(mobile, "empty-letter");
  await button(mobile, "判断足迹").click();
  await visible(mobile.getByText(/没有可对照的记录/));
  await shot(mobile, "empty-trail");
  await button(mobile, "去看今日来信").click();
  await visible(button(letter(mobile), "拆开来信"));
  await seed([
    {
      id: "long",
      kind: "问题",
      body: "先弄清楚这个问题？" + "一".repeat(11990),
      time: Date.now() - 86400000,
      source: "模拟长内容",
      hypothesis: "这一行应该放在哪里？" + "abc".repeat(1280),
      public: false,
    },
  ]);
  await mobile.setViewportSize({ width: 320, height: 568 });
  await mobile.route("**/api/growth**", (route) =>
    route.fulfill({ status: 503 }),
  );
  await mobile.goto("/app");
  await visible(letter(mobile).getByText(/没有读到成长记录/));
  await visible(letter(mobile).getByText(/先弄清楚/));
  await shot(mobile, "long");
  const smallButton = await button(letter(mobile), "拆开来信").boundingBox();
  assert.ok(
    smallButton.y + smallButton.height <=
      (await mobile.getByRole("navigation").boundingBox()).y,
    "长标题也能在首屏拆信",
  );
  const retry = await button(letter(mobile), "重试").boundingBox();
  assert.ok(
    retry.y >= 0 &&
      retry.y + retry.height <=
        (await mobile.getByRole("navigation").boundingBox()).y,
    "读取失败时重试按钮不能被底栏挡住",
  );
  await mobile.unroute("**/api/growth**");
  await button(letter(mobile), "重试").click();
  await button(letter(mobile), "重试").waitFor({ state: "hidden" });
  await button(letter(mobile), "展开全文").click();
  await visible(button(letter(mobile), "收起"));
  await shot(mobile, "long-expanded");
  await button(letter(mobile), "收起").click();
  await button(letter(mobile), "写下结果").click();
  const unfinished = letter(mobile).getByRole("textbox", { name: "写下结果" });
  await unfinished.fill("昨天的想法留在昨天。");
  await shot(mobile, "long-reply");
  const writingBounds = await unfinished.boundingBox();
  assert.ok(
    writingBounds.y >= 0 &&
      writingBounds.y + writingBounds.height <=
        (await mobile.getByRole("navigation").boundingBox()).y,
    "长判断不能挤出输入框",
  );
  await seed([]);
  await mobile.evaluate(() => window.dispatchEvent(new Event("focus")));
  const oldDraft = mobile.getByRole("textbox", { name: "上次的回信" });
  await visible(oldDraft);
  assert.equal(await oldDraft.inputValue(), "昨天的想法留在昨天。");
  await shot(mobile, "old-draft");
  await button(mobile, "存为私密随想").click();
  await visible(button(letter(mobile), "拆开来信"));
  const recovered = (await state()).notes[0];
  assert.equal(recovered.body, "昨天的想法留在昨天。");
  assert.ok(!recovered.followUpId && !recovered.public);
  await mobile.setViewportSize({ width: 390, height: 844 });
  await seed([
    {
      id: "meeting",
      kind: "问题",
      body: "大家在会上都说没问题，就算分工清楚了吗？",
      hypothesis: "如果散会前问一句，大家能说清负责人和时间。",
      time: Date.now() - 86400000,
      source: "沟通复盘",
      public: false,
    },
    {
      id: "agent:10000000-bbca-4947-a1c0-3c33c8feae72",
      checkOn: "2099-01-01",
      source: "助手跟进",
      body: "核对小组的排班表",
      kind: "问题",
      time: Date.now() - 800000,
      public: false,
      hypothesis: "是否有人主动领走跟进？",
    },
  ]);
  await mobile.reload();
  await visible(button(mobile, "我的书房"));
  const desktop = await ctx.newPage();
  await desktop.setViewportSize({ width: 1440, height: 920 });
  await desktop.goto("/");
  await visible(button(desktop, "记问题 / 思考"));
  await visible(letter(mobile).getByText(/大家在会上都说/));
  await visible(letter(desktop).getByText(/大家在会上都说/));
  await shot(mobile, "mobile");
  await shot(desktop, "desktop");
  await shot(desktop, "desktop-full", true);
  await shot(mobile, "mobile-full", true);
  await desktop.keyboard.press("Tab");
  await button(letter(desktop), "拆开来信").focus();
  await shot(desktop, "keyboard");
  await desktop.keyboard.press("Enter");
  await visible(letter(desktop).getByText(/你听到的回答/));
  await shot(desktop, "choices-desk");
  await button(letter(desktop), "收起").click();
  await button(letter(desktop), "写下结果").click();
  const write = letter(desktop).getByRole("textbox", { name: "写下结果" });
  await visible(write);
  assert.equal(
    await write.evaluate((node) => node === document.activeElement),
    true,
    "直接写回信应聚焦输入框",
  );
  await button(letter(desktop), "取消").click();
  await visible(button(letter(desktop), "拆开来信"));
  await button(letter(desktop), "歇一歇").focus();
  await desktop.keyboard.press("Enter");
  for (let i = 1; i <= 3; i++) {
    const star = button(letter(desktop), "接住第" + i + "颗星");
    await until(
      () => star.evaluate((n) => n === document.activeElement),
      "键盘焦点应该跟着剩余星星走",
    );
    await desktop.keyboard.press("Enter");
  }
  await visible(heading(desktop, "嘘，小橘做了个好梦。"));
  await shot(desktop, "rest-desk");
  await button(letter(desktop), "继续拆信").click();
  await button(letter(desktop), "收起").click();
  for (const width of [1024, 768, 390, 320]) {
    await desktop.setViewportSize({ width, height: 880 });
    await shot(desktop, "desk-" + width);
  }
  await button(desktop, "菜单").click();
  await visible(button(desktop, "收起菜单"));
  assert.ok(
    await button(desktop, "今日").evaluate((n) => document.activeElement === n),
    "打开抽屉时应落在当前页",
  );
  await desktop.keyboard.press("Escape");
  await button(desktop, "收起菜单").waitFor({ state: "hidden" });
  assert.ok(
    await button(desktop, "菜单").evaluate((n) => document.activeElement === n),
    "关闭后回到菜单按钮",
  );
  await desktop.setViewportSize({ width: 1440, height: 920 });
  await mobile.setViewportSize({ width: 320, height: 568 });
  await shot(mobile, "small");
  const cta = await button(letter(mobile), "拆开来信").boundingBox();
  const dock = await mobile.getByRole("navigation").boundingBox();
  assert.ok(
    cta.height >= 44 && cta.y + cta.height <= dock.y,
    "首屏可以直接拆信",
  );
  await mobile.setViewportSize({ width: 390, height: 844 });
  await button(letter(mobile), "歇一歇").click();
  await shot(mobile, "rest");
  for (const i of [2, 1, 3])
    await button(letter(mobile), "接住第" + i + "颗星").click();
  await visible(heading(mobile, "嘘，小橘做了个好梦。"));
  assert.equal((await state()).notes.length, 2);
  await button(letter(mobile), "继续拆信").click();
  await visible(letter(mobile).getByText(/谁来做，哪天/));
  await shot(mobile, "choices");
  await button(letter(mobile), "「我以为是你来做。」").click();
  const details = letter(mobile).getByRole("textbox", { name: "补充细节" });
  await details.fill("到散会才发现，两个同事都在等对方先写。");
  await button(mobile, "成长").click();
  await visible(heading(mobile, "成长"));
  assert.match(
    await mobile.getByRole("textbox", { name: "补充细节" }).inputValue(),
    /两个同事/,
  );
  await shot(mobile, "growth-practice");
  await button(mobile, "探索").click();
  await visible(mobile.getByRole("searchbox"));
  await button(mobile, "今日").click();
  assert.match(await details.inputValue(), /两个同事/);
  await shot(mobile, "reply");
  await button(letter(mobile), "寄出回信").click();
  await visible(letter(mobile).getByText("已存入私密思考", { exact: true }));
  assert.equal(new URL(mobile.url()).pathname, "/app");
  assert.equal(
    await button(letter(mobile), "展开全文").count(),
    0,
    "短回信可直接读完",
  );
  await shot(mobile, "reward");
  await button(letter(mobile), "歇一歇").click();
  await button(letter(mobile), "回到岸边").click();
  await visible(letter(mobile).getByText("已存入私密思考", { exact: true }));
  await button(letter(mobile), "放一盏灯").click();
  await visible(letter(mobile).getByText(/把今天的辛苦/));
  await shot(mobile, "lantern");
  const saved = (await state()).notes.filter((n) => n.followUpId === "meeting");
  assert.equal(saved.length, 1);
  assert.equal(saved[0].public, false);
  assert.match(saved[0].body, /两个同事/);
  assert.doesNotMatch(JSON.stringify(await api("public")), /散会|两个同事/);
  await desktop.reload();
  await visible(letter(desktop).getByText("已存入私密思考", { exact: true }));
  await button(desktop, "成长").click();
  await visible(desktop.getByRole("heading", { name: "判断足迹" }));
  await button(desktop, "90 天").click();
  await shot(desktop, "trail");
  await button(mobile, "成长").click();
  await visible(heading(mobile, "成长"));
  await button(mobile, "判断足迹").click();
  await visible(heading(mobile, "判断足迹"));
  await shot(mobile, "trail-phone");
  await button(mobile, "当下练习").click();
  await mobile.getByRole("button", { name: /知行助手/ }).click();
  await button(mobile, "记录结果").click();
  assert.equal(new URL(mobile.url()).pathname, "/app/growth");
  const review = mobile.getByRole("textbox", { name: "实践结果" });
  await review.fill("有同事认领了。");
  await button(mobile, "保存复盘").click();
  await visible(mobile.getByText(/我的结果 · 有同事/));
  assert.ok((await state()).notes[0].followUpId.startsWith("agent:"));
  // The phone captures stay private and can be overridden.
  await button(mobile, "快记").click();
  await mobile
    .getByRole("textbox", { name: "快记内容" })
    .fill("为什么每次都是我在催进度？");
  await shot(mobile, "capture");
  const captureSaved = mobile.waitForResponse(
    (r) => r.url().endsWith("/api/mobile") && r.request().method() === "POST",
  );
  await button(mobile, "保存快记").click();
  assert.ok((await captureSaved).ok());
  await visible(button(mobile, "查看刚才的思考"));
  assert.equal((await state()).notes[0].kind, "问题");
  await button(mobile, "探索").click();
  const query = mobile.getByRole("searchbox");
  await visible(query);
  await shot(mobile, "explore");
  await mobile
    .getByRole("combobox", { name: "文章主题" })
    .selectOption("酒店商业");
  await query.fill("酒店");
  await mobile
    .locator("section button")
    .filter({ hasText: "酒店" })
    .first()
    .click();
  await visible(button(mobile, "就这篇问"));
  const excerpt = mobile.getByRole("textbox", { name: "随文思考内容" });
  await excerpt.fill("读到这里我想到了另一种定价。");
  await shot(mobile, "reader");
  const saveBounds = await button(mobile, "保存思考").boundingBox();
  assert.ok(
    saveBounds.y + saveBounds.height <=
      (await mobile.getByRole("navigation").boundingBox()).y,
    "保存思考不能被底栏盖住",
  );
  await button(mobile, "就这篇问").click();
  await visible(mobile.getByText(/附带《/));
  await shot(mobile, "assistant");
  const question = mobile.getByRole("textbox", { name: "向知行提问" });
  await question.fill("如何估计退订带来的真实变化？");
  await button(mobile, "返回阅读").click();
  assert.match(await excerpt.inputValue(), /另一种定价/);
  await button(mobile, "就这篇问").click();
  assert.match(await question.inputValue(), /退订带来/);
  await mobile.getByRole("button", { name: /附带《/ }).click();
  await mobile.goBack();
  await visible(button(mobile, "就这篇问"));
  await button(mobile, "就这篇问").click();
  await visible(question);
  assert.equal(await mobile.getByRole("button", { name: /附带《/ }).count(), 0);
  await button(mobile, "返回阅读").click();
  await button(mobile, "保存思考").click();
  await visible(mobile.getByText(/带上了这篇的出处/));
  assert.match((await state()).notes[0].source, /酒店/);
  await mobile.goBack();
  await visible(query);
  assert.equal(await query.inputValue(), "酒店");
  assert.equal(
    await mobile.getByRole("combobox", { name: "文章主题" }).inputValue(),
    "酒店商业",
  );
  await button(mobile, "成长").click();
  await button(mobile, "我的思考").click();
  const archive = mobile.getByRole("searchbox", { name: "搜索思考" });
  await archive.fill("两个同事");
  await visible(mobile.getByText(/两个同事/).first());
  await shot(mobile, "archive");
  await button(mobile, "今日").click();
  await button(mobile, "夜航").click();
  await visible(mobile.getByRole("region", { name: "夜航" }));
  await shot(mobile, "voyage");
  await button(mobile, "阅读").click();
  await visible(mobile.getByText("今日短读"));
  await shot(mobile, "reading");
  await button(mobile, "来信").click();
  await visible(letter(mobile));
  // Concurrent edits and a failed response must not replace an unrelated snapshot.
  await button(desktop, "今日").click();
  const quick = desktop.getByRole("textbox", { name: "快记内容" });
  await quick.fill("我认为应先收集反例");
  await desktop.route(
    "**/api/mobile",
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  await quick.press("Control+Enter");
  await visible(desktop.getByText("还没保存，文字已保留。"));
  await shot(desktop, "retry");
  assert.equal(await quick.inputValue(), "我认为应先收集反例");
  await button(desktop, "保存快记").click();
  await visible(desktop.getByText("已存入私密思考。", { exact: true }));
  const merged = (await state()).notes;
  assert.equal(merged.filter((n) => n.body === "我认为应先收集反例").length, 1);
  assert.ok(merged.some((n) => n.body.includes("另一种定价")));
  await button(desktop, "感知").click();
  const findBook = desktop.getByRole("searchbox", { name: "搜索短读与藏书" });
  await findBook.fill("酒店");
  await desktop
    .getByRole("combobox", { name: "文章主题" })
    .selectOption("酒店商业");
  await visible(desktop.getByText("1 条", { exact: true }));
  await button(desktop, "未读").click();
  await visible(button(desktop, "查看全部文章"));
  await button(desktop, "查看全部文章").click();
  assert.equal(await findBook.inputValue(), "");
  await shot(desktop, "library-all");
  await findBook.fill("酒店");
  await shot(desktop, "library");
  await desktop.locator(".item .story").first().click();
  const reader = desktop.getByRole("dialog");
  await visible(reader);
  assert.equal(await reader.evaluate((n) => n.scrollTop), 0);
  await reader
    .getByRole("textbox", { name: "随文思考内容" })
    .fill("阅读时想到的异常样本。");
  await shot(desktop, "reader-desk");
  await button(reader, "就这篇问").click();
  await visible(button(desktop, "返回阅读"));
  const deskQuestion = desktop.getByRole("textbox", { name: "向知行提问" });
  await deskQuestion.fill("只保留我输入的价格问题。");
  await desktop.getByRole("button", { name: /附带《/ }).click();
  await button(desktop, "返回阅读").click();
  await visible(reader);
  await button(reader, "就这篇问").click();
  await visible(deskQuestion);
  assert.equal(await deskQuestion.inputValue(), "只保留我输入的价格问题。");
  assert.equal(
    await desktop.getByRole("button", { name: /附带《/ }).count(),
    0,
    "不能悄悄恢复用户移除的原文",
  );
  await button(desktop, "返回阅读").click();
  await visible(reader);
  assert.match(
    await reader.getByRole("textbox", { name: "随文思考内容" }).inputValue(),
    /异常样本/,
  );
  await button(reader, "展开完整笔记").click();
  await visible(button(reader, "保存至内院"));
  assert.ok(
    await reader
      .locator("textarea")
      .evaluateAll((fields) =>
        fields.some((field) => field.value.includes("异常样本")),
      ),
  );
  await button(reader, "保存至内院").click();
  await visible(button(reader, "就这篇问"));
  await reader.press("Escape");
  assert.equal(await findBook.inputValue(), "酒店");
  await button(desktop, "学习").click();
  await visible(heading(desktop, "今日研习"));
  await shot(desktop, "learn");
  await button(desktop, "开始练习").click();
  const journal = reader.getByRole("textbox", { name: "研习笔记内容" });
  await journal.fill("第一节的想法");
  await button(reader, "练习 2").click();
  assert.equal(await journal.inputValue(), "");
  await button(reader, "练习 1").click();
  assert.equal(await journal.inputValue(), "第一节的想法");
  await button(reader, "保存笔记").click();
  await visible(reader.getByText(/已私密保存/));
  await reader.press("Escape");
  await button(desktop, "思考").click();
  const findNote = desktop.getByRole("searchbox", { name: "搜索思考" });
  await findNote.fill("异常样本");
  await visible(desktop.getByText(/阅读时想到/));
  await shot(desktop, "notes");
  await desktop
    .getByRole("combobox", { name: "思考分类" })
    .selectOption("随想");
  await visible(desktop.getByText(/阅读时想到/));
  await findNote.fill("找不到的记忆");
  await visible(desktop.getByText(/没有找到/));
  await button(desktop, "清空搜索").click();
  assert.equal(await findNote.inputValue(), "");
  // The model stub is only enabled in the disposable database.
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  const modelRequest = {
    baseUrl: "http://127.0.0.1:" + provider.address().port + "/v1",
    model: "mock-model",
    key: "ui-only-key",
    version: (await api("model")).version,
  };
  const test = await api("model", { ...modelRequest, action: "test" });
  const model = await api("model", {
    ...modelRequest,
    action: "save",
    verification: test.verification,
  });
  const classroom = await ctx.newPage();
  await classroom.setViewportSize({ width: 1440, height: 920 });
  await classroom.goto("/");
  const lesson = letter(classroom);
  await button(lesson, "我想提问").click();
  const lessonInput = lesson.getByRole("textbox");
  await lessonInput.fill(topic);
  await button(lesson, "读 Transformer 入门").click();
  await visible(lesson.getByText(/mock-model/));
  await shot(classroom, "study-desk");
  const follow = "具体怎么算？";
  await lessonInput.fill(follow);
  await classroom.route(
    "**/api/chat",
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  await button(lesson, "发送追问").click();
  await visible(lesson.getByText(/还没收到回答/));
  assert.equal(await lessonInput.inputValue(), follow);
  const sent = classroom.waitForRequest("**/api/chat");
  await button(lesson, "发送追问").click();
  const payload = (await sent).postDataJSON();
  assert.equal(payload.q, follow);
  assert.match(payload.material, /苹果/);
  assert.doesNotMatch(payload.material, /亲眼观察|会议|和下面有什么关系/);
  await visible(lesson.getByText(/先按相关程度/));
  await lessonInput.fill("再讲一遍");
  await lesson.getByRole("button", { name: /移除/ }).click();
  const single = classroom.waitForRequest("**/api/chat");
  await button(lesson, "发送追问").click();
  assert.equal((await single).postDataJSON().material, "");
  await visible(heading(classroom, "再讲一遍"));
  await button(lesson, "换个问题").click();
  const newTopic = "什么是贝叶斯定理？";
  await lessonInput.fill(newTopic);
  await button(lesson, "请小橘讲解").focus();
  const clean = classroom.waitForRequest("**/api/chat");
  await classroom.keyboard.press("Enter");
  const fresh = (await clean).postDataJSON();
  assert.equal(fresh.q, newTopic);
  assert.equal(fresh.material, "");
  assert.equal(fresh.growthRev, undefined);
  await visible(heading(classroom, newTopic));
  await classroom.close();
  await api("growth", {
    action: "enable",
    goal: "说清楚一起做事的分工",
    modelVersion: model.version,
    consent: true,
    rev: (await api("growth")).rev,
  });
  await until(async () => {
    const result = await api("growth");
    assert.notEqual(result.status, "error", result.error);
    return result.today?.action === assignment;
  }, "今日行动应已生成");
  const daily = (await api("growth")).today;
  await mobile.reload();
  await desktop.reload();
  await visible(heading(desktop, assignment));
  await visible(heading(mobile, assignment));
  await shot(desktop, "daily");
  await shot(mobile, "daily-phone");
  assert.ok(
    await heading(mobile, assignment).evaluate((title) => {
      const nodes = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
      while (nodes.nextNode()) {
        const node = nodes.currentNode;
        const i = node.textContent.indexOf("第一版");
        if (i < 0) continue;
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 3);
        return range.getClientRects().length === 1;
      }
      return false;
    }),
    "标题中的序数和单位应当连在一起",
  );
  await button(letter(mobile), "拆开来信").click();
  await button(letter(mobile), "纠正判断").click();
  const correction = letter(mobile).getByRole("textbox", { name: "纠正判断" });
  await correction.fill("上周没有安排这个会。");
  await button(mobile, "成长").click();
  await visible(heading(mobile, "成长"));
  await visible(mobile.getByRole("textbox", { name: "纠正判断" }));
  await shot(mobile, "growth-correction");
  const editorBounds = await mobile
    .getByRole("textbox", { name: "纠正判断" })
    .boundingBox();
  const navBounds = await mobile.getByRole("navigation").boundingBox();
  assert.ok(
    editorBounds.y >= 0 && editorBounds.y + editorBounds.height <= navBounds.y,
    "底栏不能压住编辑框",
  );
  await button(mobile, "今日").click();
  await visible(correction);
  assert.match(await correction.inputValue(), /上周/);
  await ctx.setOffline(true);
  await visible(button(letter(mobile), "暂存纠正"));
  await visible(letter(mobile).getByText(/同步后用于自动成长复核/));
  await shot(mobile, "offline-correction");
  await ctx.setOffline(false);
  await visible(button(letter(mobile), "保存纠正"));
  assert.equal(calls, 1, "翻看来信与填写草稿不触发额外生成");
  await button(letter(mobile), "保存纠正").click();
  await until(
    async () => (await api("growth")).today?.applied === "纠正",
    "纠正被用于复核",
  );
  assert.equal((await state()).notes[0].kind, "随想");
  await button(letter(mobile), "有点意外").click();
  await details.fill("小组两边都在等。");
  await ctx.setOffline(true);
  await visible(letter(mobile).getByText(/同步后用于自动成长复核/));
  await shot(mobile, "offline-editor");
  await button(letter(mobile), "暂存回信").click();
  await visible(
    letter(mobile).getByText("已暂存到本机，联网后同步", { exact: true }),
  );
  await shot(mobile, "offline");
  await button(mobile, "快记").click();
  await visible(mobile.getByText(/待同步 · 1/));
  await button(mobile, "今日").click();
  await visible(
    letter(mobile).getByText("已暂存到本机，联网后同步", { exact: true }),
  );
  assert.equal(calls, 2);
  await ctx.setOffline(false);
  await visible(letter(mobile).getByText("已存入私密思考", { exact: true }));
  await until(
    async () => (await api("growth")).today?.applied === "复盘",
    "恢复连接后同步，服务端复核",
  );
  assert.equal(calls, 3);
  assert.equal(
    (await state()).notes.filter(
      (n) => n.followUpId === daily.id && n.kind === "复盘",
    ).length,
    1,
  );
  await desktop.reload();
  await visible(letter(desktop).getByText(/小组两边/));
  await button(letter(desktop), "查看依据").click();
  await visible(heading(desktop, assignment));
  await visible(desktop.getByText(updated, { exact: true }).first());
  await shot(desktop, "growth-review");
  assert.doesNotMatch(
    JSON.stringify(await api("public")),
    /小组两边|说清楚一起|等对方/,
  );
  // Independent touch viewport. Clock only changes the UI date. No real model or private workspace.
  const phone = await browser.newContext({
    baseURL,
    storageState: await ctx.storageState(),
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  phone.setDefaultTimeout(6500);
  const touch = await phone.newPage();
  touch.on("pageerror", (error) => errors.push(error.message));
  await touch.goto("/app");
  await visible(letter(touch).getByText(/小组两边/));
  await button(letter(touch), "放一盏灯").tap();
  await visible(heading(touch, "把今天的辛苦，交给晚风带走吧。"));
  assert.equal(
    await touch.evaluate(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
    false,
  );
  if (shots) {
    await touch.waitForTimeout(750);
    await touch.screenshot({ path: join(shots, "touch.png"), scale: "css" });
  }
  if (engine === chromium) {
    await touch.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
    );
    const cached = await touch.evaluate(async () =>
      (
        await Promise.all(
          (await caches.keys()).map(async (key) =>
            (await (await caches.open(key)).keys()).map(
              (r) => new URL(r.url).pathname,
            ),
          ),
        )
      ).flat(),
    );
    assert.ok(cached.includes("/mobile/offline.html"));
    assert.ok(
      cached.every((path) => path.startsWith("/mobile/")),
      "不缓存 API 或私密页面",
    );
    await phone.setOffline(true);
    await touch.reload();
    await visible(heading(touch, "离线快记"));
    assert.doesNotMatch(
      await touch.locator("body").innerText(),
      /接手的人|小组两边/,
    );
    await touch.getByRole("textbox").fill("离线重新打开的自选记录。");
    await button(touch, "暂存到这台设备").tap();
    await visible(touch.getByText(/已暂存在本机/));
    await phone.setOffline(false);
    await touch.goto("/app/capture");
    await visible(button(touch, "同步到书房"));
    assert.equal(
      (await state()).notes.some((n) => n.body.includes("离线重新打开")),
      false,
    );
    await button(touch, "同步到书房").tap();
    await until(
      async () =>
        (await state()).notes.filter((n) => n.body.includes("离线重新打开"))
          .length === 1,
      "确认后只追加一次",
    );
  }
  await phone.close();
  // An explicit logout can be cancelled before discarding unsaved work.
  await button(mobile, "快记").click();
  const pending = mobile.getByRole("textbox", { name: "快记内容" });
  await pending.fill("仍是草稿，尚未提交。");
  await button(mobile, "我的").click();
  const prompt = mobile.waitForEvent("dialog");
  const logout = button(mobile, "退出登录").click();
  const dialog = await prompt;
  assert.match(dialog.message(), /未保存/);
  await dialog.dismiss();
  await logout;
  await button(mobile, "快记").click();
  assert.equal(await pending.inputValue(), "仍是草稿，尚未提交。");
  await pending.fill("");
  // This tab cannot reach the auth endpoint. It must still lock on logout.
  await desktop.route("**/api/auth", (route) => route.abort());
  await button(mobile, "我的").click();
  await button(mobile, "退出登录").click();
  await visible(button(mobile, "登录书房"));
  assert.equal((await ctx.request.get("/api/mobile")).status(), 401);
  await desktop.bringToFront();
  await visible(button(desktop, "步入私密内院").first());
  await desktop.unroute("**/api/auth");
  assert.doesNotMatch(
    await mobile.locator("body").innerText(),
    /小组两边|上周没有|等对方/,
  );
  await shot(desktop, "courtyard");
  await desktop.locator(".item .story").first().click();
  await visible(desktop.getByRole("dialog"));
  assert.doesNotMatch(
    await desktop.locator("body").innerText(),
    /小组两边|上周没有|等对方/,
  );
  await desktop.keyboard.press("Escape");
  assert.deepEqual(errors, []);
  console.log("PASS: 今日来信、原地回信、跨端足迹、私密快记、带出处提问与返回");
} finally {
  if (provider.listening) {
    provider.close();
    provider.closeAllConnections();
  }
  await browser?.close();
  if (server.exitCode === null) server.kill();
  await exit;
  rmSync(temp, { recursive: true, force: true });
}
