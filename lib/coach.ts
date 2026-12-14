import { learningIntent, studyQuestion } from "./study";
import { articles } from "./content";
import { linkedReviews, type Note } from "./state";
import { beijingDay } from "./reflections.mjs";

export const practices = [
  {
    label: "沟通节奏",
    heading: "今天，试着慢半拍。",
    match: /着急|催促|催进度|想催|紧张|焦虑|沟通|节奏|同步时间|截止|ddl/i,
    title: "这次沟通晚一点，会耽误哪一步？",
    action:
      "先确认哪一步真会耽误交付。若还没到约定时间，试着只问一句「哪里需要我帮忙？我们几点再碰一下？」",
    example: "如果先约好同步时间，少问一次进度，会影响交付吗？",
    review: "少问一次以后，交付和对方的回应有什么变化？",
    read: 7,
  },
  {
    label: "商业判断",
    heading: "算清这笔增量。",
    match: /营收|利润|转化率|收益|成本|补贴|增量|定价|折扣|商业|roi/i,
    title: "哪些结果原本就会发生？",
    action:
      "选两组客源和时段相近的订单，比较策略前后的变化。把补贴和额外人力算进去，再看看还剩多少增量。",
    example: "如果扣掉补贴后没有增量，我会重新考虑这项策略。",
    review: "扣除自然波动和投入后，原来的判断还成立吗？",
    read: 6,
  },
  {
    label: "产品验证",
    heading: "看看用户怎么做。",
    match: /指标|产品|业务|预警|订单|用户|功能|使用|酒店|需求|商家|上线/,
    title: "上线以后，谁改变了做法？",
    action:
      "选一位真实使用者，看看收到信息后有没有采取行动。再找一次没有提醒的相似情境，对比两次的用户行为。",
    example: "若提醒真的有用，收到提醒的人会更早处理异常。",
    review: "实际观察到哪一步行为变化？还有什么解释？",
    read: 1,
  },
  {
    label: "技术验证",
    heading: "给反例留个位置。",
    match:
      /代码|\bAI\b|技术|模型|检索|评测|agent|故障|接口|性能|延迟|数据质量|排查/i,
    title: "怎样让这个判断经得起反例？",
    action:
      "留下一条失败样本和一条正常样本。先写下预期，再只改一个条件重跑，看看哪条结果和预想不同。",
    example: "如果只换掉检索结果，回答仍然出错，就要检查生成环节。",
    review: "哪个样本推翻或支持了你的判断？下一次先查哪里？",
    read: 4,
  },
  {
    label: "阅读表达",
    heading: "合上书，写几句。",
    match: /诗|写作|阅读|散文|宋词|历史|日语|表达|措辞/,
    title: "哪一句是你自己的理解？",
    action:
      "合上原文，写下打动你的一个细节。再翻回去看看，哪些来自原文，哪些是你自己的解释。",
    example: "先写一个画面，删去形容情绪的词，看看读者还能读出什么。",
    review: "重读以后，哪句话你仍愿意保留？",
    read: 3,
  },
  {
    label: "独立判断",
    heading: "先写下自己的看法。",
    match: /.*/,
    title: "什么证据会让你改变想法？",
    action:
      "把亲眼观察到的事和自己的推测分开。挑一个最没把握的推测，找一个能推翻它的例子。",
    example: "我目前的判断是……如果看到……我会改变想法。",
    review: "试过以后，哪一点和你原先想的不一样？",
    read: 2,
  },
];

const learning = {
  label: "理解新知",
  heading: "从你的问题开始。",
  match: learningIntent,
  title: "你想弄懂什么？",
  action: "在今日打开这个问题，请小橘举例解释。读完后，试着用自己的话讲一遍。",
  example: "我现在的理解是……还没弄懂的是……",
  review: "能换一个例子讲清楚吗？",
  read: 2,
};
export function practiceFor(n: Pick<Note, "kind" | "body">) {
  if (learningIntent.test(n.body)) return learning;
  if (n.kind === "节奏" || /催/.test(n.body)) return practices[0];
  return practices.find((p) => p.match.test(n.body))!;
}
export function dayOf(n: Note) {
  // Desktop edits change time. Preserve the date selected at import.
  return n.signal
    ? (n.source.match(/^每日回顾 · (\d{4}-\d\d-\d\d)$/)?.[1] ??
        beijingDay(new Date(n.createdAt ?? n.time)))
    : beijingDay(new Date(n.time));
}
function eligible(n: Note) {
  return (
    !n.public &&
    !n.checkOn &&
    !n.study &&
    n.kind !== "复盘" &&
    !!n.body.trim() &&
    (!!n.signal ||
      !!studyQuestion(n) ||
      ["节奏", "问题", "观点"].includes(n.kind))
  );
}
export function coaching(notes: Note[]) {
  const reviewed = linkedReviews(notes.filter((n) => !n.public));
  return notes
    .filter(
      (n) =>
        eligible(n) &&
        !n.outcome?.trim() &&
        !n.takeaway?.trim() &&
        !reviewed.has(n.id),
    )
    .map((n) => suggestion(n, practiceFor(n)));
}

// Both tabs show the same thread. A completed review rests until tomorrow.
export function dailyFocus(notes: Note[], now: Date) {
  const today = beijingDay(now);
  const prompts = coaching(notes);
  const openIds = new Set(prompts.map((p) => p.note.id));
  const originals = new Set(notes.filter(eligible).map((n) => n.id));
  const completed = notes
    .filter(
      (n) =>
        !n.public &&
        n.kind === "复盘" &&
        n.followUpId &&
        originals.has(n.followUpId) &&
        n.body.trim() &&
        beijingDay(new Date(n.createdAt ?? n.time)) === today,
    )
    .sort((a, b) => (b.createdAt ?? b.time) - (a.createdAt ?? a.time))[0];
  if (completed) return { prompts, openIds, active: undefined, completed };

  let active = prompts.find((item) => item.note.hypothesis?.trim());
  if (!active) {
    let latest = "";
    for (const item of prompts) {
      const day = dayOf(item.note);
      if (
        day > latest ||
        (day === latest &&
          item.note.signal === "困境" &&
          active?.note.signal !== "困境")
      ) {
        active = item;
        latest = day;
      }
    }
  }
  return { prompts, openIds, active, completed };
}

export function suggestion(note: Note, practice: (typeof practices)[number]) {
  const positive = note.signal === "做得好";
  const title = positive ? "这次做对了哪一步？" : practice.title;
  const action = positive
    ? "找出一个你主动做过、下次还能重复的动作。再想一想，换个人或换个场景，它还管用吗？"
    : practice.action;
  const example = positive
    ? "下次碰到……我会再试一次……观察……"
    : "例如，" + practice.example;
  const review = positive
    ? "这次再用，什么条件让它依然有效，或不再适用？"
    : practice.review;
  return {
    note,
    practice,
    title,
    action,
    example,
    review,
    reading: articles[practice.read],
  };
}

// Count calendar days, not imports. Evidence remains on the device.
export function historyFor(
  notes: Note[],
  current: ReturnType<typeof suggestion>,
  now: Date,
) {
  const today = beijingDay(now);
  const fortnight = Array.from({ length: 14 }, (_, index) =>
    new Date(Date.parse(today) - (13 - index) * 86400000)
      .toISOString()
      .slice(0, 10),
  );
  const reviewed = linkedReviews(notes.filter((n) => !n.public));
  const related = notes.filter(
    (n) => eligible(n) && practiceFor(n) === current.practice,
  );
  const recent = related.filter((n) => {
    const day = dayOf(n);
    return day >= fortnight[0] && day <= today;
  });
  const dates = new Set(recent.map(dayOf));
  const timeline = fortnight.map((day) => ({ day, marked: dates.has(day) }));
  const experience = related
    .filter((n) => n.id !== current.note.id)
    .map((n) => {
      const review = reviewed.get(n.id);
      return {
        note: n,
        time: review?.time ?? n.time,
        body:
          n.takeaway?.trim() ||
          n.outcome?.trim() ||
          review?.body ||
          (n.signal === "做得好" ? n.body : ""),
      };
    })
    .filter((n) => n.body)
    .sort((a, b) => b.time - a.time)[0];
  return { days: dates.size, recent, experience, timeline };
}
