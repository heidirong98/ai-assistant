import { SaxesParser } from "saxes";
import type { Article } from "./content";
import { beijingDay } from "./reflections.mjs";

type Source = {
  site: string;
  feed: string;
  article: RegExp;
  tag: string;
  img: number;
  ask: string;
};

// These are the only outbound requests. A topic, user URL or note must never
// become a request parameter. Article links are for the reader to open.
export const sources: Source[] = [
  {
    site: "爱范儿",
    feed: "https://www.ifanr.com/feed",
    article: /^https:\/\/www\.ifanr\.com\/\d+$/,
    tag: "科技与产品",
    img: 0,
    ask: "这项技术改变了使用者的哪一步？有哪些实际体验可以验证？",
  },
  {
    site: "36氪",
    feed: "https://www.36kr.com/feed",
    article: /^https:\/\/36kr\.com\/p\/\d+$/,
    tag: "商业观察",
    img: 1,
    ask: "文中提到的变化会给谁带来收益？还缺哪些成本信息？",
  },
  {
    site: "中新网 · 财经",
    feed: "https://www.chinanews.com.cn/rss/finance.xml",
    article:
      /^https:\/\/www\.chinanews\.com\.cn\/[a-z]+\/\d{4}\/\d\d-\d\d\/\d+\.shtml$/,
    tag: "社会经济",
    img: 1,
    ask: "文中哪些信息可以用来和过去同一时期做比较？",
  },
  {
    site: "中新网 · 文化",
    feed: "https://www.chinanews.com.cn/rss/culture.xml",
    article:
      /^https:\/\/www\.chinanews\.com\.cn\/[a-z]+\/\d{4}\/\d\d-\d\d\/\d+\.shtml$/,
    tag: "人文阅读",
    img: 3,
    ask: "文中哪个细节让你想去看看原作或现场？",
  },
  {
    site: "MIT News",
    feed: "https://news.mit.edu/rss/topic/artificial-intelligence2",
    article: /^https:\/\/news\.mit\.edu\/\d{4}\/[a-z0-9-]+$/,
    tag: "AI 前沿",
    img: 0,
    ask: "这项研究解决了什么具体问题？实验覆盖了哪些场景？",
  },
];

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
  const parser = new SaxesParser();
  const path: string[] = [];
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
      ["title", "link", "description", "pubDate"].includes(field)
    ) {
      entry[field] = ((entry[field] ?? "") + value).slice(0, 3000);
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
    } = entry;
    entry = undefined;
    const title = plain(raw);
    const url = link.trim().split(/[?#]/)[0];
    const published = Date.parse(pubDate);
    if (
      !title ||
      title.length > 120 ||
      !source.article.test(url) ||
      !Number.isFinite(published) ||
      published > now ||
      published < now - 90 * 86400000 ||
      /^(科氪|推广|广告|早报|早读|晨报|8点1氪)|限时优惠|领券|到手价/.test(title)
    )
      return;
    const text = plain(description)
      .split(/#?欢迎关注爱范儿/)[0]
      .trim();
    const desc =
      text.length > 110 ? [...text].slice(0, 110).join("") + "…" : text;
    const { site, tag, img, ask } = source;
    items.push({
      title,
      tag,
      img,
      ask,
      desc,
      body: desc ? [desc] : [],
      origin: {
        site,
        url,
        kind: "摘要",
        date: beijingDay(new Date(published)),
      },
    });
  });
  parser.write(xml).close();
  return items.slice(0, 12);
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
      if (size > 1_500_000) throw Error("Large feed");
      xml += decoder.decode(value, { stream: true });
    }
    return parseFeed(xml + decoder.decode(), source, now);
  } finally {
    await reader.cancel();
  }
}
