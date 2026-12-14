import { useEffect, useRef, useState } from "react";
import { BookmarkCheck, ChevronDown, Feather, LockKeyhole } from "lucide-react";
import { useDraftWarning } from "./use-draft-warning";
import { guessKind } from "../lib/letter";
import { kinds } from "../lib/pocket";
import { practiceFor } from "../lib/coach";
import type { Note } from "../lib/state";
import ui from "./jot.module.css";

type Draft = {
  body: string;
  kind?: string;
  initial?: string;
  detached?: boolean;
};
export function useJots(ready: boolean) {
  const [drafts, update] = useState<Record<string, Draft>>({});
  useEffect(() => {
    if (!ready) update({});
  }, [ready]);
  const dirty =
    ready &&
    Object.values(drafts).some(
      (item) => item.body.trim() && item.initial !== item.body,
    );
  useDraftWarning(dirty);
  return (source: string) => ({
    draft: drafts[source] ?? { body: "" },
    set: (value: Draft) =>
      update((previous) => ({ ...previous, [source]: value })),
  });
}

export function Classify({
  body,
  kind,
  select,
  disabled,
  notes,
}: {
  body: string;
  kind?: string;
  select: (kind?: string) => void;
  disabled: boolean;
  notes: Note[];
}) {
  const current = kind || guessKind(body);
  const related =
    body.trim().length >= 4 ? practiceFor({ kind: current, body }) : undefined;
  const match =
    related &&
    related.label !== "独立判断" &&
    notes.find(
      (n) => !n.public && n.body !== body && practiceFor(n) === related,
    );
  return (
    <div className={ui.labels}>
      <label>
        分类
        <select
          aria-label="快记分类"
          disabled={disabled}
          value={kind || ""}
          onChange={(e) => select(e.target.value || undefined)}
        >
          <option value="">自动 · {guessKind(body)}</option>
          {kinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      {match && (
        <details className={ui.related}>
          <summary>
            想起一条「{related.label}」<ChevronDown size={14} />
          </summary>
          <p>{match.body}</p>
          <small>仅在此处对照，不会附加到新记录。</small>
        </details>
      )}
    </div>
  );
}

export function Jot({
  draft,
  set,
  source,
  notes,
  submit,
  offline,
  reading = false,
  lesson = false,
  initialKind,
  discuss,
  learn,
}: ReturnType<ReturnType<typeof useJots>> & {
  source: string;
  notes: Note[];
  submit: (n: Note) => Promise<boolean | "queued">;
  offline?: boolean;
  reading?: boolean;
  lesson?: boolean;
  initialKind?: string;
  discuss?: (n: Note) => void;
  learn?: (n: Note) => void;
}) {
  const title = reading ? "随文思考" : lesson ? "研习笔记" : "随手记";
  const kind = draft.kind ?? initialKind ?? (lesson ? "复盘" : undefined);
  const lock = useRef(false);
  const retry = useRef<Note | null>(null);
  const [busy, wait] = useState(false);
  const [saved, receipt] = useState<Note>();
  const [status, report] = useState("");
  const [open, expand] = useState(!!draft.body);
  async function store(chat = false) {
    if (!draft.body.trim() || lock.current) return;
    lock.current = true;
    wait(true);
    const time = Date.now();
    try {
      const newNote: Note = {
        id: crypto.randomUUID(),
        kind: kind || guessKind(draft.body),
        body: draft.body.trim(),
        source,
        time,
        createdAt: time,
        public: false,
      };
      const prior = retry.current;
      if (
        prior &&
        prior.body === newNote.body &&
        prior.source === source &&
        prior.kind === newNote.kind
      )
        Object.assign(newNote, prior);
      retry.current = newNote;
      const ok = await submit(newNote);
      if (ok) {
        retry.current = null;
        receipt(ok === true ? newNote : undefined);
        set({ body: "" });
        report(
          ok === "queued"
            ? "已暂存到本机，联网后同步。"
            : lesson
              ? "已私密保存，记在这节练习下。"
              : reading
                ? "已私密保存，带上了这篇的出处。"
                : "已存入私密思考。",
        );
        expand(false);
        if (chat && ok === true) discuss?.(newNote);
      } else report("还没保存，文字已保留。");
    } catch {
      report("还没保存，文字已保留。");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <section className={ui.jot} aria-label={title}>
      <div className={ui.heading}>
        <h2>
          <Feather size={18} />
          {title}
        </h2>
        <span>
          <LockKeyhole size={13} />
          仅自己可见
        </span>
      </div>
      <textarea
        value={draft.body}
        aria-label={reading || lesson ? title + "内容" : "快记内容"}
        maxLength={12000}
        disabled={busy}
        rows={open ? 4 : 2}
        placeholder={
          lesson
            ? "写下试过的结果，或留几句习作…"
            : reading
              ? "写下被触动的那一点，保留这篇出处…"
              : "记一句就好，分类交给知行…"
        }
        onFocus={(event) => {
          expand(true);
          const input = event.currentTarget;
          requestAnimationFrame(() => {
            const section = input.closest("section");
            if (!section || document.activeElement !== input) return;
            const bottom = Math.min(
              innerHeight,
              section.closest("dialog")?.getBoundingClientRect().bottom ??
                innerHeight,
            );
            const gap = parseFloat(
              getComputedStyle(section).scrollMarginBottom,
            );
            const rect = section.getBoundingClientRect();
            if (rect.bottom + gap > bottom && rect.height + gap < bottom)
              section.scrollIntoView({ block: "end" });
          });
        }}
        onChange={(e) => {
          report("");
          receipt(undefined);
          set({ ...draft, body: e.target.value });
        }}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            (e.metaKey || e.ctrlKey) &&
            !e.nativeEvent.isComposing
          ) {
            e.preventDefault();
            void store();
          }
        }}
      />
      {(open || draft.body) && (
        <>
          <Classify
            {...draft}
            kind={kind || undefined}
            notes={notes}
            select={(kind) => set({ ...draft, kind: kind ?? "" })}
            disabled={busy}
          />
          <div className={ui.actions}>
            <button
              disabled={busy || !draft.body.trim()}
              onClick={() => store()}
            >
              <BookmarkCheck size={16} />
              {busy
                ? "保存中…"
                : offline
                  ? "暂存到本机"
                  : lesson
                    ? "保存笔记"
                    : reading
                      ? "保存思考"
                      : "保存快记"}
            </button>
            {discuss && !offline && (
              <button
                disabled={busy || !draft.body.trim()}
                onClick={() => store(true)}
              >
                保存并讨论
              </button>
            )}
          </div>
        </>
      )}
      {status && <p role="status">{status}</p>}
      {saved && discuss && (
        <button className="link" onClick={() => discuss(saved)}>
          讨论这条思考
        </button>
      )}
      {saved && learn && (
        <button className="link" onClick={() => learn(saved)}>
          按主题学习
        </button>
      )}
    </section>
  );
}
