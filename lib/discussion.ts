import type { Note } from "./state";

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
