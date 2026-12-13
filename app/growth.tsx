import {
  ArrowUpRight,
  BookOpen,
  Check,
  Compass,
  History,
  PenLine,
  Sprout,
} from "lucide-react";
import type { GrowthDay } from "../lib/growth-prompt";
import type { Evidence } from "../lib/knowledge";
import type { Note } from "../lib/state";
import { LetterEditor, PreviousDraft } from "./letter";
import { Review, type Journal } from "./review";
import type { Growth } from "./use-growth";
import { GrowthRecaps } from "./growth-recaps";
import { GrowthGoal } from "./growth-goal";
import styles from "./growth.module.css";

type Props = {
  growth: Growth;
  notes: Note[];
  modelVersion: string;
  online: boolean;
  journal: Journal;
  setup: () => void;
  open: (source: Pick<Evidence, "id" | "title">) => void;
};
function Basis({ entry, open }: { entry: GrowthDay; open: Props["open"] }) {
  return (
    <details className={styles.basis}>
      <summary>查看 {entry.evidence.length} 条依据</summary>
      {entry.evidence.map((source) => (
        <div key={source.id} className={styles.source}>
          <button onClick={() => open(source)}>
            <span>{source.kind}</span>
            {source.title}
            <ArrowUpRight size={14} />
          </button>
          <p>{source.excerpt}</p>
        </div>
      ))}
    </details>
  );
}
function RelatedStudy({
  entry,
  open,
}: {
  entry: GrowthDay;
  open: Props["open"];
}) {
  const study = entry.study;
  if (!study) return null;
  return (
    <button className={styles.study} onClick={() => open(study)}>
      <BookOpen size={17} />
      <span>
        <b>延伸研习 · {study.title}</b>
        <small>{study.why}</small>
      </span>
      <ArrowUpRight size={15} />
    </button>
  );
}
function PastFeedback({
  entry,
  journal,
  notes,
}: Pick<Props, "journal" | "notes"> & { entry: GrowthDay }) {
  return (
    <>
      {notes
        .filter((n) => n.followUpId === entry.id)
        .map((n) => (
          <div key={n.id} className={styles.reply}>
            <Check size={15} />
            <span>
              {n.kind === "复盘" ? "我的复盘" : "我的纠正"} · {n.body}
            </span>
          </div>
        ))}
      <div className={styles.actions}>
        <Review
          journal={journal}
          id={entry.id}
          className="primary"
          label="补写结果"
          source={"每日行动 · " + entry.day}
          question={entry.verify}
          correction={{
            prompt: entry.understanding,
            source: "判断纠正 · " + entry.day,
          }}
        />
      </div>
    </>
  );
}
export function GrowthPanel({
  growth,
  notes,
  modelVersion,
  online,
  journal,
  setup,
  open,
}: Props) {
  const { box } = journal;
  const { view, pending } = growth;
  const entry = view?.today;
  const active = !!view?.enabled && online;
  if (!view && !growth.error) return null;
  return (
    <>
      <section className={"box " + styles.panel} aria-label="今日行动">
        <div className={styles.top}>
          <h2>
            <Sprout />
            今日行动
          </h2>
          <button className="link" onClick={setup}>
            {active ? "管理目标" : online ? "设置目标" : "接入模型"}
            <ArrowUpRight size={15} />
          </button>
        </div>
        {!active && (
          <div className={styles.intro}>
            {view?.status === "authorize"
              ? "模型已变更。重新授权后，知行才会继续整理你的书房。"
              : view?.goal
                ? online
                  ? "目标已保存。开启自动成长后，知行会围绕目标整理证据。"
                  : "目标已保存。接入模型并开启自动成长后，这里会显示今天的行动和依据。"
                : "写下一个长期目标，让知行把阅读、思考和复盘串起来，每天只挑一件值得验证的事。"}
          </div>
        )}
        {active && <GrowthGoal goal={view?.goal} />}
        {active && entry && (
          <>
            <h3 className={styles.action}>{entry.action}</h3>
            <div className={styles.check}>
              <strong>如何验证</strong>
              {entry.verify}
            </div>
            <div className={styles.judgment}>
              <b>
                <Compass size={16} />
                知行的判断{" "}
                <small>
                  {entry.applied ? "已参考你的" + entry.applied : "待验证"}
                </small>
              </b>
              <p>{entry.understanding}</p>
              {entry.previous && entry.previous !== entry.understanding && (
                <div className={styles.previous}>
                  上次的判断 · {entry.previous}
                </div>
              )}
              <p className={styles.reason}>{entry.reason}</p>
              <Basis entry={entry} open={open} />
            </div>
            {notes
              .filter((n) => n.followUpId === entry.id)
              .slice(0, 2)
              .map((n) => (
                <div key={n.id} className={styles.reply}>
                  <Check size={15} />
                  <span>
                    {n.kind === "复盘" ? "我的复盘" : "我的纠正"} · {n.body}
                  </span>
                </div>
              ))}
            {box.orphan ? (
              <PreviousDraft box={box} />
            ) : box.draft && box.letter?.id === entry.id ? (
              <LetterEditor box={box} />
            ) : (
              <div className={styles.actions}>
                <button
                  className="primary"
                  disabled={box.busy || box.letter?.id !== entry.id}
                  onClick={() => box.write()}
                >
                  <PenLine size={15} />
                  {box.answer ? "补充结果" : "写下结果"}
                </button>
                <button
                  className="plain"
                  disabled={box.busy || box.letter?.id !== entry.id}
                  onClick={() => box.write({ body: "", correct: true })}
                >
                  纠正判断
                </button>
              </div>
            )}
            <RelatedStudy entry={entry} open={open} />
          </>
        )}
        {view?.status === "scheduled" && (
          <div className={styles.notice}>
            今天的行动将在北京时间早上 7 点生成。
          </div>
        )}
        {pending && (
          <div className={styles.notice} role="status">
            {entry
              ? "正在结合反馈重新审视判断…"
              : "正在对照书房里的材料，整理今天的行动…"}
          </div>
        )}
        {view?.status === "tomorrow" && (
          <div className={styles.notice}>已收到反馈，明早将一起回顾。</div>
        )}
        {(view?.error || growth.error) && (
          <div className={styles.warning} role="alert">
            {growth.error || view?.error}
            <button
              className="link"
              disabled={growth.busy}
              onClick={() =>
                growth.error
                  ? growth.refresh()
                  : growth.change("retry", { modelVersion })
              }
            >
              重试
            </button>
          </div>
        )}
      </section>
      {active && view && <GrowthRecaps view={view} />}
      {view && (view.history.length > 0 || growth.before) && (
        <section className={"box " + styles.history}>
          <h2>
            <History />
            判断的变化
          </h2>
          {view.history.map((item) => (
            <details key={item.id}>
              <summary>
                <small>{item.day}</small> {item.understanding}
              </summary>
              <p>当时的目标 · {item.goal}</p>
              <p>{item.reason}</p>
              <p>当时的行动 · {item.action}</p>
              <p>验证标准 · {item.verify}</p>
              <Basis entry={item} open={open} />
              {active && view.goal === item.goal ? (
                <PastFeedback entry={item} {...{ notes, journal }} />
              ) : (
                notes
                  .filter((n) => n.followUpId === item.id)
                  .map((n) => <p key={n.id}>我的反馈 · {n.body}</p>)
              )}
            </details>
          ))}
          {(view.hasMore || growth.before) && (
            <div className={styles.actions}>
              {view.hasMore && (
                <button
                  className="plain"
                  onClick={() => growth.showBefore(view.history.at(-1)!.day)}
                >
                  查看更早的判断
                </button>
              )}
              {growth.before && (
                <button className="link" onClick={() => growth.showBefore("")}>
                  回到最近
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
}
