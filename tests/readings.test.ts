import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { initial, type State } from "../lib/state";
import { begin, updatePlan } from "../lib/learning";
import { catalog, guides, companion } from "../lib/reading-catalog";
import { parseFeed, sources } from "../lib/reading-feeds";
import { translatedPage, withChinese } from "../lib/reading-chinese";
import { pickReadings, publishedWithin } from "../lib/reading-picks";
import { readingStore } from "../lib/reading-store";

const day = "2026-12-14";
const note = {
  id: "q",
  body: "想了解 Transformer 底层原理",
  kind: "问题",
  source: "快记",
  time: 100,
};
const s = { ...initial, notes: [note] };
const pick = (state: State, when = day) =>
  pickReadings(catalog(state, []), state, when, {}, [], [], 1, 3, "library");
test("多种问题、私人藏书、收藏和陌生主题，理由只引用匹配词", () => {
  const selected = pick(s);
  assert.match(selected[0].reason, /最近提问 · Transformer/);
  assert.notEqual(selected[2].article.tag, selected[0].article.tag);
  for (const [body, title] of [
    ["如何学贝叶斯定理", "贝叶斯"],
    ["酒店收益", "酒店"],
    ["怎样欣赏苏轼的宋词", "定风波"],
  ]) {
    assert.ok(
      pick({
        ...initial,
        notes: [{ ...note, body }],
      })[0].article.title.includes(title),
    );
  }
  const state = {
    ...initial,
    notes: [{ ...note, kind: "随想", body: "下周讲陶瓷烧制" }],
    library: [
      {
        id: "book",
        title: "陶瓷工艺",
        desc: "",
        tag: "工艺",
        body: ["手记"],
        ask: "",
        time: 12,
      },
    ],
  };
  assert.equal(pick(state)[0].article.customId, "book");
  assert.match(pick(state)[0].reason, /笔记/);
  assert.match(
    pick({ ...initial, stars: ["手工陶瓷"], library: state.library })[0].reason,
    /收藏/,
  );
  assert.ok(
    pick({ ...initial, notes: [{ ...note, body: "小提琴指法" }] }).every(
      (p) => !p.reason.includes("提问"),
    ),
  );
  assert.equal(
    catalog(
      {
        ...state,
        library: [
          {
            ...state.library[0],
            origin: { url: "javascript:alert(1)" },
          } as (typeof state.library)[0],
        ],
      },
      [],
    )[0].origin,
    undefined,
  );
});
test("沿已保存学习进度补基础、练习、进阶与到期回看，换题优先处理刚问的问题", () => {
  const plan = begin(
    "数学",
    { goal: "", minutes: 10, level: "刚接触" },
    {
      answer: "试读",
      quiz: "试一试",
      path: [
        { title: "贝叶斯定理", aim: "理解条件概率" },
        { title: "梯度下降", aim: "理解神经网络" },
      ],
    },
  )!;
  const state = (grade: "retry" | "partial" | "applied") => ({
    ...initial,
    notes: [
      {
        ...note,
        kind: "随想",
        study: updatePlan(
          plan,
          0,
          "grade",
          {
            answer: "说明",
            quiz: "下一题",
            assessment: { grade, evidence: "答案" },
          },
          day,
        ),
      },
    ],
  });
  assert.match(pick(state("retry"))[0].reason, /补基础/);
  assert.match(pick(state("partial"))[0].reason, /再练一次/);
  assert.match(pick(state("applied"))[0].reason, /接着学/);
  assert.match(pick(state("applied"))[0].article.title, /梯度/);
  assert.match(pick(state("applied"), "2026-12-18")[0].reason, /到期复习/);
  const before = state("retry");
  assert.match(
    pick({ ...initial, notes: [{ ...note, time: 200 }, ...before.notes] })[0]
      .article.title,
    /Transformer/,
  );
});
test("日期轮换、换组、已读和近期推荐去重，读完仍有明确的重读入口", () => {
  const all = catalog(initial, []);
  const batch = (
    skipped: string[],
    recent: string[] = [],
    read: string[] = [],
    when = day,
  ) =>
    pickReadings(
      all,
      { ...initial, read },
      when,
      {},
      recent,
      skipped,
      1,
      3,
      "library",
    ).map((p) => p.article.title);
  const a = batch([]),
    b = batch(a),
    c = batch([...a, ...b]);
  assert.equal(new Set([...a, ...b, ...c]).size, 9);
  assert.notDeepEqual(batch([], [], [], "2026-12-15"), a);
  assert.ok(batch([], a, b).every((t) => ![...a, ...b].includes(t)));
  assert.ok(
    pick({ ...initial, read: all.map((a) => a.title) }).every((p) =>
      p.reason.includes("重读"),
    ),
  );
});
const summary =
  "测试一组订单在两套系统里的差异，使用相同输入比较结果，展示改进前后的瓶颈。";
const caseBody =
  "<h2>三、线上对比实验</h2><p>压力测试中，和原方案相比，延迟从 100 毫秒降至 80 毫秒，降低 20%。反复测试仍有误差。</p>" +
  "把同一批请求按流量分组，再逐项比较进程日志。".repeat(77);
const xml = (
  link = "https://tech.meituan.com/2026/12/14/example.html?from=rss",
  title = "阅读 &amp; 思考",
  body = caseBody,
) =>
  `<rss xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><item><title>${title}</title><link><![CDATA[${link}]]></link><pubDate>Mon, 14 Dec 2026 01:00:00 GMT</pubDate><description><![CDATA[<p>${summary}</p><img src="a">]]></description><content:encoded><![CDATA[${body}]]></content:encoded></item></channel></rss>`;
const now = Date.parse(day + "T12:00:00Z");
test("只保留订阅站的文章地址、原始日期与纯文字，拒绝异常 XML、假域名和未来日期", () => {
  const parse = (value: string) => parseFeed(value, sources[0], now);
  const a = parse(xml())[0];
  assert.equal(a.title, "阅读 & 思考");
  assert.equal(
    a.origin?.url,
    "https://tech.meituan.com/2026/12/14/example.html",
  );
  assert.equal(a.origin?.date, day);
  assert.deepEqual(a.body, [summary]);
  for (const url of [
    "https://tech.meituan.com.fake/1",
    "https://tech.meituan.com@fake/1",
    "javascript:alert(1)",
    "https://tech.meituan.com/login",
    "http://127.0.0.1/2",
  ]) {
    assert.equal(parse(xml(url)).length, 0);
  }
  assert.equal(parse(xml().replace("Dec 2026", "Dec 2027")).length, 0);
  assert.equal(parse(xml(undefined, "长".repeat(121))).length, 0);
  assert.throws(() => parse("<!DOCTYPE rss><rss/>"));
  assert.throws(() => parse("<rss>"));
  assert.equal(
    catalog(initial, [a, a, { ...a, title: "另一个标题" }]).filter(
      (b) => b.origin?.url === a.origin?.url,
    ).length,
    1,
  );
});
test("按北京时间更新公开订阅，并发合并，断网保留缓存，重试只补失败站点，收藏不会随缓存清理丢失", async () => {
  const db = new DatabaseSync(":memory:");
  let clock = Date.parse("2026-12-14T15:59:30Z");
  let failed = false;
  let calls = 0;
  const a = parseFeed(xml(), sources[0], now)[0];
  const state = { ...initial, stars: [a.title] };
  const store = readingStore(
    db,
    () => state,
    () => clock,
    async (src) => {
      calls++;
      assert.ok(sources.includes(src));
      if (failed && src === sources[0]) throw Error("network");
      if (src === sources[0] && clock < now + 86400000) return [a];
      return [
        {
          ...guides[1],
          title: src.site,
          origin: { ...guides[1].origin!, url: src.feed },
        },
      ];
    },
  );
  try {
    await Promise.all([store.feed(false), store.feed(false)]);
    await store.feed(false);
    assert.equal(calls, sources.length);
    assert.ok(store.has(a.title, state));
    assert.ok(store.seen([a.title]));
    assert.ok(!store.seen(["无效"]));
    failed = true;
    clock += 60000;
    const stale = await store.feed(false);
    assert.deepEqual(stale.seen, [a.title]);
    assert.ok(stale.items.some((item) => item.title === a.title));
    assert.equal(stale.sources[0].updated, day);
    assert.equal(stale.sources[1].updated, "2026-12-15");
    assert.equal(calls, sources.length * 2);
    failed = false;
    assert.equal((await store.feed(true)).sources[0].updated, "2026-12-15");
    assert.equal(calls, sources.length * 2 + 1);
    clock += 9 * 86400000;
    assert.deepEqual((await store.feed(false)).seen, []);
    assert.ok(store.has(a.title, state));
    state.stars = [];
    clock += 86400000;
    await store.feed(false);
    assert.ok(!store.has(a.title, state));
  } finally {
    db.close();
  }
});

test("质量先于时效和匹配度。快讯、广告、无正文、无对照、无量化结果的材料都不能入选", () => {
  const parse = (input: string) => parseFeed(input, sources[0], now);
  for (const title of [
    "Transformer 团队完成融资",
    "重磅发布",
    "人工智能大会",
    "Transformer 论文精选",
    "限时优惠",
  ]) {
    assert.deepEqual(parse(xml(undefined, title)), []);
  }
  for (const text of [
    "",
    "没有论证".repeat(800),
    caseBody.replace(/20%/g, "一些"),
    caseBody.replace(/对比|相比|原方案|从.{1,24}降至/g, "指标"),
    caseBody + "本文为推广",
  ])
    assert.deepEqual(parse(xml(undefined, undefined, text)), []);
  const [screened] = parse(xml().replace(/<pubDate>.*?<\/pubDate>/, ""));
  assert.equal(screened.origin?.date, day);
  assert.equal(screened.origin?.selection, "专栏筛选");
  assert.match(screened.angle!, /对比实验/);
  assert.ok(!JSON.stringify(screened).includes("逐项比较进程日志"));
  const legacy = {
    ...screened,
    title: "Transformer 入门融资快讯",
    origin: { ...screened.origin!, selection: undefined },
  };
  assert.equal(
    catalog(initial, [legacy]).some((a) => a.title === legacy.title),
    false,
  );
  assert.ok(
    catalog({ ...initial, stars: [legacy.title] }, [legacy]).some(
      (a) => a.title === legacy.title,
    ),
  );
  assert.deepEqual(pickReadings([legacy], s, day, {}, [], [], 1, 3, 7), []);
  assert.equal(
    pickReadings(
      [screened, { ...screened, title: "另一篇文章" }, legacy],
      s,
      day,
      {},
      [],
      [],
      1,
      3,
      7,
    ).length,
    1,
  );
  const last = pickReadings(
    guides,
    initial,
    day,
    {},
    [],
    guides.slice(1).map((a) => a.title),
    1,
    3,
    "library",
  );
  assert.equal(last.length, 1, "不从看过的组里凑满三篇");
});
test("原文、对读和思考角度必须可追溯，专题不能只匹配泛词", () => {
  for (const item of guides) {
    assert.ok(
      item.angle &&
        item.desc &&
        item.ask.endsWith("？") &&
        item.angle !== item.ask,
    );
    assert.match(item.origin!.url, /^https:\/\//);
    const other = companion(item);
    if (other) assert.equal(companion(other), item);
  }
  assert.equal(new Set(guides.map((g) => g.angle)).size, guides.length);
  assert.ok(
    companion(guides.find((g) => g.title.includes("热力图"))!)?.title.includes(
      "反方",
    ),
  );
  assert.ok(
    pickReadings(
      catalog(initial, []),
      initial,
      day,
      { question: "数据结构" },
      [],
      [],
      1,
      3,
      "library",
    ).every((p) => p.unrelated),
  );
});
test("专栏正常但没有符合条件的新文不算更新失败", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const store = readingStore(
      db,
      () => initial,
      () => now,
      async () => [],
    );
    const result = await store.feed(false);
    assert.equal(result.items.length, 0);
    assert.ok(result.sources.every((s) => s.updated === day));
  } finally {
    db.close();
  }
});

test("近 7 天和近 30 天以原文的北京时间日期为准，不让旧推荐、收藏或经典补位", () => {
  const entry = parseFeed(xml(), sources[0], now)[0];
  const make = (date: string) => ({
    ...entry,
    title: "近况 " + date,
    angle: "判断 " + date,
    origin: {
      ...entry.origin!,
      date,
      url: entry.origin!.url.replace("example", date),
    },
  });
  const dates = [
    "2006-03-01",
    "2026-11-14",
    "2026-11-15",
    "2026-12-07",
    "2026-12-08",
    "2026-12-14",
    "2026-12-15",
    "2026-02-30",
    "2026-12",
  ];
  const rows = dates.map(make);
  const all = catalog(initial, rows);
  const dated = (range: 7 | 30, seen: string[] = [], skipped: string[] = []) =>
    pickReadings(all, initial, day, {}, seen, skipped, 1, 12, range).map(
      (p) => p.article.origin!.date,
    );
  assert.deepEqual(dated(7), ["2026-12-14", "2026-12-08"]);
  assert.deepEqual(dated(30), [
    "2026-12-14",
    "2026-12-08",
    "2026-12-07",
    "2026-11-15",
  ]);
  assert.deepEqual(dated(7, [rows[5].title], [rows[4].title]), ["2026-12-14"]);
  assert.deepEqual(pickReadings(guides, s, day, {}, [], [], 1, 3, 7), []);
  assert.ok(rows.every((a) => !publishedWithin(a, day, "library")));
  assert.equal(publishedWithin(rows[4], "2026-12-15", 7), false);
  assert.equal(publishedWithin(rows[5], "2026-12-15", 7), true);
  assert.equal(
    parseFeed(
      xml().replace("14 Dec 2026 01", "14 Nov 2026 15"),
      sources[0],
      now,
    ).length,
    0,
  );
  assert.equal(
    parseFeed(
      xml().replace("14 Dec 2026 01", "14 Nov 2026 16"),
      sources[0],
      now,
    )[0].origin?.date,
    "2026-11-15",
  );
});

test("中文摘译保留英文原题、收藏键和公开网址，无法翻译的站点另给摘译", () => {
  const url =
    "https://news.mit.edu/2026/reasoning-system-guides-llms-choose-best-problem-solving-strategy-1210";
  const fromFeed = parseFeed(xml(), sources[0], now)[0];
  const raw = {
    ...fromFeed,
    title: "Choosing a strategy",
    origin: { ...fromFeed.origin!, url },
  };
  const localized = withChinese(raw);
  assert.match(localized.zh!.title, /大语言模型/);
  assert.equal(localized.title, raw.title);
  const target = new URL(translatedPage(localized)!);
  assert.equal(target.hostname, "translate.google.com");
  assert.equal(target.searchParams.get("u"), url);
  assert.equal(target.searchParams.get("tl"), "zh-CN");
  assert.equal(
    translatedPage({
      ...raw,
      origin: { ...raw.origin, url: "https://news.mit.edu.fake/path" },
    }),
    undefined,
  );
  assert.equal(translatedPage(fromFeed), undefined);
  assert.equal(translatedPage({ ...raw, origin: undefined }), undefined);
  const hotel = guides.find((g) => g.origin?.site.startsWith("康奈尔"))!;
  assert.match(hotel.zh!.summary, /可售房收入/);
  assert.equal(translatedPage(hotel), undefined);
  assert.ok(
    pickReadings(
      [localized],
      initial,
      day,
      { question: "怎样选解题策略" },
      [],
      [],
      1,
      3,
      7,
    )[0].reason.includes("提问"),
  );
});

test("泛词也会和下降不作匹配依据，梯度下降仍是可用的主题", () => {
  const batch = pick({
    ...initial,
    notes: [{ ...note, body: "今天也会下降吗" }],
  });
  assert.ok(batch.every((p) => !p.reason.includes("提问")));
  assert.match(
    pick({ ...initial, notes: [{ ...note, body: "解释梯度下降" }] })[0].reason,
    /梯度下降/,
  );
});

test("同一天稍后重新打开仍能查到新文，四小时内复用检查结果", async () => {
  const db = new DatabaseSync(":memory:");
  let clock = Date.parse(day + "T00:00:00Z");
  let calls = 0;
  const store = readingStore(
    db,
    () => initial,
    () => clock,
    async () => {
      calls++;
      return [];
    },
  );
  try {
    await store.feed(false);
    clock += 3 * 3600000;
    await store.feed(false);
    assert.equal(calls, sources.length);
    clock += 3600000;
    await store.feed(false);
    assert.equal(calls, sources.length * 2);
  } finally {
    db.close();
  }
});

test("确认的能力练习在近期笔记之外也能参与选读", () => {
  const notes = Array.from({ length: 17 }, (_, i) => ({
    ...note,
    id: String(i),
    body: "松林小径",
    kind: "随想",
  }));
  notes.push({
    ...note,
    kind: "随想",
    source: "小橘记忆",
    body: "【能力练习】判断酒店收益",
  });
  assert.match(pick({ ...initial, notes })[0].reason, /能力练习/);
});
