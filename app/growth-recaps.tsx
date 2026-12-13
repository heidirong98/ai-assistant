import { useState } from "react";
import { CalendarDays, ChevronDown } from "lucide-react";
import type { GrowthView } from "../lib/growth";
import type { GrowthRecap } from "../lib/growth-recaps";
import styles from "./growth-recaps.module.css";

function Period({ item }: { item: GrowthRecap }) {
  const week = item.kind === "week";
  return (
    <article className={styles.report}>
      <div className={styles.range}>
        <span>
          <time>{item.from}</time> 至 <time>{item.to}</time>
        </span>
        <span>{item.count} 天记录</span>
      </div>
      <h3>{item.change}</h3>
      {item.count === 1 && <small>只有一天的记录，还不足以判断趋势。</small>}
      <dl>
        <dt>{week ? "反复出现的问题与盲点" : "目标是否仍然合适"}</dt>
        <dd>{item.concern}</dd>
        <dt>{week ? "本周关注" : "下一阶段的方向"}</dt>
        <dd>{item.direction}</dd>
      </dl>
      <details className={styles.evidence}>
        <summary>
          核对 {item.evidence.length} 天的依据 <ChevronDown size={15} />
        </summary>
        <div className={styles.points}>
          {item.evidence.map((point) => (
            <div key={point.day}>
              <time>{point.day}</time>
              <p>当时的判断 · {point.understanding}</p>
              <p>行动 · {point.action}</p>
              <p>验证标准 · {point.verify}</p>
              {point.feedback && (
                <p className={styles.feedback}>{point.feedback}</p>
              )}
            </div>
          ))}
        </div>
      </details>
    </article>
  );
}

export function GrowthRecaps({ view }: { view: GrowthView }) {
  const [selected, select] = useState<GrowthRecap["kind"]>();
  const kind = selected ?? view.recaps[0]?.kind ?? "week";
  const [current, ...older] = view.recaps.filter((item) => item.kind === kind);
  return (
    <section className={styles.panel} aria-label="周月回顾">
      <div className={styles.header}>
        <h2>
          <CalendarDays size={19} />
          周月回顾
        </h2>
        <div role="group" aria-label="回顾周期" className={styles.choices}>
          <button
            type="button"
            aria-pressed={kind === "week"}
            onClick={() => select("week")}
          >
            每周反思
          </button>
          <button
            type="button"
            aria-pressed={kind === "month"}
            onClick={() => select("month")}
          >
            每月回顾
          </button>
        </div>
      </div>
      {view.today?.incompleteRecap && (
        <p role="status" className={styles.hint}>
          部分回顾缺少可核对的依据，已保留今日行动。下次生成时会再检查。
        </p>
      )}
      <div aria-live="polite" key={kind}>
        {current ? (
          <Period key={current.from} item={current} />
        ) : (
          <p className={styles.hint}>
            {kind === "week"
              ? "每周一结合上周的行动和反馈，回看判断变化与反复出现的问题。"
              : "每月 1 日结合上月的行动和反馈，评估目标是否仍然合适。"}
            {view.today?.incompleteRecap ? "" : "有对应记录后会在这里显示。"}
          </p>
        )}
      </div>
      {older.map((item) => (
        <details key={item.from} className={styles.older}>
          <summary>
            {item.from} 至 {item.to}
            <ChevronDown size={15} />
          </summary>
          <Period item={item} />
        </details>
      ))}
    </section>
  );
}
