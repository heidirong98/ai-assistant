import { createHash } from "node:crypto";
import { articles, courses } from "./content";
import { beijingDay } from "./reflections.mjs";
import { exchangeText, type Message, type State } from "./state";

export function chatId(m: Message) {
  return "chat:" + createHash("sha256").update(exchangeText(m)).digest("hex");
}

export type Evidence = {
  id: string;
  kind: "思考" | "复盘" | "藏书" | "短读" | "练习" | "推演" | "跟进";
  title: string;
  excerpt: string;
};

type Document = Omit<Evidence, "excerpt"> & {
  fields: string[];
  time?: number;
  touched?: boolean;
  links?: string[];
};
function documents(s: State) {
  const docs: Document[] = [];
  const byTitle = new Map<string, string>();
  for (const [index, a] of [...articles, ...(s.library ?? [])].entries()) {
    const book = "id" in a;
    const id = book ? "book:" + a.id : "article:" + index;
    const read = s.read.includes(a.title);
    const star = s.stars.includes(a.title);
    byTitle.set(a.title, id);
    docs.push({
      id,
      kind: book ? "藏书" : "短读",
      title: a.title,
      time: book ? a.time : undefined,
      touched: read || star,
      fields: [
        [a.tag, read && "已读", star && "收藏", a.desc]
          .filter(Boolean)
          .join(" · "),
        a.body.join("\n"),
        a.ask,
      ],
    });
  }
  courses.forEach((c, i) => {
    for (let j = 0; j < 3; j++) {
      const key = i + "-" + j,
        id = "lesson:" + key;
      const title = c[0] + " · " + c[1 + 2 * j];
      byTitle.set(title, id);
      const done = s.done.includes(key);
      const selected = s.plan?.course === i && s.plan.lesson === j;
      docs.push({
        id,
        kind: "练习",
        title,
        touched: done || selected,
        fields: [done ? "已完成" : selected ? "已选" : "未完成", c[2 + 2 * j]],
      });
    }
  });
  for (const n of s.notes) {
    const day = new Date(n.time);
    docs.push({
      id: "note:" + n.id,
      kind:
        n.kind === "复盘"
          ? "复盘"
          : n.checkOn && !n.outcome?.trim()
            ? "跟进"
            : "思考",
      title: n.title || n.body.slice(0, 42),
      time: n.time,
      fields: [
        [
          Number.isFinite(day.getTime()) && beijingDay(day),
          n.signal || n.kind,
          n.domain,
          n.source,
        ]
          .filter(Boolean)
          .join(" · "),
        n.body,
        n.hypothesis && (n.checkOn ? "验证标准：" : "原假设：") + n.hypothesis,
        n.outcome && "实际结果：" + n.outcome,
        n.takeaway && "定见：" + n.takeaway,
      ].filter((x): x is string => !!x),
      links: [
        n.followUpId && "note:" + n.followUpId,
        byTitle.get(n.source),
      ].filter((x): x is string => !!x),
    });
  }
  for (const m of s.chat) {
    // Local searches merely quote existing material. Re-indexing those
    // excerpts as separate evidence would amplify an old search on every run.
    if (m.agent?.calls === 0) continue;
    docs.push({
      id: chatId(m),
      kind: "推演",
      title: m.question.slice(0, 64),
      fields: [m.question, "助手回答（未验证）：" + m.answer],
    });
  }
  return docs;
}

// Match adjacent characters in unsegmented Chinese as well as whole Latin terms.
function terms(text: string) {
  const words = new Set<string>();
  for (const word of text
    .toLowerCase()
    .match(/[\p{Script=Han}]+|[a-z0-9]+/gu) || []) {
    if (/^[a-z0-9]/.test(word) || word.length === 1) words.add(word);
    else
      for (let i = 1; i < word.length; i++) words.add(word.slice(i - 1, i + 1));
  }
  return words;
}

export function searchEvidence(
  state: State,
  query: string,
  pinned: string[] = [],
  kind?: string,
) {
  return retrieve(state, query, pinned, "", { kind });
}

export function retrieve(
  s: State,
  query: string,
  pinned: string[] = [],
  related = "",
  strict?: { kind?: string },
): Evidence[] {
  const words = terms(query);
  const hints = terms(related);
  function score(text: string) {
    if (!words.size && !hints.size) return 0;
    let matches = 0,
      secondary = 0;
    for (const word of terms(text)) {
      if (words.has(word)) matches++;
      else if (hints.has(word)) secondary++;
    }
    // A long recent note should not outrank the goal just by matching itself.
    return matches * 4 + Math.min(3, secondary);
  }
  function snippet(text: string, limit: number) {
    if (text.length <= limit) return text;
    let best = 0,
      high = 0;
    const step = Math.floor(limit * 0.8);
    for (let start = 0; start < text.length; start += step) {
      const value = score(text.slice(start, start + limit));
      if (value > high) {
        best = start;
        high = value;
      }
    }
    const prefix = best
      ? text.match(/^(原假设|实际结果|定见|助手回答（未验证）)：/)?.[0] || ""
      : "";
    return (
      prefix +
      (best ? "…" : "") +
      text.slice(best, best + limit) +
      (best + limit < text.length ? "…" : "")
    );
  }
  const docs = documents(s);
  const index = new Map(docs.map((d) => [d.id, d]));
  const recent = related
    ? docs
        .filter((d) => d.id.startsWith("note:"))
        .sort((a, b) => b.time! - a.time!)
        .slice(0, 2)
    : [];
  const ranked = docs
    .filter((doc) => !strict?.kind || doc.kind === strict.kind)
    .map((doc) => ({
      doc,
      rank:
        score(doc.title) * 2 +
        score(doc.fields.join(" ")) +
        (doc.touched && !strict ? 2 : 0),
    }))
    .sort(
      (a, b) =>
        (strict
          ? Number(a.doc.kind === "推演") - Number(b.doc.kind === "推演")
          : 0) ||
        b.rank - a.rank ||
        (b.doc.time ?? 0) - (a.doc.time ?? 0),
    );
  const hits = new Map<string, Evidence>();
  function add(doc?: Document) {
    if (!doc || hits.has(doc.id) || hits.size >= 16) return;
    const { id, kind, title, fields } = doc;
    const each = Math.floor(580 / fields.length);
    const excerpt = fields
      .map((field, i) => snippet(field, i === 1 ? Math.max(200, each) : each))
      .join("\n");
    hits.set(id, { id, kind, title, excerpt });
  }
  for (const id of pinned.slice(0, 4)) add(index.get(id));
  if (strict) {
    for (const { doc, rank } of ranked) if (rank > 0) add(doc);
    return [...hits.values()];
  }
  // Diversify matching evidence. Only built-in material can serve as a
  // fallback for an empty workspace.
  for (const kind of ["思考", "复盘", "藏书", "短读", "练习", "推演", "跟进"])
    add(
      ranked.find(
        ({ doc, rank }) =>
          doc.kind === kind &&
          (rank > 0 ||
            recent.includes(doc) ||
            kind === "短读" ||
            kind === "练习"),
      )?.doc,
    );
  for (const doc of recent) add(doc);
  for (const id of hits.keys()) {
    for (const link of index.get(id)?.links || []) add(index.get(link));
  }
  for (const { doc } of ranked)
    if (doc.links?.some((id) => hits.has(id))) add(doc);
  for (const { doc, rank } of ranked) if (rank > 0) add(doc);
  return [...hits.values()];
}

// Only resolve a source already returned by this request's numbered registry.
export function readEvidence(state: State, source: Evidence, offset: number) {
  const docs = documents(state);
  const found = docs.find((d) => d.id === source.id);
  if (!found) return;
  const text = found.fields.join("\n");
  const linked = docs
    .filter((d) => found.links?.includes(d.id) || d.links?.includes(found.id))
    .slice(0, 3);
  const end = offset + 1800;
  return {
    section: text.slice(offset, end),
    next: end < text.length ? end : undefined,
    linked: linked.map(({ id, title, kind, fields }) => ({
      id,
      title,
      kind,
      excerpt: fields.join("\n").slice(0, 480),
    })),
  };
}

export function promptSources(sources: Evidence[]) {
  return sources.map(({ kind, title, excerpt }, i) => ({
    ref: i + 1,
    kind,
    title,
    excerpt,
  }));
}
