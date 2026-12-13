import { useRef, useState } from "react";
import { Check, PenLine, Undo2 } from "lucide-react";
import type { Note } from "../lib/state";
import type { useJots } from "./jot";
import type { Mailbox } from "./use-mailbox";
import { LetterEditor, PreviousDraft, ShortText } from "./letter";
import ui from "./letter.module.css";

export type Journal = {
  jot: ReturnType<typeof useJots>;
  submit: (note: Note) => Promise<boolean | "queued">;
  offline?: boolean;
  pending?: Pick<Note, "followUpId">[];
  box: Mailbox;
};

type Props = {
  journal: Journal;
  id: string;
  question: string;
  label: string;
  source: string;
  className: string;
  disabled?: boolean;
  correction?: { source: string; prompt: string };
};

// Follow-ups, earlier actions and the coach can all be answered in place.
// Today's thread borrows the very same editor that is open on the home screen.
export function Review({
  journal,
  id,
  question,
  label,
  source,
  className,
  disabled,
  correction,
}: Props) {
  const { box, jot, pending, submit, offline } = journal;
  const { draft, set } = jot("review:" + id);
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  const lock = useRef(false);
  const current = box.letter?.id === id;
  const linked = current && !draft.kind;
  const correcting = draft.kind === "随想" && correction;
  async function save() {
    if (!draft.body.trim() || !draft.kind || lock.current || disabled) return;
    lock.current = true;
    wait(true);
    const time = Date.now();
    try {
      const ok = await submit({
        id: crypto.randomUUID(),
        time,
        createdAt: time,
        kind: draft.kind,
        source: correcting ? correcting.source : source,
        body: draft.body.trim(),
        followUpId: id,
        public: false,
      });
      if (ok) set({ body: "" });
      else report("还没保存，文字已保留。");
    } catch {
      report("连接中断，文字已保留。");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  if (pending?.some((n) => n.followUpId === id))
    return (
      <span className={ui.meta} role="status">
        已暂存，联网后同步
      </span>
    );
  if (linked && box.orphan) return <PreviousDraft box={box} />;
  if (linked && box.draft) return <LetterEditor box={box} offline={offline} />;
  if (!draft.kind)
    return (
      <>
        <button
          className={className}
          disabled={disabled || busy}
          onClick={() => {
            report("");
            if (linked) box.write({ body: "", question, source });
            else set({ body: "", kind: "复盘" });
          }}
        >
          <PenLine size={16} />
          {label}
        </button>
        {correction && (
          <button
            className="plain"
            disabled={disabled || busy}
            onClick={() => {
              report("");
              set({ body: "", kind: "随想" });
            }}
          >
            纠正判断
          </button>
        )}
      </>
    );
  return (
    <form
      className={ui.editor}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className={ui.prompt}>
        <b>{correcting ? "纠正知行的判断" : "实践结果"}</b>
        <p>
          <ShortText value={correcting ? correcting.prompt : question} />
        </p>
      </div>
      <textarea
        aria-label={correcting ? "纠正知行的判断" : "实践结果"}
        rows={3}
        autoFocus
        maxLength={4000}
        disabled={busy || disabled}
        value={draft.body}
        onChange={(e) => {
          set({ ...draft, body: e.target.value });
          report("");
        }}
        onKeyDown={(e) => {
          if (
            !e.nativeEvent.isComposing &&
            (e.metaKey || e.ctrlKey) &&
            e.key === "Enter"
          ) {
            e.preventDefault();
            void save();
          }
        }}
      />
      <div className={ui.meta}>
        {offline ? "暂存在本机，联网后同步" : "私密保存到「思考」"}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className={ui.buttons}>
        <button
          disabled={busy}
          type="button"
          onClick={() => {
            if (!draft.body.trim() || confirm("放弃未保存的文字？"))
              set({ body: "" });
          }}
        >
          <Undo2 size={15} />
          取消
        </button>
        <button
          type="submit"
          disabled={busy || disabled || !draft.body.trim()}
          className={ui.primary}
        >
          <Check size={16} />
          {busy
            ? "保存中…"
            : offline
              ? "暂存到本机"
              : correcting
                ? "保存纠正"
                : "保存复盘"}
        </button>
      </div>
    </form>
  );
}
