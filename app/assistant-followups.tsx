import { ArrowRight, CalendarCheck, CornerDownRight } from "lucide-react";
import { Review, type Journal } from "./review";
import type { Note } from "../lib/state";
import { followups } from "../lib/followups";
import { beijingDay } from "../lib/reflections.mjs";
import ui from "./assistant.module.css";

export function DueFollowups({
  notes,
  now,
  open,
}: {
  notes: Note[];
  now: Date;
  open: () => void;
}) {
  const due = followups(notes).filter(
    (item) => !item.done && item.day <= beijingDay(now),
  );
  if (!due.length) return null;
  return (
    <button className={ui.due} onClick={open}>
      <CalendarCheck size={19} />
      <span>
        <b>有 {due.length} 项跟进到了回看日</b>
        {due[0].note.body}
      </span>
      <ArrowRight size={16} />
    </button>
  );
}

export function FollowupList({
  notes,
  journal,
  resume,
  busy,
}: {
  notes: Note[];
  journal: Journal;
  resume: (note: Note) => void;
  busy: boolean;
}) {
  const items = followups(notes);
  if (!items.length) return null;
  function item({ note, review: result, day, done }: (typeof items)[number]) {
    return (
      <article key={note.id} className={ui.task}>
        <span className={ui.date}>
          {done
            ? "已记录结果"
            : day <= beijingDay()
              ? "待回看 · " + day
              : day + " 回看"}
        </span>
        <p>{note.body}</p>
        <div className={ui.muted}>验证标准 · {note.hypothesis}</div>
        {done && (
          <p className={ui.observation}>
            我的结果 · {result?.body || note.outcome}
          </p>
        )}
        <div className={ui.actions}>
          <Review
            id={note.id}
            journal={journal}
            source="助手跟进"
            className={ui.link}
            label={done ? "补充结果" : "记录结果"}
            question={note.hypothesis || "实测结果支持原来的判断吗？"}
            disabled={busy}
          />
          <button
            disabled={busy}
            className={ui.link}
            onClick={() => resume(note)}
          >
            <CornerDownRight size={15} />
            {done ? "带结果继续" : "继续讨论"}
          </button>
        </div>
      </article>
    );
  }
  return (
    <section className={ui.card}>
      <h2 className={ui.heading}>我的跟进</h2>
      {item(items[0])}
      {items.length > 1 && (
        <details>
          <summary>还有 {items.length - 1} 项跟进</summary>
          {items.slice(1).map(item)}
        </details>
      )}
    </section>
  );
}
