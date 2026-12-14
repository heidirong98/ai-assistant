import { withChinese } from "./reading-chinese";
import { articles, type Article } from "./content";
import type { State } from "./state";

// A small permanent set of original reading guides. Dates refer to the linked
// lesson or the first submission, never the day we downloaded it.
function guide(
  title: string,
  tag: string,
  img: number,
  site: string,
  date: string,
  url: string,
  desc: string,
  angle: string,
  ask: string,
  format: NonNullable<Article["origin"]>["format"] = site === "arXiv"
    ? "论文"
    : "图解",
  keywords?: string,
): Article {
  return {
    title,
    tag,
    img,
    desc,
    ask,
    angle,
    keywords,
    body: [desc],
    origin: {
      site,
      date,
      url,
      kind: "导读",
      format,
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
    "「苹果」指水果还是公司？沿着一根箭头看上下文怎样改变词义。",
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
    "词都没变，只调换顺序，模型怎么知道谁追谁？",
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
    "把词的位置变成角度，两个词相隔多远就藏在夹角里。",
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
    "同一条证据，放在两个不同的人群里，为什么会导向不同判断？",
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
    "沿着下坡方向走，下一步却可能站得更高。试着画出这种情形。",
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
    "资料找对了，答案仍可能出错。沿着论文的第一张图找出分界。",
    "如果资料已经过时，怎样区分检索和生成各自的问题？",
  ),
  guide(
    "注意力热力图能解释模型的判断吗？",
    "AI 前沿",
    0,
    "ACL · Jain 与 Wallace",
    "2019-06",
    "https://aclanthology.org/N19-1357/",
    "先看作者怎样寻找另一组注意力分布。某些任务里，分布变了，预测却可以很接近。这个实验挑战了仅凭一张热力图解释决策的做法。读的时候留意他们选了哪些模型，能把结论推到多远。",
    "把最亮的区域移到别处，预测几乎不变。那张图到底解释了什么？",
    "你会设计什么干预，区分模型关注了某个词和模型依赖它作出判断？",
    "论文",
    "注意力 可解释性",
  ),
  guide(
    "反方如何检验注意力的解释力？",
    "AI 前沿",
    0,
    "ACL · Wiegreffe 与 Pinter",
    "2019-11",
    "https://aclanthology.org/D19-1002/",
    "这篇回应先追问解释的标准，再给出几种对照。先读均匀权重和多次随机初始化两项实验。观察作者怎样估计模型自身的波动，再回头判断两张不同的热力图意味着什么。文中重点讨论循环网络，迁移到 Transformer 时还要重新检验。",
    "同一个模型重新训练，热力图本来就可能变化。差多少才值得怀疑？",
    "如果均匀分配注意力也能得到接近的预测，你会保留原来解释中的哪一部分？",
    "论文",
    "可解释性 对照实验",
  ),
  guide(
    "酒店降价换来更多客人，收入也会增加吗？",
    "商业研究",
    1,
    "康奈尔大学酒店研究中心",
    "2006-03-01",
    "https://ecommons.cornell.edu/entities/publication/58885f90-3d7b-461f-927b-ad9cb826a241",
    "这份研究把六千多家酒店与各自的竞争对手比较。先找相对房价偏低的那组，对照入住率和每间可售房收入。再读不同市场档次里的例外。样本来自 2001 至 2003 年，既有的品牌和地段差异也可能影响结果。",
    "同一批酒店，用入住率和每间可售房收入排两次名，结论可能相反。",
    "如果你负责一家新开业的酒店，怎样区分促销带来的新增客人和本来就会来的客人？",
    "案例",
    "定价 酒店 收益管理 房价 RevPAR 降价 利润",
  ),
  guide(
    "管理方法能改变工厂的生产率吗？",
    "商业研究",
    1,
    "NBER · 工作论文",
    "2011-01",
    "https://www.nber.org/papers/w16658",
    "经营好的企业往往也管理得好，先后顺序却很难分辨。研究人员在印度纺织企业做实地实验，随机选出一部分工厂提供管理咨询。读摘要时，把质量、库存和效率分开，想想哪一项变化最能支持作者的解释。",
    "随机给一些工厂提供咨询，能把管理方法的作用和老板的能力分开吗？",
    "如果同一企业的不同工厂会互相学习，估计出来的效果可能偏向哪边？",
    "研究",
    "企业管理 团队 绩效 实验 效率",
  ),
  guide(
    "提高最低工资后，快餐店少雇人了吗？",
    "社会经济",
    1,
    "NBER · 工作论文",
    "1993-10",
    "https://www.nber.org/papers/w4509",
    "在新泽西州调整最低工资前后，研究者调查了该州和邻州宾夕法尼亚的快餐店。先画出两地各自的变化，再比较两份变化的差。重点是邻州能否近似代表没有调整政策时的新泽西州。",
    "只看一个州的前后变化，和再看一眼隔壁州，可能得到不同答案。",
    "如果新泽西的快餐业原本就在扩张，你还需要哪几期数据来判断政策的影响？",
    "研究",
    "就业 政策 因果推断 双重差分",
  ),
  guide(
    "给历史编一条假政策，统计模型会信吗？",
    "社会经济",
    1,
    "NBER · 工作论文",
    "2002-03",
    "https://www.nber.org/papers/w8841",
    "作者把虚构的政策时间放进真实工资数据中，检查双重差分会多频繁地报告显著结果。想一想同一个州连续几年的工资为什么彼此相关，以及这怎样改变我们对样本量的直觉。",
    "一项根本没发生过的政策，也可能跑出显著效果。这个反例能帮你检查自己的实验。",
    "回到一次产品上线评估，把上线日提前三周，仍能测出增长时你会先查什么？",
    "研究",
    "双重差分 统计 显著性 政策 实验 因果推断",
  ),
  guide(
    "半小时的会，为什么会占掉一个下午？",
    "工作与思考",
    2,
    "Paul Graham",
    "2009-07",
    "https://www.paulgraham.com/makersschedule.html",
    "作者把按小时安排事务的工作和需要连续时间创作的工作放在同一张日历上。看完他把约谈集中到固定时段的做法，再画一遍你上周最忙的那一天。会议总时长保持不变，只移动位置。",
    "两张日历空闲时间一样多，真正能用来写程序或文章的时间却不同。",
    "如果把会议都挪到下午四点，谁能多出一整段时间，谁又会多等半天？",
    "随笔",
    "会议 时间管理 专注 沟通 效率 工作 节奏",
  ),
  guide(
    "产品刚起步时，创始人为什么亲自上门？",
    "产品与商业",
    1,
    "Paul Graham",
    "2013-07",
    "https://www.paulgraham.com/ds.html",
    "读 Stripe 帮用户安装和 Airbnb 上门拍照的两段。把每个动作分成两栏，一栏写它替用户省掉的麻烦，另一栏写创业者借此观察到的信息。再想想这些故事没有给出的失败样本。",
    "上门服务既可能帮你发现真正的需求，也可能掩盖产品本身很难用。",
    "撤掉人工帮助后，你会观察用户的哪个动作，判断产品能否独立成立？",
    "案例",
    "创业 产品设计 用户体验 需求 增长 冷启动",
  ),
  guide(
    "苏轼《石钟山记》里的两次验证",
    "人文阅读",
    3,
    "苏轼 · 维基文库",
    "北宋",
    "https://zh.wikisource.org/wiki/石鐘山記",
    "把白天敲石和夜里乘舟两段对读。苏轼听到了不同的声响，也看到了不同的地形。把文章结尾先遮住，分别写下这些见闻能解释什么，再看看作者把结论推进了多远。",
    "听见钟声，足以解释山为什么得名吗？两次实地观察各自留下了什么疑点？",
    "如果还能重访一次，你会在什么水位、风向和位置重新听？为什么？",
    "原典",
    "苏轼 散文 古文 历史 观察 验证",
  ),
  guide(
    "王安石怎样回复一封反对自己的信？",
    "人文阅读",
    3,
    "王安石 · 维基文库",
    "北宋",
    "https://zh.wikisource.org/wiki/答司馬諫議書",
    "读《答司马谏议书》时，在左边抄下司马光提出的质疑，右边写王安石如何回应。特别留意他怎样解释职权、兴事和理财。把通过改换定义回答的部分圈出来，再找出还需要事实才能判定的部分。",
    "两人都在谈改革，却连什么算越权都没有说到一起。争论应该先从哪里开始？",
    "如果让你替司马光回一封短信，哪条质疑仍然成立？你会用什么证据追问？",
    "原典",
    "宋代 历史 变法 沟通 争论 写作",
  ),
  guide(
    "《读孟尝君传》里，怎样才算识人？",
    "人文阅读",
    3,
    "王安石 · 维基文库",
    "北宋",
    "https://zh.wikisource.org/wiki/讀孟嘗君傳",
    "先把通行说法写成一句话，再读王安石的反驳。两边都承认孟尝君靠门客脱险，却用了不同的标准衡量人才。一边看危急时刻能否解围，另一边问能否改变整个局势。",
    "同一件脱险的事，为什么既能证明孟尝君爱才，也能被拿来批评他？",
    "把这两套标准放进团队招人决策，哪一种贡献容易被你漏掉？",
    "原典",
    "历史 人才 招聘 判断 管理 古文",
  ),
].map(withChinese);

// Each pair uses a different test or argument. Keep links in the reviewed
// catalog instead of following URLs supplied by a feed.
const pairs = [
  ["https://aclanthology.org/N19-1357/", "https://aclanthology.org/D19-1002/"],
  ["https://www.nber.org/papers/w4509", "https://www.nber.org/papers/w8841"],
  [
    "https://zh.wikisource.org/wiki/答司馬諫議書",
    "https://zh.wikisource.org/wiki/讀孟嘗君傳",
  ],
  [
    "https://www.3blue1brown.com/lessons/attention/",
    "https://arxiv.org/abs/1706.03762",
  ],
];
export function companion(article: Article) {
  if (article.origin?.kind !== "导读") return;
  const url = article.origin.url;
  const other = pairs
    .find((pair) => pair.includes(url))
    ?.find((u) => u !== url);
  return other ? guides.find((g) => g.origin?.url === other) : undefined;
}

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
  const urls = new Set(guides.map((a) => a.origin!.url));
  const retained = new Set([
    ...s.stars,
    ...s.read,
    ...s.notes.map((n) => n.source),
  ]);
  const extra = items.filter((a) => {
    if (
      !a.origin ||
      titles.has(a.title) ||
      urls.has(a.origin.url) ||
      (!a.origin.selection && !retained.has(a.title))
    )
      return false;
    urls.add(a.origin.url);
    titles.add(a.title);
    return true;
  });
  return [...books, ...articles, ...guides, ...extra.map(withChinese)];
}
