import type { Article } from "./content";
import type { Note, Message } from "./state";

export const memorySource = "小橘记忆";
export function thoughtText(n: Note) {
  return [
    n.title,
    n.body,
    n.hypothesis && "假设：" + n.hypothesis,
    n.outcome && "结果：" + n.outcome,
    n.takeaway && "定见：" + n.takeaway,
    n.source && "出处：" + n.source,
  ]
    .filter(Boolean)
    .join("\n");
}

const common = new Set(
  "这个 那个 什么 怎么 为什么 可能 觉得 一个 可以 需要 我们 自己 还是 但是 如果 因为 所以 现在 以后 没有 时候 这样 是否 应该 进行 如何 通过 以及 对于 文章 问题 思考 讨论 观点 认为 了解 分析".split(
    " ",
  ),
);
function terms(text: string) {
  const result = new Set<string>();
  for (const [word] of text
    .toLowerCase()
    .matchAll(/[a-z0-9]{2,}|[\p{Script=Han}]+/gu)) {
    if (/^[a-z0-9]/.test(word)) result.add(word);
    else
      for (let i = 1; i < word.length; i++) {
        const pair = word.slice(i - 1, i + 1);
        if (
          !common.has(pair) &&
          !/[的了是我你他在有和也就会这那吗呢]/.test(pair)
        )
          result.add(pair);
      }
  }
  return result;
}
export function relatedThought(text: string, notes: Note[], exclude?: string) {
  const query = terms(text);
  let best: { note: Note; matches: string[] } | undefined;
  for (const note of notes) {
    if (note.id === exclude) continue;
    const matches = [...terms(thoughtText(note))].filter((t) => query.has(t));
    if (matches.length >= 2 && matches.length > (best?.matches.length ?? 0))
      best = { note, matches };
  }
  return best;
}

// Title is the stable key shared by the reader, archived feed and old notes.
// Never substitute the last opened article or a similar-looking search result.
export function noteArticle(n: Note, articles: Article[]) {
  if (!n.source) return;
  const matches = articles.filter((a) => a.title === n.source);
  return matches.length === 1 ? matches[0] : undefined;
}

export function discussionTurn(n: Note, messages: Message[]) {
  // Older versions sent an automatic request for a counterexample instead
  // of the note. Preserve those replies in history, outside the active turn.
  return messages.find(
    (m) => m.agent?.thoughtId === n.id && m.agent.thoughtTime === n.time,
  );
}

export function excerpt(a: Article) {
  const kind =
    a.origin?.kind === "摘要"
      ? "原站摘要"
      : a.origin?.kind === "导读"
        ? "知行导读"
        : "文章节选";
  return [
    a.zh?.title && a.title !== a.zh.title ? "原题：" + a.title : "",
    a.zh && "中文摘译：" + a.zh.summary,
    kind + "：" + a.body.join("\n"),
  ]
    .filter(Boolean)
    .join("\n");
}

function shorten(s: string, limit: number) {
  if (s.length <= limit) return s;
  const tail = Math.floor(limit / 3);
  return s.slice(0, limit - tail - 5) + "…中略…" + s.slice(-tail);
}

export function discussionInput(
  note: Note,
  draft: string,
  article?: Article,
  memory?: Note,
) {
  const text = note.body.trim();
  const title = article?.zh?.title || article?.title;
  const question =
    draft.trim() ||
    (text.length <= 2000 ? text : "请直接回应我在笔记里提出的问题和想法。");
  const original = thoughtText(note);
  const more = memory ? "我确认过的记忆：" + memory.body.slice(0, 600) : "";
  const source = article ? "《" + title + "》\n" + excerpt(article) : "";
  const available = 7996 - more.length;
  const readingLimit = Math.min(
    source.length,
    Math.max(Math.floor(available / 2), available - original.length - 5),
  );
  const material = [
    shorten("笔记：" + original, available - readingLimit),
    shorten(source, readingLimit),
    more,
  ]
    .filter(Boolean)
    .join("\n\n");
  return { q: question, topic: (title || "我的思考").slice(0, 128), material };
}

// Walk only the selected branch. Keep recent turns, then compact older ones
// to the user's words so a correction can outlive a long model response.
export function threadContext(last: Message | undefined, history: Message[]) {
  const turns = [];
  const seen = new Set<string>();
  const byId = new Map(history.map((m) => [m.agent?.id, m]));
  let turn = last;
  while (turn?.agent && turns.length < 16) {
    const a = turn.agent;
    if (
      seen.has(a.id) ||
      a.thoughtId !== last?.agent?.thoughtId ||
      a.thoughtTime !== last?.agent?.thoughtTime
    )
      break;
    seen.add(a.id);
    const depth: number = turns.length;
    turns.push({
      id: a.id,
      question: shorten(turn.question, depth < 6 ? 2000 : 300),
      answer: depth < 6 ? shorten(turn.answer, depth ? 1800 : 4000) : undefined,
    });
    turn = a.parent ? byId.get(a.parent) : undefined;
  }
  return turns.reverse();
}

export const memoryKinds = [
  "成长目标",
  "学习偏好",
  "经历",
  "知识",
  "能力练习",
  "实践反馈",
] as const;
export type MemoryDraft = { kind: (typeof memoryKinds)[number]; text: string };
export function validMemory(value: unknown): value is MemoryDraft {
  const m = value as MemoryDraft;
  return (
    !!m &&
    memoryKinds.includes(m.kind) &&
    typeof m.text === "string" &&
    !!m.text.trim() &&
    m.text.length <= 580
  );
}

const lenses = [
  /支付|付费|买单|变现|商业|盈利|利润|成本|定价|收入|溢价|收费|订阅|市场|交付|价值|需求|稀缺/,
  /因果|证据|反例|相关性|对照|样本|验证|归因|统计|增量/,
  /二阶|反馈循环|连锁|抵消|系统思维|博弈|竞争|激励|约束/,
  /行为|动机|心理|用户体验|习惯|留存|转化/,
  /判断力|成长|能力|视角|短板|盲区|分析问题|思维|迁移/,
];
export function rankedMemories(query: string, notes: Note[], exclude?: string) {
  return rankBySkill(
    query,
    notes.filter(
      (n) => !n.public && n.source === memorySource && n.id !== exclude,
    ),
  );
}

function rankBySkill(query: string, notes: Note[]) {
  const words = terms(query);
  const active = lenses.filter((l) => l.test(query));
  return notes

    .map((note) => {
      const text = [note.body, note.outcome, note.takeaway]
        .join(" ")
        .slice(0, 2000);
      const matches = [...terms(text)].filter((w) => words.has(w)).length;
      const shared = active.filter((l) => l.test(text)).length;
      return { note, score: shared * 4 + (matches >= 2 ? matches : 0) };
    })
    .sort((a, b) => b.score - a.score || b.note.time - a.note.time);
}

// Keep intentions separate from independent attempts. Recompute on read so
// removing a note also removes it from future comparisons.
export function skillEvidence(query: string, notes: Note[]) {
  const related = rankBySkill(
    query,
    notes.filter(
      (n) => !n.public && !n.study && !n.checkOn && n.source !== memorySource,
    ),
  ).filter((r) => r.score);
  const selected = rankedMemories(query, notes)
    .filter((r) => r.score)
    .slice(0, 2)
    .map((r) => r.note);
  for (const practice of [true, false]) {
    const examples = related.filter(
      ({ note: n }) =>
        Boolean(
          n.kind === "复盘" ||
          n.outcome ||
          n.takeaway ||
          n.source.startsWith("判断纠正"),
        ) === practice,
    );
    selected.push(...examples.slice(0, 2).map((r) => r.note));
  }
  return selected.sort((a, b) => a.time - b.time);
}
