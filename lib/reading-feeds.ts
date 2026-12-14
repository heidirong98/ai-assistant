import { SaxesParser } from "saxes";
import type { Article } from "./content";
import { beijingDay, validDay } from "./reflections.mjs";

export const sources = [
  {
    site: "美团技术团队",
    feed: "https://tech.meituan.com/rss.xml",
    article:
      /^https:\/\/tech\.meituan\.com\/\d{4}\/\d\d\/\d\d\/[a-zA-Z0-9_-]+\.html$/,
    tag: "工程实践",
    img: 0,
    format: "工程复盘",
  },
  {
    site: "MIT News · 研究",
    feed: "https://news.mit.edu/rss/topic/artificial-intelligence2",
    article: /^https:\/\/news\.mit\.edu\/\d{4}\/[a-z0-9-]+$/,
    tag: "AI 前沿",
    img: 0,
    format: "研究",
  },
  {
    site: "纽约联储研究博客",
    feed: "https://libertystreeteconomics.newyorkfed.org/feed/",
    article:
      /^https:\/\/libertystreeteconomics\.newyorkfed\.org\/\d{4}\/\d\d\/[a-z0-9-]+\/$/,
    tag: "社会经济",
    img: 1,
    format: "数据分析",
  },
] as const;

type Source = (typeof sources)[number];

// Require evidence in the supplied article body, independent of title, recency,
// outlet name or the reader's interests. Keep only a short excerpt and prompt.
function screen(source: Source, title: string, raw: string) {
  if (
    /融资|快讯|周报|速览|正式发布|正式开源|白皮书发布|新品|招募|大会|论文精选|广告|赞助|限时|榜单|重磅|震惊|必看|颠覆|首发|开幕|揭牌|\b(forecast|roundup|launches|announces|awards?|interview|sponsored|register|Q&A)\b/i.test(
      title,
    )
  )
    return;
  if (
    !raw ||
    /本文为推广|扫码报名|商务合作|sponsored content|paid partnership/i.test(raw)
  )
    return;
  const body = plain(raw);
  const numbers =
    /\d+(?:\.\d+)?\s*(?:%|％|percent\b|percentage points|times\b|倍)/i;
  if (!numbers.test(body)) return;

  if (source.format === "工程复盘") {
    if (
      body.length < 1400 ||
      !/评测|实验|测试集|压测|消融/.test(body) ||
      !/原方案|对照|对比|基线|相比|相较|从.{1,24}(?:提升|降至|下降)/.test(
        body,
      ) ||
      !/局限|失败|不足|代价|约束|误差|瓶颈|边界|劣化|权衡|退化|误判/.test(body)
    )
      return;
    const focus = plain(
      raw.match(
        /<h[23][^>]*>([^<]{3,56}(?:评测|实验|效果|评估|对比|压测|瓶颈|边界)[^<]{0,30})<\/h[23]>/,
      )?.[1] ?? "",
    ).replace(/^[一二三四五六七八九十、.\d\s]+/, "");
    const angle =
      focus && focus.length <= 26
        ? "读「" +
          focus +
          "」时，先找旧方案输在哪里，再找新方案多付了什么代价。"
        : "文中有新旧方案的比较。换掉测试样本，性能优势还能留下多少？";
    const ask = /延迟|吞吐/.test(title)
      ? "固定延迟上限后，吞吐量的改进还能维持吗？你会怎样设计一次压测？"
      : /评测|客服|Agent/i.test(title)
        ? "把最常见的一类任务移出评测集，原来的改进幅度会怎样变化？"
        : "如果只能复现文中的一组实验，哪组最能排除其他解释？";
    return { angle, ask };
  }
  if (source.format === "数据分析") {
    if (
      body.length < 2900 ||
      !/\bsources?:/i.test(body) ||
      !/\b(data|sample|dataset|survey|estimates?)\b/i.test(body) ||
      !/compared|relative to|by income|across|versus|difference between/i.test(
        body,
      )
    )
      return;
    if (/insurance/i.test(title))
      return {
        angle:
          "保费更贴近风险后，最需要保险的人还会续保吗？留意哪些家庭退出了样本。",
        ask: "如果退出的人风险更高，只比较留下来的人，会怎样误判新定价的效果？",
      };
    if (/workers?|labor force|job loss/i.test(title))
      return {
        angle:
          "留意谁还在找工作，谁已经退出劳动力市场。把两类人算在一起，结论会怎么变？",
        ask: "一个人停止求职，哪些指标会改善？他的实际处境一定改善了吗？",
      };
    if (/bank lending|corporate bond/i.test(title))
      return {
        angle:
          "企业发债多了，银行就一定少放贷吗？先看两类资金流向的是不是同一批企业。",
        ask: "如果大企业能发债、小企业仍靠银行，汇总两组会掩盖什么？",
      };
    const distribution = /income|inequality|distribution|households/i.test(
      title,
    );
    return distribution
      ? {
          angle: "先看分组图再看总体。哪一群人的经历最容易被平均数盖住？",
          ask: "把收入分组改成按地区分组，原来的差距还会出现吗？要怎样核对？",
        }
      : {
          angle:
            "对照图表下的数据来源，找出作者选了谁作比较。换个参照，趋势还成立吗？",
          ask: "如果两组在观察期之前已经走向不同，还能从图里的差距推断出什么？",
        };
  }
  if (
    body.length < 2300 ||
    !/\b(paper|study|journal|conference)\b/i.test(body) ||
    !/\b(tested|experiment\w*|benchmark\w*|datasets?|evaluated)\b/i.test(
      body,
    ) ||
    !/baseline|outperform|compared|more accurate|less than|better than|faster than|control group/i.test(
      body,
    )
  )
    return;
  if (/memory and power|energy efficiency/i.test(title))
    return {
      angle: "省下的算力是在训练时还是使用时？两笔成本要分开算。",
      ask: "把设备换成内存更小的手机，你会先测耗电、延迟还是准确率？为什么？",
    };
  if (/detectors?|detection/i.test(title))
    return {
      angle: "测试环境改变时，误报和漏报哪一种先增加？看看作者怎样挑测试集。",
      ask: "如果检测对象在真实人群中很少见，准确率还能说明一次判定有多可信吗？",
    };
  return /LLMs?|language models?|reasoning|AI agents?/i.test(title)
    ? {
        angle: "把熟悉的测试题换成陌生任务，模型的优势还在吗？找找作者怎么测。",
        ask: "如果给对照模型同样多的推理时间和工具，哪个结果最可能改变？",
      }
    : {
        angle: "先看研究者拿什么作对照，再判断实验里的改进能否带到真实场景。",
        ask: "实验排除了哪种干扰？把它放回真实环境后，你最想重做哪一次对比？",
      };
}
function plain(text: string) {
  return text
    .replace(/<[^>]{0,1000}>/g, " ")
    .replace(/&(?:nbsp|#160);/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseFeed(xml: string, source: Source, now: number) {
  const items: Article[] = [];
  const today = Date.parse(beijingDay(new Date(now)));
  const parser = new SaxesParser();
  const path: string[] = [];
  let received = 0;
  let entry: Record<string, string> | undefined;
  parser.on("doctype", () => {
    throw Error("Unexpected DTD");
  });
  parser.on("opentag", ({ name }) => {
    path.push(name);
    if (path.length > 40) throw Error("Deep XML");
    if (path.length === 3 && name === "item") entry = {};
  });
  function append(value: string) {
    const field = path[3];
    if (
      entry &&
      path.length === 4 &&
      ["title", "link", "description", "pubDate", "content:encoded"].includes(
        field,
      )
    ) {
      entry[field] = ((entry[field] ?? "") + value).slice(
        0,
        field === "content:encoded" ? 140000 : 3000,
      );
    }
  }
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", () => {
    if (path.pop() !== "item" || path.length !== 2 || !entry) return;
    const {
      title: raw = "",
      description = "",
      link = "",
      pubDate = "",
      "content:encoded": content = "",
    } = entry;
    entry = undefined;
    if (raw && link) received++;
    const title = plain(raw);
    const url = link.trim().split(/[?#]/)[0];
    // This engineering feed dates articles by their permalink, not channel pubDate.
    const pathDate =
      source.format === "工程复盘" ? url.split("/").slice(3, 6).join("-") : "";
    if (pathDate && !validDay(pathDate)) return;
    const published = Date.parse(pubDate || pathDate);
    if (
      !title ||
      title.length > 120 ||
      !source.article.test(url) ||
      !Number.isFinite(published) ||
      published > now
    )
      return;
    const date = beijingDay(new Date(published));
    if (today - Date.parse(date) >= 30 * 86400000 || !content) return;
    const review = screen(source, title, content);
    if (!review) return;
    const text = plain(description);
    if (text.length < 25) return;
    const desc =
      text.length > 160 ? [...text].slice(0, 160).join("") + "…" : text;
    const { site, tag, img, format } = source;
    items.push({
      title,
      tag,
      img,
      ...review,
      desc,
      body: desc ? [desc] : [],
      origin: {
        site,
        url,
        kind: "摘要",
        format,
        selection: "专栏筛选",
        date,
      },
    });
  });
  parser.write(xml).close();
  if (!received) throw Error("Unrecognized feed");
  return items
    .sort((a, b) => b.origin!.date.localeCompare(a.origin!.date))
    .slice(0, 12);
}

export async function downloadFeed(source: Source, now: number) {
  const res = await fetch(source.feed, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok || !res.body) throw Error("Unavailable feed");
  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let xml = "",
    size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4_000_000) throw Error("Large feed");
      xml += decoder.decode(value, { stream: true });
    }
    return parseFeed(xml + decoder.decode(), source, now);
  } finally {
    await reader.cancel();
  }
}
