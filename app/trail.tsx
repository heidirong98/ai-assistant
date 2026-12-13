import { useMemo, useState } from "react";
import { ArrowRight, BookOpen, ChevronDown, Footprints } from "lucide-react";
import { trail } from "../lib/letter";
import type { Note } from "../lib/state";
import type { GrowthView } from "../lib/growth";
import ui from "./trail.module.css";

export function Trail({
  notes,
  clock,
  growth,
  returnToLetter,
}: {
  notes: Note[];
  clock: Date;
  growth?: GrowthView;
  returnToLetter: () => void;
}) {
  const [days, setDays] = useState(30);
  const [count, show] = useState(4);
  const items = useMemo(() => {
    const actions = growth?.enabled
      ? [...(growth.today ? [growth.today] : []), ...growth.history]
      : [];
    return trail(notes, clock, days, actions);
  }, [notes, clock, days, growth]);
  return (
    <section className={ui.trail} aria-label="判断足迹">
      <div className={ui.top}>
        <h2>
          <Footprints size={18} />
          判断足迹
        </h2>
        <div role="group" aria-label="足迹时间范围" className={ui.period}>
          {[7, 30, 90].map((n) => (
            <button
              key={n}
              onClick={() => {
                setDays(n);
                show(4);
              }}
              aria-pressed={days === n}
            >
              {n} 天
            </button>
          ))}
        </div>
      </div>
      <div aria-live="polite">
        {items.length === 0 ? (
          <div className={ui.empty}>
            <p>
              这段时间还没有可对照的记录。回一封信，过些日子再读读当时的想法。
            </p>
            <button className={ui.older} onClick={returnToLetter}>
              去看今日来信
              <ArrowRight size={16} />
            </button>
          </div>
        ) : (
          <>
            <p className={ui.summary}>
              近 {days} 天，留下了 {items.length} 次对照
            </p>
            <div className={ui.path} key={days}>
              {items.slice(0, count).map((item, i) => (
                <details className={ui.item} key={item.id} open={i === 0}>
                  <summary>
                    <time dateTime={item.day}>
                      {item.day.slice(5).replace("-", " / ")}
                    </time>
                    <span>{item.label}</span>
                    <span className={ui.preview}>{item.after}</span>
                    <ChevronDown size={16} />
                  </summary>
                  <div className={ui.pair}>
                    <div>
                      <strong>
                        <BookOpen size={14} />
                        {item.sourceOnly ? "出处" : "当时"}
                      </strong>
                      <p>{item.before}</p>
                    </div>
                    <div>
                      <strong>后来</strong>
                      <p>{item.after}</p>
                    </div>
                  </div>
                </details>
              ))}
            </div>
            {items.length > count && (
              <button className={ui.older} onClick={() => show(count + 8)}>
                更早的足迹 <ChevronDown size={15} />
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
