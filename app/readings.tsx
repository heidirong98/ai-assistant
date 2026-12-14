"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { articles } from "../lib/content";
import { dailyPlan } from "../lib/daily";
import { beijingDay } from "../lib/reflections.mjs";
import {
  catalog,
  companion,
  type Feed,
  type Reading,
} from "../lib/reading-catalog";
import { pickReadings, type Picked } from "../lib/reading-picks";
import type { State } from "../lib/state";
import type { Session } from "./use-tutor";
import { privateFetch } from "./session";
import css from "./readings.module.css";

const empty: Feed = { items: [], seen: [], sources: [] };
export function useReadings(
  s: State,
  clock: Date | null,
  ready: boolean,
  session?: Session,
  guestPace?: number | null,
  size = 3,
) {
  const day = clock ? beijingDay(clock) : "";
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{
    feed: Feed;
    key: string;
    error: boolean;
  }>();
  const [held, hold] = useState<Picked[]>();
  const [skipped, skip] = useState<string[]>([]);
  const key = day + "-" + attempt;
  const feed = ready && result ? result.feed : empty;
  const loading = ready && result?.key !== key;
  const plan = ready && !session?.detached ? session?.plan : undefined;
  // A new question can guide the shelf even before a model is connected.
  // Never treat a quiz answer, follow-up draft or self-explanation as a topic.
  const draft =
    ready && (!session?.turn || session.detached)
      ? session?.text.trim()
      : undefined;
  const [topic, changeTopic] = useState<string>();
  useEffect(() => {
    if (!draft) {
      changeTopic(undefined);
      return;
    }
    const timer = setTimeout(() => changeTopic(draft), 350);
    return () => clearTimeout(timer);
  }, [draft]);
  const prompt = session?.detached ? undefined : session?.turn?.question;
  const question =
    ready && !plan && !session?.paused ? (draft ? topic : prompt) : undefined;
  const pace = guestPace ?? (clock ? dailyPlan(s, clock).pace : 1);
  const latest = s.notes[0]?.id;
  useEffect(() => {
    skip([]);
    hold(undefined);
  }, [day, ready, pace, plan, question, latest]);
  useEffect(() => {
    if (!ready || !day) {
      setResult(undefined);
      return;
    }
    const controller = new AbortController();
    privateFetch("/api/readings" + (attempt ? "?retry=1" : ""), {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data: Feed = await r.json();
        if (!controller.signal.aborted)
          setResult({ key, feed: data, error: false });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setResult((old) => ({ key, feed: old?.feed ?? empty, error: true }));
      });
    return () => controller.abort();
  }, [key, ready, day, attempt]);
  const all: Reading[] = useMemo(
    () => (ready ? catalog(s, feed.items) : articles),
    [ready, s, feed.items],
  );
  const ranked = useMemo(
    () =>
      pickReadings(
        all,
        s,
        day,
        { plan, question },
        feed.seen,
        skipped,
        pace,
        size,
      ),
    [all, s, day, plan, question, feed.seen, skipped, pace, size],
  );
  // Keep keyboard focus and the return location when opening or bookmarking.
  const picks =
    ready && held?.every((p) => all.some((a) => a.title === p.article.title))
      ? held
      : ranked;
  function preserve(title: string) {
    if (picks.some((p) => p.article.title === title)) hold(picks);
  }
  function next() {
    hold(undefined);
    const titles = picks.map((p) => p.article.title);
    skip((prev) => [...prev.filter((t) => !titles.includes(t)), ...titles]);
  }
  return {
    all,
    picks,
    next,
    preserve,
    day,
    ready,
    loading,
    feed,
    noMatch:
      !loading && !skipped.length && !held && picks.every((p) => p.unrelated),
    error: result?.error,
    retry: () => retry((x) => x + 1),
  };
}
type Shelf = ReturnType<typeof useReadings>;

export function FeedStatus({ shelf }: { shelf: Shelf }) {
  const { day, feed, loading, ready, error, retry } = shelf;
  if (!ready) return null;
  const updated = feed.sources.filter(
    (source) => source.updated === day,
  ).length;
  const failed = error || updated < feed.sources.length;
  return (
    <div className={css.status}>
      <details>
        <summary>
          {loading
            ? "正在筛选专栏文章…"
            : error
              ? "更新失败，保留现有选读"
              : !feed.sources.length
                ? "本地选读"
                : !updated
                  ? "订阅暂不可用，保留现有选读"
                  : failed
                    ? `已检查 ${updated} / ${feed.sources.length} 个专栏`
                    : `怎么选的 · 已检查 ${updated} 个专栏`}
        </summary>
        <div className={css.explain}>
          导读选自原论文、作者随笔和经典原文。
          {!!feed.sources.length &&
            "订阅文章按正文中的对照、数据来源和实验结果等线索自动筛选，每组最多一篇。检查过的专栏可能没有合适的新文章。"}
          按学习进度、提问、笔记和收藏在本机匹配，优先选未读和近 7
          天没推荐过的文章。选读不会把这些记录发给订阅网站或模型。
          {feed.sources.map((source) => (
            <div key={source.site}>
              {source.site} · {source.updated || "尚未取得内容"}
            </div>
          ))}
        </div>
      </details>
      {failed && !loading && <button onClick={retry}>重试更新</button>}
      {shelf.noMatch && (
        <span className={css.unrelated}>
          暂时没有匹配当前问题的新文章，这组供你拓展阅读。
        </span>
      )}
    </div>
  );
}

export function Reason({ pick, shelf }: { pick: Picked; shelf: Shelf }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { title } = pick.article;
  const { day, ready, loading } = shelf;
  useEffect(() => {
    const node = ref.current;
    if (!ready || loading || !node) return;
    // Hidden tabs and rows below the fold do not count as recommendations.
    let visible = false;
    function record() {
      if (!visible || document.hidden) return;
      observer.disconnect();
      document.removeEventListener("visibilitychange", record);
      void privateFetch("/api/readings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify([title]),
        keepalive: true,
      }).catch(() => {});
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      record();
    });
    document.addEventListener("visibilitychange", record);
    observer.observe(node);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", record);
    };
  }, [title, day, ready, loading]);
  return (
    <span ref={ref} className={css.reason}>
      {pick.reason}
    </span>
  );
}

export function Credit({ article }: { article: Reading }) {
  const o = article.origin;
  return (
    <span className={css.credit}>
      {o ? (
        <>
          {o.site} · <span>{o.date}</span>
        </>
      ) : article.customId ? (
        <>
          私人藏书
          {!!article.added && (
            <>
              {" "}
              · <span>{beijingDay(new Date(article.added))} 收入</span>
            </>
          )}
        </>
      ) : (
        "知行短读"
      )}
    </span>
  );
}

export function ReadingAngle({ article }: { article: Reading }) {
  const angle =
    article.angle || (article.customId ? article.desc : article.ask);
  return angle ? <span className={css.angle}>{angle}</span> : null;
}

export function CompareReading({ article }: { article: Reading }) {
  const other = companion(article);
  if (!other?.origin) return null;
  return (
    <a
      className={css.compare}
      target="_blank"
      rel="noopener noreferrer"
      href={other.origin.url}
    >
      <span>对照读</span>
      <span>
        {other.title}
        <ArrowUpRight size={15} />
      </span>
    </a>
  );
}

export function Original({
  article,
  onOpen,
}: {
  article: Reading;
  onOpen?: () => void;
}) {
  const o = article.origin;
  if (!o) return null;
  return (
    <a
      className={css.original}
      href={o.url}
      onClick={onOpen}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={"打开原文《" + article.title + "》（新标签页）"}
    >
      原文 <ArrowUpRight size={15} />
    </a>
  );
}

export function ReaderSource({ article }: { article: Reading }) {
  const o = article.origin;
  return (
    <div className={css.source}>
      <Credit article={article} />
      {o && (
        <>
          <span>
            {o.kind === "导读"
              ? "知行导读"
              : article.body.length
                ? o.selection
                  ? "专栏自动筛选 · 原站摘要"
                  : "原站摘要"
                : "原站标题"}
          </span>
          <Original article={article} />
        </>
      )}
    </div>
  );
}
