import type { Article } from "./content";

// Bilingual notes for selected originals. They attach to the public URL, so
// they also work for yesterday's cache without changing title-based bookmarks.
const mit = "https://news.mit.edu/2026/";
const fed = "https://libertystreeteconomics.newyorkfed.org/2026/";
const excerpts: Record<
  string,
  { title: string; summary: string; angle?: string; ask?: string }
> = {
  [mit +
  "reasoning-system-guides-llms-choose-best-problem-solving-strategy-1210"]: {
    title: "怎样让大语言模型选对解题策略？",
    summary:
      "AlgoPilot 先引导大语言模型选择解题方法，再处理机器人任务规划、供应链优化等复杂问题。在覆盖 66 个领域的 13 组基准测试中，研究团队报告模型的平均准确率从约 38% 提高到 72%。",
    angle: "同一道题，先选方法再求解，为什么可能比让模型多想一会儿更有效？",
    ask: "如果给两个模型相同的推理时间，你会怎样检验选方法这一步到底有没有帮助？",
  },
  [mit + "better-way-to-identify-unknown-molecules-1209"]: {
    title: "用深度学习识别未知分子",
    summary:
      "ICEBERG 模型可以根据质谱信息推测分子结构，有望用于污染监测等场景。在研究团队的测试中，正确结构出现在前十个候选答案中的比例最高达到 92%。",
    angle: "十个候选里有一个正确答案，和第一次就答对，差别有多大？",
    ask: "如果每验证一个候选都很贵，你会用哪个指标来比较两种方法？",
  },
  [mit +
  "designing-deep-learning-models-require-less-memory-power-when-deployed-1209"]:
    {
      title: "怎样设计部署后更省内存和电力的深度学习模型？",
      summary:
        "工程师可以用一项新技术为具体任务设计模型，同时减少训练所需的时间、费用和电力。研究人员还关注模型实际运行时要占用多少内存、消耗多少能源。",
    },
  [mit + "new-form-memory-helps-robots-learn-complex-skills-1201"]: {
    title: "一种新的记忆方式怎样帮助机器人学习复杂技能？",
    summary:
      "研究人员用大型视觉语言模型教小模型记住周围环境的关键细节。在模拟和真实机械臂测试中，机器人拿起并收好方块的成功率约为 92%，比次优方法高约 25 个百分点。",
    angle: "机器人看不到刚才的物体时，需要记住整段画面，还是只记几个细节？",
    ask: "如果把方块移动到另一个位置，怎样判断机器人是在依靠旧记忆还是当前观察？",
  },
  [mit +
  "featherweight-flying-robot-carries-its-own-sensors-and-computers-1118"]: {
    title: "把传感器和计算机装上超轻飞行机器人",
    summary:
      "这种微型机器人无需外接动作捕捉系统就能快速飞行，向农业和工业巡检等应用场景又迈进了一步。",
  },
  [mit + "helping-ai-text-detectors-keep-up-with-changing-conditions-1118"]: {
    title: "如何让 AI 文本检测器跟上变化？",
    summary:
      "模型不断更新，生成的文字也可能经过改写。研究人员尝试用更灵活的训练方法，让文本检测器在面对这些变化时仍能保持较稳定的表现。",
  },
  [fed + "12/when-flood-insurance-prices-reflect-risk-who-stays-covered/"]: {
    title: "洪水保险按风险定价后，谁还保得起？",
    summary:
      "美国调整洪水保险定价，让保费更贴近实际风险。研究人员发现，低收入社区的续保率降幅更大，其中洪水风险较高的房产尤其明显。定价更精细之后，保障缺口可能反而扩大。",
  },
  [fed + "11/as-corporate-bond-markets-grow-is-bank-lending-shrinking/"]: {
    title: "企业债券市场扩大，银行贷款就在缩水吗？",
    summary:
      "过去三十年，全球企业债券市场大幅扩张。债券规模占经济总量的比重上升，既可能是企业用发债替代贷款，也可能是企业总体借款变多。要区分两种情况，需要一起看负债总额和构成。",
  },
  [fed +
  "11/what-do-foreign-trends-tell-us-about-future-u-s-labor-force-dynamics/"]: {
    title: "从其他国家的经历看美国劳动力的未来",
    summary:
      "随着净移民锐减，美国劳动年龄人口的增长接近停滞。研究人员回顾了其他发达经济体自 2014 年以来的经历，考察劳动参与率的变化能在多大程度上抵消人口老龄化的影响。",
    angle: "劳动年龄人口减少，实际参加工作或找工作的人也会减少吗？",
  },
  [fed + "11/does-the-stock-market-stigmatize-banks-that-borrow-from-the-fed/"]:
    {
      title: "银行向美联储借钱，股市会把它视为危险信号吗？",
      summary:
        "银行担心借款被视为财务脆弱的表现，可能因此不愿在恐慌中寻求救助。研究人员追踪了 2023 年银行挤兑初期，上市银行首次向美联储借款前后投资者对其风险的判断。",
      angle: "借款之后股价下跌，怎样分清这是借款的影响，还是银行原有的困难？",
    },
  [fed + "11/can-workers-predict-job-finding-and-job-loss/"]: {
    title: "人们能准确预判自己找到工作或失业的可能性吗？",
    summary:
      "研究人员将纽约联储消费者预期调查中的个人判断与人口调查记录的实际就业变化相比较，考察人们对找到工作和失去工作的预期有多准确。",
    angle: "一群人对就业形势的平均判断很准，每个人对自己的判断也准吗？",
  },
  "https://ecommons.cornell.edu/entities/publication/58885f90-3d7b-461f-927b-ad9cb826a241":
    {
      title: "酒店降价换来更多客人，收入也会增加吗？",
      summary:
        "研究比较了 2001 至 2003 年六千多家酒店。相对竞争对手定价更低的酒店争取到了更多客人，但每间可售房收入没有更高。定价较高的酒店入住率较低，这项收入指标反而更高。",
    },
  "https://www.nber.org/papers/w16658": {
    title: "管理方法能改变工厂的生产率吗？",
    summary:
      "研究人员随机向部分印度纺织厂提供免费管理咨询。这版工作论文报告，采用新管理方法的工厂平均生产率提高了约 11%，产品质量和效率有所改善，库存也有所减少。",
  },
  "https://www.nber.org/papers/w4509": {
    title: "提高最低工资后，快餐店少雇人了吗？",
    summary:
      "研究者对比新泽西州加薪前后的快餐店用工情况，并把邻州的门店作为参照。在这次调查中，提高最低工资的地区没有出现相对的就业下降。",
  },
  "https://www.nber.org/papers/w8841": {
    title: "给历史编一条假政策，统计模型会信吗？",
    summary:
      "作者把虚构的法规随机放进各州的真实工资数据。若忽略同一地区不同年份间的相关性，常见的统计方法会低估不确定性，甚至会把虚构的政策判为有效。",
  },
};
export function withChinese(a: Article): Article {
  const text = a.origin && excerpts[a.origin.url];
  if (!text) return a;
  const { angle, ask, ...zh } = text;
  return { ...a, zh, angle: angle ?? a.angle, ask: ask ?? a.ask };
}

export function englishSource(a: Article) {
  const url = a.origin?.url;
  return (
    !!url &&
    /^https:\/\/(?:news\.mit\.edu|libertystreeteconomics\.newyorkfed\.org|www\.3blue1brown\.com|arxiv\.org|aclanthology\.org|ecommons\.cornell\.edu|www\.nber\.org|www\.paulgraham\.com)\//.test(
      url,
    )
  );
}

export function translatedPage(a: Article) {
  const url = a.origin?.url;
  if (
    !url ||
    !englishSource(a) ||
    /^https:\/\/(?:ecommons\.cornell\.edu|www\.nber\.org)\//.test(url)
  )
    return;
  return (
    "https://translate.google.com/translate?" +
    new URLSearchParams({ sl: "en", tl: "zh-CN", hl: "zh-CN", u: url })
  );
}
