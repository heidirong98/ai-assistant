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
const rooms = "房间卖得更多，收入怎么少了？";
const longQuestion =
  "我想弄清楚，为什么卖出更多房间以后收入还会下降？" +
  "如果周末房价降低，预订量增加，还要考虑每个渠道不同的佣金、取消率和早餐成本。".repeat(
    7,
  );
const topicB = "上台时一紧张，脑子里就一片空白";
const teaching = [];
const planSteps = [
  { title: "量价关系", aim: "用房量和房价算出总收入" },
  { title: "保本房量", aim: "算出降价后至少要卖多少间" },
  { title: "渠道成本", aim: "把佣金和变动成本计入利润" },
];
function lessonReply({ action, q, material }) {
  if (q === topicB)
    return {
      answer: "先把开场缩成一句熟悉的话。",
      path: [
        { title: "准备开场", aim: "不看稿说出第一句" },
        { title: "找回线索", aim: "卡顿后用关键词接上" },
      ],
      quiz: "试着说出第一句。",
    };
  if (q === "我今天只想安静坐会儿")
    return { answer: "好，我们就安静坐一会儿。", pause: true, path: [] };
  if (q === "什么是贝叶斯定理？")
    return {
      answer: "贝叶斯定理用新的证据更新原来的判断。",
      path: [
        { title: "先验概率", aim: "给出一个起点" },
        { title: "更新判断", aim: "结合新证据修正概率" },
      ],
      quiz: "举一个先验的例子。",
    };
  if (action === "grade") {
    if (q === "先看房量")
      return {
        answer: "只看间数漏掉了每间价格。",
        quiz: "10 间每间 300 元，收入多少？",
        assessment: { grade: "retry", evidence: "你只提到了房量，还缺价格。" },
      };
    if (q === "不能只看房量，还要看价格")
      return {
        answer: "两个因素都找到了，再算一下乘积。",
        quiz: "80 间每间 400 元，收入是多少？",
        assessment: {
          grade: "partial",
          evidence: "你提到了价格，还没算出收入。",
        },
      };
    if (q === "80 乘 400 是 32000 元")
      return {
        answer: "计算正确。现在能判断销量增长能否抵消降价了。",
        quiz: "120 间，每间 280 元，收入会超过 32000 元吗？",
        assessment: {
          grade: "applied",
          evidence: "你用 80 乘 400 算出了 32000 元。",
        },
      };
  }
  if (action === "simplify")
    return {
      answer: "把每间房想成一个装着房费的信封。",
      quiz: "一共 10 个信封，每个 300 元，共有多少？",
    };
  if (action === "teach" && material.includes("本步：保本房量"))
    return {
      answer: "把目标收入除以新房价，再向上取整。",
      quiz: "卖 320 元一间，要卖多少间才能收到 32000 元？",
    };
  if (action === "follow")
    return {
      answer: "收入等于实际卖出的间数乘以平均房价。",
      quiz: "如果卖 90 间，每间 350 元，收入是多少？",
    };
  if (
    q === rooms &&
    material.includes("已在使用") &&
    material.includes("做渠道预算")
  )
    return {
      answer: "看收入变化时，把渠道占比和佣金也放进来。",
      path: [
        { title: "渠道净收入", aim: "算出佣金后的净额" },
        { title: "边际利润", aim: "估算增量利润" },
      ],
      quiz: "两个渠道佣金不同时，如何核对实际收益？",
    };
  if (q === rooms || q === longQuestion)
    return {
      answer:
        "降价的幅度超过了销量增长带来的收益。原来 80 间每间 400 元，共 32000 元。现在 90 间每间 350 元，共 31500 元，多卖 10 间仍少收 500 元。",
      path: planSteps,
      quiz: "卖出更多房间，为什么不一定多赚钱？",
    };
  return { answer: "没有对应的测试数据。" };
}

const reviews = [];
const discussions = [];
const structured = [
  "测试回答，先选择合适的方法。**先弄清目标和限制，再选解题工具。**这一步决定了后面需要什么材料。比如给几家店排送货路线，得先看每家店的收货时间和路程。",
  "**怎么选方法？**如果在意总路程，可以把路程作为优化目标。**最短路线也要满足送达时间。**路况变化时需要重新评估。",
  "**如何检验结果？** 换一组没有见过的地址，检查每一项约束。再对照同样条件下的原方案，确认优化效果。",
  "顺序是 **明确目标 → 选择方法 → 检验结果**。**只有满足约束，才可以比较两条路线。**",
].join("\n\n");
const comparison = [
  "### 两个概念",
  "| 概念 | 范围 | 例子 |",
  "| --- | --- | --- |",
  "| 总体 | 全部对象 | 全校学生 |",
  "| 样本 | 部分对象 | 随机抽取的学生 |",
  "",
  "- 明确范围",
  "- **检查偏差**",
  "",
  "> 抽取方法会影响估计。",
  "",
  "~~~txt",
  "甲 → 乙 → 丙 " + "example".repeat(18),
  "~~~",
].join("\n");
const provider = createServer(async (req, res) => {
  let json = "";
  for await (const chunk of req) json += chunk;
  const { messages } = JSON.parse(json);
  let content = "模型连接正常";
  if (messages[0].content.includes("正在与用户核对你对他的理解")) {
    reviews.push(JSON.parse(messages[1].content));
    content = JSON.stringify({
      understanding: "你希望先区分使用者与付款人。",
      uncertain: "这也适用于软件订阅吗？",
      refs: [1],
    });
  }
  if (messages[0].content.includes("正在和用户讨论一条笔记")) {
    const data = JSON.parse(messages[1].content);
    if (data.question === "记住我想练习的能力" && messages.length === 2) {
      const calls = [
        [
          "propose_memory",
          { kind: "能力练习", text: "讨论产品时，先问我谁付费。" },
        ],
        [
          "draft_followup",
          { action: "换个场景分析成本", verify: "能否独立指出支付方", days: 3 },
        ],
      ];
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          choices: [
            {
              message: {
                role: "assistant",
                content: null,
                tool_calls: calls.map(([name, args], i) => ({
                  id: "call" + i,
                  type: "function",
                  function: { name, arguments: JSON.stringify(args) },
                })),
              },
            },
          ],
        }),
      );
      return;
    }
    discussions.push(data);
    content = data.lastExchange
      ? "追问回复，先核对解题条件。"
      : data.question.includes("算法")
        ? structured
        : data.question.includes("样本")
          ? comparison
          : data.question.includes("先验")
            ? '一段普通文字。\n\n<img src="https://invalid.example/pixel">\n\n![插图](https://invalid.example/banner) [拒绝](javascript:void(0)) [参考](https://example.org/guide)'
            : "先看看房间空置时还有哪些成本。";
  }
  if (messages[0].content.includes("私人老师")) {
    const input = JSON.parse(messages[1].content);
    teaching.push(input);
    content = JSON.stringify(lessonReply(input));
  }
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
      ZHIXING_READING_FEEDS: "off",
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
  assert.equal(
    await letter(mobile)
      .getByRole("textbox", { name: "问题或笔记" })
      .inputValue(),
    topic,
  );
  await visible(letter(mobile).getByText(/未接入模型/));
  assert.doesNotMatch(
    await letter(mobile).innerText(),
    /亲眼观察|试过之后|寄出回信/,
  );
  await shot(mobile, "study-phone", true);
  // No external requests in this suite. The permanent guides should work
  // without RSS and without a model, including a disconnected first load.
  await button(mobile, "阅读").click();
  await visible(mobile.getByText("本地选读"));
  await visible(mobile.getByText(/未开启专栏更新/));
  assert.equal(
    await button(mobile, "近 7 天").getAttribute("aria-pressed"),
    "true",
  );
  await button(mobile, "经典与藏书").click();
  const related = mobile.getByRole("button", {
    name: /最近提问 · Transformer/,
  });
  await visible(related);
  const sourceLink = mobile.getByRole("link", { name: /打开原文/ });
  assert.match(
    await sourceLink.getAttribute("href"),
    /^https:\/\/(www\.3blue1brown\.com|arxiv\.org)\//,
  );
  assert.equal(await sourceLink.getAttribute("rel"), "noopener noreferrer");
  await shot(mobile, "reading-320");
  assert.match(
    await related.innerText(),
    /上下文怎样改变词义|模型怎么知道谁追谁/,
  );
  const firstTitle = await related.locator("strong").innerText();
  await related.click();
  await visible(mobile.getByText("知行导读"));
  const translationLink = mobile.getByRole("link", { name: /用 Google 翻译/ });
  const translatedURL = new URL(await translationLink.getAttribute("href"));
  assert.equal(translatedURL.hostname, "translate.google.com");
  assert.equal(translatedURL.searchParams.get("tl"), "zh-CN");
  assert.equal(
    await translationLink.getAttribute("rel"),
    "noopener noreferrer",
  );
  await visible(mobile.getByRole("link", { name: /对照读/ }));
  await shot(mobile, "paired-guide", true);
  await until(
    async () => (await state()).read.includes(firstTitle),
    "打开导读后应记为已读",
  );
  await button(mobile, "收藏").click();
  await visible(button(mobile, "已收藏"));
  await button(mobile, "返回").click();
  await visible(related);
  assert.equal(await related.locator("strong").innerText(), firstTitle);
  await button(mobile, "换一篇").click();
  assert.equal(await mobile.getByText(firstTitle, { exact: true }).count(), 0);
  await button(mobile, "来信").click();

  const deskPicks = await ctx.newPage();
  await deskPicks.route(
    "**/api/readings",
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  await deskPicks.goto("/");
  const selection = deskPicks
    .locator(".selected")
    .filter({ hasText: "今日选读" });
  await visible(button(selection, "重试更新"));
  await button(selection, "重试更新").click();
  await visible(selection.getByText("本地选读"));
  await button(selection, "经典与藏书").click();
  const group = () => selection.locator(".story strong").allInnerTexts();
  const titles = await group();
  assert.equal(titles.length, 3);
  assert.ok(!titles.includes(firstTitle));
  const change = button(selection, "换一组");
  await change.focus();
  for (let i = 0; i < 2; i++) {
    await deskPicks.keyboard.press("Enter");
    await until(
      async () => !(await group()).some((t) => titles.includes(t)),
      "换一组应避开旧组",
    );
    titles.push(...(await group()));
  }
  assert.equal(new Set(titles).size, 9);
  await selection.scrollIntoViewIfNeeded();
  await shot(deskPicks, "reading-desk");
  const newTopic = letter(deskPicks).getByRole("textbox", {
    name: "问题或笔记",
  });
  await newTopic.fill("贝叶斯定理");
  await visible(selection.getByText(/当前提问 · 贝叶斯/).first());
  await visible(
    selection.getByText(
      /同一条证据，放在两个人群|同一条证据，放在两个不同的人群/,
    ),
  );
  await newTopic.fill("小提琴指法");
  await visible(selection.getByText(/暂时没有匹配当前问题/));
  await newTopic.fill(topic);
  await button(deskPicks, "感知").click();
  await button(deskPicks, "已收藏").click();
  await visible(deskPicks.getByText(firstTitle, { exact: true }));
  await deskPicks.close();

  // Current and older articles use the same local fixture on every date.
  const fresh = await ctx.newPage();
  const dateAgo = (days) =>
    new Date(Date.now() - days * 86400000).toLocaleDateString("sv-SE", {
      timeZone: "Asia/Shanghai",
    });
  const example = {
    title:
      "Reasoning system guides LLMs to choose the best problem-solving strategy",
    origin: {
      site: "MIT News · 研究",
      kind: "摘要",
      selection: "专栏筛选",
      date: dateAgo(1),
      url: "https://news.mit.edu/2026/reasoning-system-guides-llms-choose-best-problem-solving-strategy-1210",
    },
    img: 0,
    desc: "An example.",
    body: ["An example."],
    angle: "举例",
    tag: "AI 前沿",
    ask: "如何验证？",
  };
  await fresh.route("**/api/readings", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 204 })
      : route.fulfill({
          json: {
            sources: [{ site: example.origin.site, updated: dateAgo(0) }],
            seen: [],
            items: [
              example,
              {
                ...example,
                title: "较早的对照文章",
                angle: "另一种方法",
                origin: {
                  ...example.origin,
                  url: "https://news.mit.edu/2026/older",
                  date: dateAgo(15),
                },
              },
            ],
          },
        }),
  );
  await fresh.goto("/");
  const shelf = fresh.locator(".selected").filter({ hasText: "今日选读" });
  const exampleTitle = shelf.getByText("怎样让大语言模型选对解题策略？");
  await visible(exampleTitle);
  assert.equal(await shelf.locator(".story").count(), 1);
  await button(shelf, "近 30 天").click();
  await visible(shelf.getByText("较早的对照文章"));
  await button(shelf, "近 7 天").click();
  await exampleTitle.click();
  await visible(fresh.getByText(/AlgoPilot 先引导/));
  await fresh.getByText("对照英文摘要").click();
  await visible(fresh.getByText(example.title, { exact: true }).first());
  await shot(fresh, "bilingual");
  let translations = 0;
  await fresh.route("**/api/model", (route) =>
    route.fulfill({
      json: {
        enabled: true,
        baseUrl: "https://example.org/v1",
        version: "test",
        model: "测试模型",
      },
    }),
  );
  await fresh.route("**/api/readings/translate", (route) => {
    const body = route.request().postDataJSON();
    assert.deepEqual(body, {
      text: "An example.",
      modelVersion: "test",
      consent: true,
    });
    translations++;
    return translations === 1
      ? route.fulfill({ status: 502 })
      : route.fulfill({ json: { translation: "一个例子。" } });
  });
  const passageToggle = fresh.getByText("翻译英文段落", { exact: true });
  await passageToggle.click();
  const originalText = fresh.getByRole("textbox", { name: "待译英文" });
  await originalText.fill("An example.");
  await passageToggle.click();
  await passageToggle.click();
  assert.equal(await originalText.inputValue(), "An example.");
  assert.equal(translations, 0);
  const confirmTranslate = button(fresh, "确认发送给模型翻译");
  await confirmTranslate.click();
  await visible(fresh.getByText(/翻译失败，原文已保留/));
  assert.equal(await originalText.inputValue(), "An example.");
  await confirmTranslate.click();
  await visible(fresh.getByText("一个例子。", { exact: true }));
  assert.equal(translations, 2);
  await fresh.close();
  await button(letter(mobile), "读《Transformer 入门》").click();
  await visible(letter(mobile).getByText(/softmax/));
  await letter(mobile).getByText("用自己的话试一试").click();
  await visible(letter(mobile).getByText(/哪些线索能改变/));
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
  // A saved reading note should open a discussion with its own source and
  // question. A legacy planning reply must remain accessible but inactive.
  {
    const previous = await state();
    const noteA = {
      id: "discuss-a",
      source: example.title,
      kind: "随想",
      body: "这道题要先选算法吗？",
      time: Date.now(),
    };
    const noteB = {
      ...noteA,
      id: "discuss-b",
      source: "另一篇读物",
      body: "为什么改变先验？",
    };
    const legacy = {
      question: "旧版笼统问题",
      answer: "这轮旧的验证计划不应再带入",
      by: "旧记录",
      agent: {
        id: "00000000-0000-4000-b000-111111111111",
        time: Date.now(),
        thoughtId: noteA.id,
        calls: 1,
        steps: [],
      },
    };
    const seedDiscussion = async (notes, chat) => {
      const result = await ctx.request.put("/api/state", {
        headers,
        data: { ...(await state()), notes, chat },
      });
      assert.equal(result.status(), 204);
    };
    await seedDiscussion([noteA, noteB], [legacy]);
    const desk = await ctx.newPage();
    await desk.setViewportSize({ width: 1280, height: 810 });
    await desk.route("**/api/readings", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 204 })
        : route.fulfill({ json: { items: [example], seen: [], sources: [] } }),
    );
    await desk.goto("/");
    await button(desk, "最近思考").click();
    const entry = (n) =>
      desk.locator(".entry:visible").filter({ hasText: n.body }).first();
    await entry(noteA).focus();
    await desk.keyboard.press("Enter");
    const thread = desk.getByRole("region", { name: "思考讨论" });
    await visible(button(thread, "发送我的问题"));
    assert.equal(discussions.length, 0);
    assert.doesNotMatch(await thread.innerText(), /旧的验证计划/);
    await visible(thread.getByText("讨论记录 · 1 轮"));
    const include = thread.getByRole("checkbox", { name: /带上中文摘译/ });
    await include.uncheck();
    await thread.locator("summary").filter({ hasText: "核对发给" }).click();
    assert.doesNotMatch(await thread.innerText(), /Reasoning system|AlgoPilot/);
    await include.check();
    await thread.locator("summary").filter({ hasText: "核对发给" }).click();
    await shot(desk, "discussion");
    await button(thread, "发送我的问题").click();
    await visible(button(thread, "发送追问"));
    assert.equal(discussions[0].question, noteA.body);
    assert.match(discussions[0].reading.excerpt, /AlgoPilot/);
    assert.equal(discussions[0].lastExchange, undefined);
    const more = thread.getByRole("textbox", { name: "继续讨论" });
    assert.doesNotMatch(await thread.innerText(), /\*\*/);
    const points = thread.getByRole("group", { name: "要点" });
    await visible(points.getByRole("heading", { name: "怎么选方法？" }));
    assert.equal(await points.locator("section").count(), 2);
    assert.equal(
      await thread
        .getByRole("list", { name: "步骤关系" })
        .locator("li")
        .count(),
      3,
    );
    await shot(desk, "structured-full", true);
    await button(thread, "只看重点").click();
    assert.doesNotMatch(await thread.innerText(), /再对照同样条件/);
    assert.match(await points.innerText(), /换一组没有见过的地址/);
    await visible(
      thread.getByText("只有满足约束，才可以比较两条路线。", { exact: true }),
    );
    await shot(desk, "structured-highlights", true);
    await button(thread, "查看全文").click();
    await visible(points.getByText(/再对照同样条件/));
    await button(points, "追问这点 · 怎么选方法？").focus();
    await desk.keyboard.press("Enter");
    assert.equal(
      await more.evaluate((node) => node === document.activeElement),
      true,
    );
    assert.match(await more.inputValue(), /怎么选方法/);
    await more.fill("能举个例子吗？");
    await button(points, "追问这点 · 如何检验结果？").click();
    const presend = await more.inputValue();
    assert.equal(presend, "关于「如何检验结果」，能举个例子吗？");
    assert.equal(discussions.length, 1);
    await desk.route(
      "**/api/assistant",
      (r) => r.fulfill({ status: 503, json: { error: "连接失败，请重试。" } }),
      { times: 1 },
    );
    await button(thread, "发送追问").click();
    await visible(thread.getByText("连接失败，请重试。"));
    assert.equal(await more.inputValue(), presend);
    await button(thread, "发送追问").click();
    await visible(thread.getByText(/追问回复/).first());
    assert.match(await thread.innerText(), /测试回答，先选择合适的方法/);
    await shot(desk, "discussion-followup", true);
    assert.equal(discussions[1].lastExchange.question, noteA.body);
    assert.equal(discussions[1].question, presend);
    assert.equal(discussions[1].lastExchange.answer, structured);
    await button(desk, "返回今日").click();
    await entry(noteB).click();
    await button(thread, "发送我的问题").click();
    await visible(button(thread, "发送追问"));
    assert.equal(discussions[2].question, noteB.body);
    assert.equal(discussions[2].lastExchange, undefined);
    assert.doesNotMatch(JSON.stringify(discussions[2]), /AlgoPilot/);
    assert.equal(await thread.locator("img,script,iframe").count(), 0);
    assert.equal(await thread.locator("a").count(), 1);
    assert.equal(
      await thread.locator("a").getAttribute("href"),
      "https://example.org/guide",
    );
    await button(desk, "返回今日").click();
    await entry(noteA).click();
    await visible(thread.getByText(/追问回复/).first());
    await thread.getByText("讨论记录 · 3 轮").click();
    await visible(thread.getByRole("group", { name: "要点" }).nth(1));
    await thread.getByText("讨论记录 · 3 轮").click();
    await button(thread, "从原问题重新聊").click();
    await visible(button(thread, "发送我的问题"));
    await button(desk, "返回今日").click();
    await button(desk, "编辑笔记").first().click();
    await visible(desk.getByText("推演与修订", { exact: true }));
    await desk.close();
    const phone = await ctx.newPage();
    await phone.setViewportSize({ width: 320, height: 760 });
    await phone.goto("/app/capture");
    const sample = "怎么区分样本和总体？";
    await phone.getByRole("textbox", { name: "快记内容" }).fill(sample);
    await button(phone, "保存快记").click();
    await button(phone, "讨论这条思考").click();
    await button(phone, "发送我的问题").click();
    await visible(button(phone, "发送追问"));
    assert.equal(discussions[3].question, sample);
    assert.equal(discussions[3].lastExchange, undefined);
    await visible(heading(phone, "两个概念"));
    const table = phone.getByRole("table");
    await visible(table);
    await visible(table.getByText("随机抽取的学生"));
    assert.equal(await phone.locator("pre code").count(), 1);
    await visible(phone.locator("blockquote").filter({ hasText: "抽取方法" }));
    await visible(phone.locator("li strong").filter({ hasText: "检查偏差" }));
    await shot(phone, "discussion-phone");
    const history = phone.getByText("讨论记录 · 1 轮");
    await history.evaluate((node) => node.scrollIntoView({ block: "center" }));
    await history.click();
    await visible(phone.getByText(sample, { exact: true }).last());
    await shot(phone, "discussion-record");
    await button(phone, "返回快记").click();
    await visible(button(phone, "保存快记"));
    await button(phone, "探索").click();
    await phone.getByRole("searchbox").fill("酒店");
    await phone
      .locator("section button")
      .filter({ hasText: "酒店" })
      .first()
      .click();
    const secondQuestion = "为什么考虑未售房间的成本？";
    await phone
      .getByRole("textbox", { name: "随文思考内容" })
      .fill(secondQuestion);
    await button(phone, "保存并讨论").click();
    await visible(button(phone, "发送我的问题"));
    assert.equal(discussions.length, 4);
    await button(phone, "发送我的问题").click();
    await visible(button(phone, "发送追问"));
    assert.equal(discussions[4].question, secondQuestion);
    assert.match(discussions[4].reading.title, /酒店/);
    const prompt = phone.getByRole("textbox", { name: "继续讨论" });
    const permission = phone.getByRole("checkbox", { name: /本次查我的书房/ });
    assert.equal(await permission.isChecked(), false);
    await permission.check();
    await prompt.fill("记住我想练习的能力");
    await button(phone, "发送追问").click();
    const confirm = button(phone, "确认记住");
    await visible(confirm);
    await until(() => confirm.isEnabled(), "等本轮成功发送后核对权限");
    assert.equal(await permission.isChecked(), false);
    assert.equal(
      (await state()).notes.some((n) => n.source === "小橘记忆"),
      false,
    );
    const suggestion = phone.getByRole("textbox", { name: "待确认的记忆" });
    assert.match(await suggestion.inputValue(), /谁付费/);
    await suggestion.fill("【能力练习】先问谁付费，再核对成本。");
    await suggestion.evaluate((e) => e.scrollIntoView({ block: "center" }));
    await shot(phone, "memory-confirm");
    await confirm.click();
    await visible(phone.getByText(/已记住。可在/));
    assert.ok(
      (await state()).notes.some(
        (n) =>
          n.source === "小橘记忆" && !n.public && n.body.includes("再核对成本"),
      ),
    );
    await button(phone, "采纳并跟进").click();
    await visible(phone.getByText(/已采纳 · .*回看/).first());
    await phone.getByText("有相关记忆 · 选择带上").click();
    await phone.getByRole("checkbox", { name: /先问谁付费/ }).check();
    await prompt.fill("帮我换个例子");
    await button(phone, "发送追问").click();
    await visible(phone.getByText("讨论记录 · 3 轮"));
    assert.equal(discussions[6].earlier[0].question, secondQuestion);
    assert.match(discussions[6].reading.excerpt, /再核对成本/);
    assert.doesNotMatch(discussions[6].scope, /允许查阅/);
    await button(phone, "返回阅读").click();
    await visible(button(phone, "就这篇问"));
    await phone.close();
    const scoped = await api("assistant?thoughtId=" + noteA.id);
    assert.equal(scoped.recent.length, 3);
    assert.ok(scoped.recent.every((m) => m.agent.thoughtId === noteA.id));
    assert.equal((await api("assistant")).recent.length, 0);
    const now = await state();
    const suggested = {
      ...legacy,
      question: "以后怎么学习？",
      agent: {
        ...legacy.agent,
        id: "00000000-0000-4000-b000-111111111112",
        memory: { kind: "学习偏好", text: "先给我反例。" },
      },
    };
    await seedDiscussion(now.notes, [suggested, ...now.chat]);
    const centerPage = await ctx.newPage();
    await centerPage.setViewportSize({ width: 1280, height: 810 });
    await centerPage.goto("/");
    await button(centerPage, "记忆中心").click();
    const center = centerPage.getByRole("region", { name: "记忆中心" });
    await visible(button(center, "待确认 1"));
    await visible(center.getByText(/先问谁付费，再核对成本/).last());
    assert.equal(reviews.length, 0);
    await shot(centerPage, "memory-home");
    await button(center, "能力图谱").click();
    await button(center, "纠正").focus();
    await centerPage.keyboard.press("Enter");
    const correction = center.getByRole("textbox", { name: /希望小橘/ });
    await correction.fill("先区分使用者和付费者。");
    await centerPage.route("**/api/memory", (route) => route.abort(), {
      times: 1,
    });
    await button(center, "保存纠正").click();
    await visible(center.getByRole("alert"));
    assert.equal(await correction.inputValue(), "先区分使用者和付费者。");
    await button(center, "保存纠正").click();
    await visible(center.getByText(/已纠正，以后/));
    await center.getByText("小橘怎么理解我？").click();
    await center.getByRole("checkbox", { name: /先区分使用者/ }).check();
    await button(center, "发送所选记忆（1）").click();
    await visible(center.getByText("这也适用于软件订阅吗？"));
    assert.deepEqual(reviews, [
      [
        {
          ref: 1,
          kind: "能力练习",
          text: "先区分使用者和付费者。",
          corrected: true,
        },
      ],
    ]);
    await shot(centerPage, "memory-review");
    await button(center, "写下我的纠正").click();
    await correction.fill("订阅时我还会比较替代方案。");
    await button(center, "确认记住").click();
    await visible(center.getByText("已记住。"));
    await button(center, "待确认 1").click();
    await button(center, "核对并记住").click();
    await button(center, "确认记住").click();
    await visible(center.getByText(/已确认，已加入/));
    await button(center, "关于我").click();
    await visible(center.getByText("先给我反例。", { exact: true }));
    const pocket = await ctx.newPage();
    await pocket.setViewportSize({ width: 320, height: 710 });
    await pocket.goto("/app/growth");
    await button(pocket, "记忆中心").click();
    await visible(button(pocket, "添加记忆"));
    await shot(pocket, "memory-phone");
    await button(pocket, "能力图谱").click();
    await button(pocket, "纠正").click();
    await visible(button(pocket, "保存纠正"));
    await shot(pocket, "memory-edit");
    assert.ok(
      (await pocket.getByRole("combobox", { name: "记忆分类" }).boundingBox())
        .height >= 44,
    );
    const correctionButton = await button(pocket, "保存纠正").boundingBox();
    assert.ok(
      correctionButton.y >= 0 &&
        correctionButton.y + correctionButton.height <=
          (await pocket.getByRole("navigation").boundingBox()).y,
      "编辑时保存按钮不被底栏遮挡",
    );
    await button(pocket, "取消").click();
    await button(pocket, "忘记").click();
    await button(pocket, "确认忘记").click();
    await visible(pocket.getByText("已从长期记忆移除。"));
    await button(center, "纠正").first().click();
    await correction.fill("保留跨端草稿");
    await button(center, "保存纠正").click();
    await visible(button(center, "重新读取"));
    await button(center, "重新读取").click();
    await visible(center.getByText("保留跨端草稿"));
    assert.equal((await api("memory")).saved.length, 2);
    await button(pocket, "待确认").click();
    await visible(pocket.getByText("没有待确认的建议。", { exact: true }));
    await button(pocket, "添加记忆").click();
    await pocket
      .getByRole("combobox", { name: "记忆分类" })
      .selectOption("我的优势");
    await pocket
      .getByRole("textbox", { name: /希望小橘/ })
      .fill("能清楚说明选择的依据。".repeat(32));
    await button(pocket, "确认记住").click();
    await visible(pocket.getByText("已记住。", { exact: true }));
    await button(pocket, "能力图谱").click();
    await shot(pocket, "memory-long");
    await pocket.close();
    await centerPage.close();
    await seedDiscussion(previous.notes, previous.chat);
  }
  const classroom = await ctx.newPage();
  await classroom.setViewportSize({ width: 1440, height: 920 });
  await classroom.goto("/");
  const lesson = letter(classroom);
  await button(lesson, "我想提问").click();
  const lessonInput = lesson.getByRole("textbox", { name: "问题或笔记" });
  await lessonInput.fill(rooms);
  await lesson.getByText(/学习目标与基础/).click();
  await lesson.getByLabel("我学它是为了").fill("给非财务同事讲清收入变化");
  await lesson.getByLabel("我的基础").selectOption("懂一点");
  await lesson.getByLabel("这次可用时间").selectOption("10");
  await lesson.getByText(/学习目标与基础/).click();
  await lesson.getByText(/核对随问题/).click();
  await visible(lesson.getByText(/本次目标：给非财务/));
  assert.equal(teaching.length, 0);
  await lesson.getByText(/核对随问题/).click();
  await shot(classroom, "before-1440");
  await button(lesson, "请小橘讲解").click();
  await visible(lesson.getByText(/仍少收 500 元/).filter({ visible: true }));
  assert.equal(teaching[0].q, rooms);
  assert.match(teaching[0].material, /懂一点.*10 分钟/);
  assert.match(teaching[0].material, /非财务/);
  assert.doesNotMatch(teaching[0].material, /会议|复盘|入职|价格问题|草稿/);
  await shot(classroom, "answer-1440");
  await lesson.getByText(/我的学习路径/).click();
  await visible(lesson.getByText("3. 渠道成本", { exact: true }));
  await shot(classroom, "study-path", true);
  await lesson.getByText(/我的学习路径/).click();
  const follow = lesson.getByRole("textbox", { name: /继续追问/ });
  await follow.fill("具体怎么算？");
  await classroom.route(
    "**/api/chat",
    (route) => route.fulfill({ status: 503, body: "{}" }),
    { times: 1 },
  );
  await button(lesson, "发送追问").click();
  await visible(lesson.getByText(/原文已保留/));
  assert.equal(await follow.inputValue(), "具体怎么算？");
  await button(lesson, "发送追问").click();
  await visible(lesson.getByText(/收入等于实际/).filter({ visible: true }));
  assert.match(teaching.at(-1).material, /31500/);
  assert.equal(
    (await state()).notes.some((n) => n.study),
    false,
  );
  const answerQuiz = async (root, answer) => {
    await root.getByRole("textbox", { name: "你的答案" }).fill(answer);
    await button(root, "核对我的答案").click();
    await visible(root.getByText(/小橘的判断/));
  };
  await button(lesson, "考考我 · 量价关系").click();
  await answerQuiz(lesson, "先看房量");
  assert.equal(teaching.at(-1).action, "grade");
  assert.match(teaching.at(-1).material, /本次自测题：如果卖 90 间/);
  await visible(button(lesson, "补一补基础 · 量价关系"));
  await shot(classroom, "needs-help");
  await button(lesson, "补一补基础 · 量价关系").click();
  await button(lesson, "请小橘讲解").click();
  await visible(lesson.getByText(/装着房费的信封/).filter({ visible: true }));
  assert.equal(teaching.at(-1).action, "simplify");
  assert.match(teaching.at(-1).material, /还缺价格/);
  await button(lesson, "换道题再练 · 量价关系").click();
  await answerQuiz(lesson, "不能只看房量，还要看价格");
  await visible(button(lesson, "换道题再练 · 量价关系"));
  await button(lesson, "保存学习进度").click();
  await visible(lesson.getByText("已存入私密思考"));
  const checkpoint = (await state()).notes[0];
  assert.equal(checkpoint.study.steps[0].grade, "partial");
  assert.equal(
    checkpoint.study.steps[0].due,
    new Date(
      Date.parse(
        new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" }),
      ) +
        2 * 86400000,
    )
      .toISOString()
      .slice(0, 10),
  );
  const studyPhone = await ctx.newPage();
  await studyPhone.setViewportSize({ width: 320, height: 568 });
  await studyPhone.goto("/app");
  const small = letter(studyPhone);
  await small.getByRole("button", { name: /接着上次/ }).click();
  await visible(button(small, "换道题再练 · 量价关系"));
  await shot(studyPhone, "progress-320", true);
  await button(small, "换道题再练 · 量价关系").click();
  await visible(heading(studyPhone, "80 间每间 400 元，收入是多少？"));
  await answerQuiz(small, "80 乘 400 是 32000 元");
  await visible(button(small, "接着学 · 保本房量"));
  await shot(studyPhone, "passed-320", true);
  await button(small, "保存学习进度").click();
  await visible(small.getByText("已存入私密思考"));
  const advanced = (await state()).notes[0];
  assert.equal(advanced.study.steps[0].grade, "applied");
  assert.equal(advanced.study.id, checkpoint.study.id);
  assert.doesNotMatch(JSON.stringify(await api("public")), /非财务|量价关系/);
  await button(small, "接着学 · 保本房量").click();
  await button(small, "请小橘讲解").click();
  await visible(small.getByText(/把目标收入除以/).filter({ visible: true }));
  assert.match(teaching.at(-1).material, /80 乘 400/);
  await shot(studyPhone, "next-320", true);
  await studyPhone.close();
  const reviewBrowser = await browser.newContext({
    baseURL,
    storageState: await ctx.storageState(),
    timezoneId: "Asia/Shanghai",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  const duePhone = await reviewBrowser.newPage();
  await duePhone.clock.setFixedTime(
    new Date(advanced.study.steps[0].due + "T01:00:00Z"),
  );
  await duePhone.setViewportSize({ width: 390, height: 844 });
  await duePhone.goto("/app");
  const callsBefore = teaching.length;
  await letter(duePhone)
    .getByRole("button", { name: /今天复习/ })
    .click();
  await visible(heading(duePhone, advanced.study.steps[0].quiz));
  assert.equal(teaching.length, callsBefore);
  await shot(duePhone, "due-390");
  await reviewBrowser.close();
  await button(lesson, "换个问题").click();
  await lessonInput.fill("什么是贝叶斯定理？");
  await button(lesson, "请小橘讲解").focus();
  await classroom.keyboard.press("Enter");
  await visible(button(lesson, "考考我 · 先验概率"));
  assert.doesNotMatch(teaching.at(-1).material, /量价|非财务|信封/);
  await follow.fill("我今天只想安静坐会儿");
  await button(lesson, "移除上轮问答和学习背景").click();
  await button(lesson, "请小橘讲解").click();
  await visible(lesson.getByText(/好，我们就安静/).filter({ visible: true }));
  assert.doesNotMatch(teaching.at(-1).material, /贝叶斯|量价|非财务/);
  assert.equal(await lesson.getByText(/我的学习路径/).count(), 0);
  await classroom.close();
  for (const width of [1280, 320]) {
    const page = await ctx.newPage();
    await page.setViewportSize({ width, height: 810 });
    await page.goto(width === 320 ? "/app" : "/");
    const area = letter(page);
    await button(area, "我想提问").click();
    await area.getByRole("textbox", { name: "问题或笔记" }).fill(longQuestion);
    await button(area, "请小橘讲解").click();
    const title = area.locator("h2").filter({ hasText: longQuestion });
    await visible(title);
    await title.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await shot(page, "long-question-" + width);
    assert.equal(await title.textContent(), longQuestion);
    assert.equal(
      await title.evaluate((el) => getComputedStyle(el).fontSize),
      "16px",
    );
    await page.close();
  }
  const advancedClass = await ctx.newPage();
  await advancedClass.setViewportSize({ width: 320, height: 568 });
  await advancedClass.goto("/app");
  const course = letter(advancedClass);
  await button(course, "我想提问").click();
  await course.getByRole("textbox", { name: "问题或笔记" }).fill(rooms);
  await course.getByText(/学习目标与基础/).click();
  await course.getByLabel("我学它是为了").fill("做渠道预算");
  await course.getByLabel("我的基础").selectOption("已在使用");
  await course.getByLabel("这次可用时间").selectOption("60");
  await course.getByText(/学习目标与基础/).click();
  await shot(advancedClass, "before-320");
  const explainBox = await button(course, "请小橘讲解").boundingBox();
  assert.ok(
    explainBox.y + explainBox.height <=
      (await advancedClass.getByRole("navigation").boundingBox()).y,
    "窄屏首屏能看到完整提问按钮",
  );
  await button(course, "请小橘讲解").click();
  await visible(button(course, "考考我 · 渠道净收入"));
  assert.equal(teaching.at(-1).q, rooms);
  assert.match(teaching.at(-1).material, /已在使用.*60 分钟/);
  assert.doesNotMatch(teaching.at(-1).material, /非财务|量价关系/);
  await shot(advancedClass, "answer-320");
  await course.getByText(/我的学习路径/).click();
  await visible(course.getByText("2. 边际利润", { exact: true }));
  await shot(advancedClass, "budget-path", true);
  await advancedClass.close();
  const journalPage = await ctx.newPage();
  await journalPage.setViewportSize({ width: 320, height: 568 });
  await journalPage.goto("/app/capture");
  await journalPage.getByRole("textbox", { name: "快记内容" }).fill(topicB);
  await button(journalPage, "保存快记").click();
  await button(journalPage, "按主题学习").click();
  await button(letter(journalPage), "请小橘讲解").click();
  await visible(button(letter(journalPage), "考考我 · 准备开场"));
  assert.equal(teaching.at(-1).q, topicB);
  await shot(journalPage, "new-topic-320", true);
  await journalPage.route("**/api/mobile", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await button(letter(journalPage), "保存学习进度").click();
  await visible(letter(journalPage).getByText("已暂存到本机，联网后同步"));
  assert.equal(
    (await state()).notes.some((n) => n.study?.topic === topicB),
    false,
  );
  await journalPage.unroute("**/api/mobile");
  await journalPage.reload();
  await until(
    async () =>
      (await state()).notes.filter((n) => n.study?.topic === topicB).length ===
      1,
    "恢复网络后只写入一次学习进度",
  );
  await journalPage.close();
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
  console.log(
    "PASS: 个性化路径、按作答复习、跨端续学、今日来信、原地回信、跨端足迹、私密快记、带出处提问与返回",
  );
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
