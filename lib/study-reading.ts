import { articles } from "./content";

// These readings stay available without a provider. They never answer or route model requests.
const shelf = [
  ...articles,
  {
    title: "Transformer 入门",
    tag: "自注意力",
    desc: "从词的上下文到注意力权重",
    body: [
      "Transformer 把文字转成向量，再用自注意力让每个位置从上下文取信息。比如「削苹果」和「苹果手机」，能看到整句的模型可以从「削」或「手机」得到线索，更新「苹果」的表示。",
      "每个位置生成三组向量。查询 Q 表示它要找什么，键 K 表示各位置能匹配什么，值 V 是实际取回的信息。",
      "用 Q 和各个 K 做点积、缩放，再用 softmax 变成权重。两个位置权重是 0.8 和 0.2 时，输出就是 0.8 × V₁ + 0.2 × V₂。多个头可以提取不同线索，每层还有前馈网络加工信息。",
    ],
    ask: "在「鼠标放在桌上」和「松鼠爬上树」中，哪些线索能改变「鼠」的表示？试着用权重解释。",
  },
];
export function matchingReading(input: string) {
  const query = input
    .toLowerCase()
    .replace(
      /为什么|我想了解|是什么|如何|怎么|一个|什么|我们|这个|想要|可以/g,
      " ",
    );
  if (!query.trim()) return;
  return shelf
    .map((article) => {
      const words =
        (article.title + " " + article.tag + " " + article.desc)
          .toLowerCase()
          .match(/[a-z]{2,}|[\u4e00-\u9fff]+/g) ?? [];
      let score = 0;
      for (const word of words) {
        if (/^[a-z]/.test(word)) {
          if (query.includes(word)) score += word.length;
          continue;
        }
        for (let i = 0; i < word.length - 1; i++)
          if (query.includes(word.slice(i, i + 2))) score++;
      }
      return { article, score };
    })
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score)[0]?.article;
}
