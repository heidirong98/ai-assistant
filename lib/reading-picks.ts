import { memorySource } from "./discussion";
import { checkpoints, recommend, type Plan } from "./learning";
import type { Reading } from "./reading-catalog";
import { validDay } from "./reflections.mjs";
import { studyQuestion } from "./study";
import type { State } from "./state";

export type Picked = { article: Reading; reason: string; unrelated: boolean };
export type ReadingRange = 7 | 30 | "library";

// Always recheck the original date, including cached, previously seen and
// bookmarked articles. A subscription check never resets publication age.
export function publishedWithin(a: Reading, day: string, range: ReadingRange) {
  const o = a.origin;
  if (range === "library") return !o || (o.kind === "导读" && !!a.angle);
  if (
    !a.angle ||
    o?.kind !== "摘要" ||
    o.selection !== "专栏筛选" ||
    !validDay(day) ||
    !validDay(o.date)
  )
    return false;
  const age = Date.parse(day) - Date.parse(o.date);
  return age >= 0 && age < range * 86400000;
}

export type StudyFocus = { plan?: Plan; question?: string };

const segmenter = new Intl.Segmenter("zh", { granularity: "word" });
const filler = new Set(
  "什么 这个 这些 自己 只有 一个 怎么 怎样 可以 如何 那些 为什么 了解 理解 问题 我想 想要 一下 今天 哪些 为什么 通过 学习 原理 底层 关系 时候 解释 需要 影响 变化 看到 还有 如果 哪个 个人 提升 可以 实现 知道 数据 结构 能够 意思 提高 方式 方法 需要 事情 问题 改变 重要 不同 为何 认为 结果 影响 以及 那么 时间 场景 也会 还会 可能 这样 那样 下降 上升 增加 减少 变得 降低 增长 最近 是否 这种 一种 一些 以及 它们 我们 他人 自己 因为 目前 现在 那个 还是 为了 就是 其中 进行 需要 部分 相关 问题 来说 方面 看到 能否 这个 使用 好像 到底 只是 应该 哪种 大家 下来 这些 一样 能不能 the for and how you with that this from when are why what their more they can have which".split(
    " ",
  ),
);
function words(text: string) {
  const normalized = text
    .toLowerCase()
    .replace(
      /(?:数据结构|商业模式|机器学习|深度学习|经济学|宋词|唐诗|神经网络|注意力机制|贝叶斯|时间管理|因果推断|双重差分)/g,
      (term) => " " + term + " ",
    )
    .replace(/人工智能/g, " ai ")
    .replace(/大语言模型|大模型/g, " llm ")
    .replace(/transformers/g, "transformer")
    .replace(/智能体/g, " agent ");
  const tokens = new Set<string>();
  if (/梯度\s*下降/.test(normalized)) tokens.add("梯度下降");
  // Some ICU versions split proper names into individual characters.
  let single = "";
  function flush() {
    if (single.length >= 2 && !filler.has(single)) tokens.add(single);
    single = "";
  }
  for (const { segment, isWordLike } of segmenter.segment(normalized)) {
    if (isWordLike && /^\p{Script=Han}$/u.test(segment)) {
      single += segment;
      continue;
    }
    flush();
    if (
      isWordLike &&
      segment.length >= 2 &&
      !filler.has(segment) &&
      !/^\d+$/.test(segment)
    )
      tokens.add(segment);
  }
  flush();
  return tokens;
}

function interests(s: State, day: string, active: StudyFocus) {
  const signals: {
    terms: Set<string>;
    label: string;
    weight: number;
    primary: boolean;
  }[] = [];
  function add(text: string, label: string, weight: number, primary = false) {
    if (text)
      signals.push({
        terms: words(text.slice(0, 320)),
        label,
        weight,
        primary,
      });
  }
  const notes = s.notes.slice(0, 16);
  const latest = checkpoints(s.notes, day)[0];
  const question = notes.find((n) => studyQuestion(n));
  const changed = question && (!latest || question.time > latest.time);
  const plan = active.plan ?? (!active.question && latest?.study);
  let preferred: "图解" | "论文" | undefined;
  if (plan) {
    const { index, mode } = recommend(plan, day);
    const step = plan.steps[index];
    const label =
      mode === "review"
        ? "到期复习"
        : step.grade === "retry"
          ? "补基础"
          : step.grade === "partial"
            ? "再练一次"
            : mode === "rest"
              ? "延伸阅读"
              : index !== plan.current
                ? "接着学"
                : "正在学";
    const weight = !active.plan && changed ? 65 : 145;
    const current = !!active.plan || !changed;
    if (current) {
      if (step.grade === "retry" || plan.profile.level === "刚接触")
        preferred = "图解";
      else if (plan.profile.level === "已在使用") preferred = "论文";
    }
    add(step.title, label, weight + 18, current);
    add(step.aim, label, weight, current);
    add(plan.topic, "学习主题", weight - 33, current);
    add(plan.profile.goal, "学习目标", weight - 45, current);
  }
  if (active.question && !active.plan)
    add(active.question, "当前提问", 145, true);
  for (const [i, n] of notes.entries()) {
    if (n.study) continue;
    const q = studyQuestion(n);
    if (q) {
      const current =
        n === question && !!changed && !active.plan && !active.question;
      add(q, "最近提问", (current ? 108 : 66) - i, current);
    } else add([n.title, n.body].join(" "), "最近笔记", 48 - i);
  }
  for (const n of s.notes
    .filter(
      (n) =>
        n.source === memorySource &&
        !n.public &&
        n.body.startsWith("【能力练习】"),
    )
    .slice(0, 3))
    add(n.body.slice("【能力练习】".length), "能力练习", 60);
  if (s.focus) add(s.focus, "学习方向", 45);
  for (const t of s.themes ?? []) add(t, "探索主题", 30);
  for (const t of s.stars.slice(-15)) add(t, "和收藏相关", 40);
  for (const t of s.read.slice(-15)) add(t, "接着读", 20);
  return { signals, preferred };
}

function dailyOrder(day: string, title: string) {
  let h = 2166136261;
  for (const c of day + title) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}

export function pickReadings(
  all: Reading[],
  s: State,
  day: string,
  active: StudyFocus,
  seen: string[],
  skipped: string[],
  pace: number,
  count: number,
  range: ReadingRange,
): Picked[] {
  const { signals, preferred } = interests(s, day, active);
  const read = new Set(s.read);
  const recent = new Map(seen.map((t, i) => [t, i]));
  const passed = new Map(skipped.map((t, i) => [t, i]));
  const focused = signals.some((signal) => signal.primary);
  const unique = new Map<string, Reading>();
  for (const a of all)
    if (publishedWithin(a, day, range) && !unique.has(a.title))
      unique.set(a.title, a);
  const ranked = [...unique.values()].map((article) => {
    const { title, tag, desc, origin } = article;
    const headline = words(
      [title, article.zh?.title, article.keywords].join(" "),
    );
    const text = words(
      [
        tag,
        desc,
        article.zh?.summary,
        !origin ? article.body[0].slice(0, 160) : "",
      ].join(" "),
    );
    let match = 0,
      reason = "";
    let related = false;
    for (const { terms, weight, label, primary } of signals) {
      const hits = [...terms].filter((t) => headline.has(t) || text.has(t));
      if (!hits.length) continue;
      if (primary) related = true;
      const term = hits.sort(
        (a, b) =>
          Number(headline.has(b)) - Number(headline.has(a)) ||
          b.length - a.length,
      )[0];
      const score =
        weight + Math.min(hits.length, 4) * 13 + (headline.has(term) ? 20 : 0);
      if (score > match) {
        match = score;
        const literal = (title + " " + desc)
          .match(/[a-zA-Z0-9]+/g)
          ?.find((w) => w.toLowerCase() === term);
        reason = label + " · " + (literal || term);
      }
    }
    const age =
      origin?.kind === "摘要"
        ? (Date.parse(day) - Date.parse(origin.date)) / 86400000
        : Infinity;
    const fresh = range === "library" ? 0 : Math.max(0, 30 - age) * 3;
    const fit =
      pace === 0 ? article.img >= 2 : pace === 2 ? article.img <= 1 : false;
    const format =
      preferred && related && preferred === origin?.format ? 20 : 0;
    const score =
      match +
      format +
      fresh +
      (range === "library"
        ? (fit ? 4 : 0) + dailyOrder(day, title) * 9
        : dailyOrder(day, title));
    const tier = passed.has(title)
      ? 3
      : read.has(title)
        ? 2
        : recent.has(title)
          ? 1
          : 0;
    return { article, score, reason, tier, unrelated: focused && !related };
  });
  const picks: Picked[] = [];
  const hasSources = all.some((a) => !!a.origin);
  const pool = ranked.filter(
    (r) => r.article.origin || !hasSources || r.reason,
  );
  const bestTier = pool.reduce((best, r) => Math.min(best, r.tier), Infinity);
  const used = new Set<string>();
  while (picks.length < count && pool.length) {
    const explore = range === "library" && picks.length === 2;
    const first = picks[0]?.article;
    // Prefer a fresh perspective in the last slot. Never reach back into
    // the previous batch while there are enough alternatives.
    function priority(r: (typeof ranked)[number]) {
      const { title, tag } = r.article;
      if (r.tier === 3) return -passed.get(title)!;
      const score =
        explore && first
          ? r.reason
            ? 0
            : dailyOrder(day + first.title, title) * 10
          : r.score;
      const editorial =
        !picks.length && r.article.origin?.kind === "导读" && !r.reason
          ? 10
          : 0;
      const sameSite =
        r.article.origin &&
        picks.some((p) => p.article.origin?.site === r.article.origin?.site);
      return (
        score +
        editorial -
        (used.has(tag) ? (explore ? 300 : 18) : 0) -
        (sameSite ? 12 : 0) +
        (recent.get(title) ?? 0) * 0.05
      );
    }
    pool.sort((a, b) => a.tier - b.tier || priority(b) - priority(a));
    // Do not pad a fresh set with old stories or repeat the same argument.
    const next = pool.find(
      (r) =>
        !picks.some(
          (p) => p.article.angle && p.article.angle === r.article.angle,
        ),
    );
    if (!next || next.tier !== bestTier) break;
    pool.splice(pool.indexOf(next), 1);
    const { article, reason, tier, unrelated } = next;
    const label =
      reason ||
      (article.customId
        ? "从私人藏书里读"
        : explore
          ? "换个视角"
          : article.origin?.kind === "摘要"
            ? "专栏选读"
            : "值得细读") +
        " · " +
        (article.origin?.format ?? article.tag);
    picks.push({
      article,
      unrelated,
      reason: (tier === 2 ? "重读 · " : tier > 0 ? "再看看 · " : "") + label,
    });
    used.add(article.tag);
  }
  return picks;
}
