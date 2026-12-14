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
