import { ArrowRight, ChevronRight, Sprout, PenLine } from "lucide-react";
import type { Growth } from "../../use-growth";
import { GrowthGoal } from "../../growth-goal";
import type { Book } from "./use-book";
import { articles, courses, type Article } from "../../../lib/content";
import css from "../mobile.module.css";
import ui from "./daily-action.module.css";

export function TodayLink({ growth, go }: { growth: Growth; go: () => void }) {
  const entry = growth.view?.today;
  if (!growth.view?.enabled || !entry) return null;
  return (
    <button className={ui.today} onClick={go}>
      <Sprout size={19} />
      <span>
        <small>今日行动</small>
        <b>{entry.action}</b>
      </span>
      <ChevronRight size={16} />
    </button>
  );
}

export function DailyAction({
  growth,
  book,
  record,
  archive,
  open,
}: {
  growth: Growth;
  book: Book;
  open: (item: Article) => void;
  record: (kind: string, source: string, id: string, question: string) => void;
  archive: () => void;
}) {
  const entry = growth.view?.today;
  const replies = entry
    ? book.state.notes.filter((n) => n.followUpId === entry.id)
    : [];
  const study = entry?.study;
  const [course, lesson] = study?.id.slice(7).split("-").map(Number) || [];
  const article =
    study?.kind === "短读"
      ? articles[Number(study.id.slice(8))]
      : study?.kind === "藏书"
        ? book.state.library?.find((a) => a.id === study.id.slice(5))
        : undefined;
  return (
    <section className={ui.action}>
      <div className={css.split}>
        <b>
          <Sprout size={17} />
          今日行动
        </b>
        <a className={css.link} href="/#model">
          管理目标
        </a>
      </div>
      <GrowthGoal goal={growth.view?.goal} />
      {entry && (
        <>
          <h2>{entry.action}</h2>
          <div className={ui.check}>
            <b>如何验证</b>
            {entry.verify}
          </div>
          <div className={ui.insight}>
            <b>
              知行的判断 ·{" "}
              {entry.applied ? "已参考你的" + entry.applied : "待验证"}
            </b>
            <p>{entry.understanding}</p>
            {entry.previous && entry.previous !== entry.understanding && (
              <p className={ui.past}>上次的判断 · {entry.previous}</p>
            )}
            <p>{entry.reason}</p>
            <details>
              <summary>查看 {entry.evidence.length} 条依据</summary>
              {entry.evidence.map((source) => (
                <div key={source.id} className={ui.source}>
                  <b>
                    {source.kind} · {source.title}
                  </b>
                  <p>{source.excerpt}</p>
                </div>
              ))}
            </details>
          </div>
          {replies.slice(0, 2).map((n) => (
            <p key={n.id} className={ui.reply}>
              {n.kind === "复盘" ? "我的复盘" : "我的纠正"} · {n.body}
            </p>
          ))}
          <div className={ui.buttons}>
            <button
              className={css.primary}
              onClick={() =>
                record(
                  "复盘",
                  "每日行动 · " + entry.day,
                  entry.id,
                  entry.action + " " + entry.verify,
                )
              }
            >
              <PenLine size={16} />
              {replies.some((n) => n.kind === "复盘") ? "补充结果" : "写下结果"}
            </button>
            <button
              className={css.link}
              onClick={() =>
                record(
                  "随想",
                  "判断纠正 · " + entry.day,
                  entry.id,
                  entry.understanding,
                )
              }
            >
              纠正判断
            </button>
          </div>
          {study && (
            <details className={ui.study}>
              <summary>延伸研习 · {study.title}</summary>
              <p>{study.why}</p>
              {article && (
                <button
                  className={css.link}
                  onClick={() => open({ img: 3, ...article })}
                >
                  打开原文 <ArrowRight size={15} />
                </button>
              )}
              {study.kind === "练习" && (
                <p>{courses[course]?.[2 + 2 * lesson]}</p>
              )}
            </details>
          )}
        </>
      )}
      {growth.view?.status === "scheduled" && (
        <p>今天的行动将在北京时间早上 7 点生成。</p>
      )}
      {growth.pending && (
        <p role="status">
          {entry ? "正在结合反馈更新判断…" : "正在整理今日行动…"}
        </p>
      )}
      {growth.view?.status === "tomorrow" && (
        <small>已收到反馈，明早将一起回顾。</small>
      )}
      {growth.view?.error && (
        <p role="alert">
          {growth.view.error}
          <a className={css.link} href="/#model">
            检查设置
          </a>
        </p>
      )}
      <button className={css.link} onClick={archive}>
        查看其他思考 <ArrowRight size={15} />
      </button>
    </section>
  );
}
