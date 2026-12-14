import { articles, type Article } from "./content";
import type { State } from "./state";

// A small permanent set of original reading guides. Dates refer to the linked
// lesson or the first submission, never the day we downloaded it.
function guide(
  title: string,
  tag: string,
  img: number,
  site: "3Blue1Brown" | "arXiv",
  date: string,
  url: string,
  desc: string,
  ask: string,
): Article {
  return {
    title,
    tag,
    img,
    desc,
    ask,
    body: [desc],
    origin: {
      site,
      date,
      url,
      kind: "导读",
      format: site === "arXiv" ? "论文" : "图解",
    },
  };
}

export const guides = [
  guide(
    "图解 Transformer 的自注意力",
    "AI 前沿",
    0,
    "3Blue1Brown",
    "2024-04-07",
    "https://www.3blue1brown.com/lessons/attention/",
    "先看图里一个词的含义怎样受前文影响。沿着箭头找出查询、键和值，看看匹配分数怎样变成权重，又怎样决定取回哪些信息。",
    "如果只改了一个词的值向量，注意力权重也会跟着变吗？",
  ),
  guide(
    "Transformer 原论文里的多头注意力与位置编码",
    "AI 前沿",
    0,
    "arXiv",
    "2017-06-12",
    "https://arxiv.org/abs/1706.03762",
    "打开论文，先看图 1 的编码器，再对照第 3.2 节的多头注意力和第 3.5 节的位置编码。试着分别追踪词的内容和顺序信息。",
    "「猫追狗」和「狗追猫」用了同样的词，模型在哪里得到顺序线索？",
  ),
  guide(
    "RoFormer 怎样用旋转表示相对位置？",
    "AI 前沿",
    0,
    "arXiv",
    "2021-04-20",
    "https://arxiv.org/abs/2104.09864",
    "看懂 Transformer 的位置编码后，可以读第 3 节。先只看二维情形，画出查询和键旋转前后的夹角，再想它和两个词的距离有什么关系。",
    "把两个位置同时往后挪一格，相对角度会变吗？",
  ),
  guide(
    "用面积看懂贝叶斯定理",
    "数学与推理",
    2,
    "3Blue1Brown",
    "2019-12-22",
    "https://www.3blue1brown.com/lessons/bayes-theorem/",
    "把先验概率画成一块面积，再看新证据分别筛掉两侧的多少样本。最后只在保留下来的部分里比较占比，这就是图里的条件概率。",
    "如果换一群人，证据的可靠性没变，结果为什么可能不同？",
  ),
  guide(
    "梯度下降怎样让神经网络学会识别数字？",
    "数学与推理",
    2,
    "3Blue1Brown",
    "2017-10-16",
    "https://www.3blue1brown.com/lessons/gradient-descent/",
    "从一个参数的误差曲线读起，再看多个参数下的梯度。把每次移动看作一次小实验，比较步长不同，下一次的误差怎样变化。",
    "方向选对了，为什么走完一步误差还可能更大？",
  ),
  guide(
    "检索增强生成（RAG）怎样用到外部知识？",
    "AI 前沿",
    0,
    "arXiv",
    "2020-05-22",
    "https://arxiv.org/abs/2005.11401",
    "沿着图 1 的箭头，把检索到的文档和模型生成的回答分别圈出来。回到自己的知识库，找一个需要查证的问题，试着定位错误出现在哪一步。",
    "如果资料已经过时，怎样区分检索和生成各自的问题？",
  ),
];

export type Reading = Article & { customId?: string; added?: number };
export type Feed = {
  items: Article[];
  seen: string[];
  sources: { site: string; updated: string }[];
};

export function catalog(s: State, items: Article[]): Reading[] {
  const books = (s.library ?? []).map((a) => ({
    title: a.title,
    tag: a.tag,
    body: a.body,
    customId: a.id,
    added: a.time,
    img: [...a.tag].reduce((sum, ch) => sum + ch.codePointAt(0)!, 0) % 4,
    desc: a.desc || a.body[0].slice(0, 42),
    ask: a.ask || "读完这一篇，哪一个判断值得放到现实中验证？",
  }));
  // The existing reading and bookmark records are keyed by title.
  const titles = new Set(
    [...books, ...articles, ...guides].map((a) => a.title),
  );
  const urls = new Set<string>();
  const extra = items.filter((a) => {
    if (!a.origin || titles.has(a.title) || urls.has(a.origin.url))
      return false;
    urls.add(a.origin.url);
    titles.add(a.title);
    return true;
  });
  return [...books, ...articles, ...guides, ...extra];
}
