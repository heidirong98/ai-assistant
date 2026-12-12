import { linkedReviews, type Note, type State } from "./state";
import { articles } from "./content";

export const kinds = ["随想", "问题", "观点", "诗文", "节奏", "复盘"] as const;
export type Capture = Pick<
  Note,
  "id" | "time" | "body" | "kind" | "source" | "followUpId"
>;

export function captureFrom(value: unknown, now = Date.now()): Note | null {
  if (!value || typeof value !== "object") return null;
  const { id, kind, body, time, source, followUpId } = value as Capture;
  if (
    typeof id !== "string" ||
    !/^[0-9a-f-]{32,64}$/.test(id) ||
    typeof body !== "string" ||
    !body.trim() ||
    body.length > 12000 ||
    !Number.isSafeInteger(time) ||
    time < 1 ||
    time > now + 300000 ||
    typeof source !== "string" ||
    source.length > 128 ||
    !kinds.some((k) => k === kind) ||
    (followUpId !== undefined &&
      (typeof followUpId !== "string" ||
        !followUpId ||
        followUpId.length > 128))
  )
    return null;
  return {
    id,
    kind,
    body: body.trim(),
    source,
    time,
    createdAt: time,
    followUpId,
    public: false,
  };
}

// Suggestions stay local. Show the exact note that prompted each suggestion.
const practices = [
  {
    match: /催|着急|紧张|焦虑|沟通|进度|节奏|ddl/i,
    title: "给沟通留一点余地",
    action:
      "把已知的阻塞和担心的风险分开写。和对方约好下次同步时间，再观察进度有没有受影响。",
    read: 7,
  },
  {
    match: /指标|产品|业务|预警|商业|订单|用户|收入|价格|酒店/,
    title: "怎样判断这次改变有用？",
    action:
      "先写下你预期会改变的用户行为。再想一想，假如什么都不做，这个变化还会发生吗？找一个可比较的例子。",
    read: 1,
  },
  {
    match: /代码|AI|技术|模型|检索|评测|agent/i,
    title: "给判断找一个反例",
    action:
      "选一条真实的失败现象，用模拟输入重现。写出预期结果，再改一个条件，看看失败还会不会发生。",
    read: 4,
  },
  {
    match: /诗|写作|阅读|散文|宋词|历史/,
    title: "读出自己的理解",
    action:
      "合上原文，用三句话复述刚才打动你的地方。再翻回去看，哪一句是你自己的理解？",
    read: 3,
  },
  {
    match: /.*/,
    title: "再看一次当时的问题",
    action: "试着补全这句话 —— 我现在的判断是……如果看到……我愿意改变这个判断。",
    read: 2,
  },
];
export function coaching(notes: State["notes"]) {
  const reviewed = linkedReviews(notes);
  return notes
    .filter(
      (n) =>
        !n.outcome?.trim() &&
        !n.takeaway?.trim() &&
        !reviewed.has(n.id) &&
        ["节奏", "问题", "观点"].includes(n.kind),
    )
    .slice(0, 5)
    .map((note) => {
      const practice = practices.find((p) =>
        p.match.test(note.kind + note.body),
      )!;
      return {
        note,
        title: practice.title,
        action: practice.action,
        reading: articles[practice.read],
      };
    });
}
