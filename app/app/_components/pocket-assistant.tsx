import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, ChevronRight, Sparkles } from "lucide-react";
import type { Journal } from "../../review";
import type { Book } from "./use-book";
import type { Note, Message } from "../../../lib/state";
import { Discussion } from "../../discussion";
import { articles, courses, type Article } from "../../../lib/content";
import { followups } from "../../../lib/followups";
import type { Growth } from "../../use-growth";
import type { ModelInfo } from "../../../lib/model";
import type { Source } from "../../assistant-history";
import { Assistant } from "../../assistant";
import { privateFetch } from "../../session";
import css from "../mobile.module.css";
import ui from "./pocket-assistant.module.css";

export function AssistantLink({
  notes,
  open,
}: {
  notes: Note[];
  open: () => void;
}) {
  const tasks = followups(notes);
  const pending = tasks.filter((task) => !task.done);
  return (
    <button className={ui.entry} onClick={open}>
      <Sparkles size={18} />
      <span>知行助手</span>
      <small>
        {pending.length
          ? pending.length + " 项待回看"
          : tasks.length
            ? "带结果继续"
            : "查资料、核算、跟进"}
      </small>
      <ChevronRight size={16} />
    </button>
  );
}

function Citation({
  book,
  item,
  label,
}: {
  book: Book;
  item: Source;
  label: string;
}) {
  const { id } = item;
  const note = id.startsWith("note:")
    ? book.state.notes.find((n) => n.id === id.slice(5))
    : undefined;
  const article = id.startsWith("book:")
    ? book.state.library?.find((a) => a.id === id.slice(5))
    : id.startsWith("article:")
      ? articles[Number(id.slice(8))]
      : undefined;
  const [i, j] = id.slice(7).split("-").map(Number);
  const text = note
    ? [note.body, note.hypothesis, note.outcome, note.takeaway]
        .filter(Boolean)
        .join("\n")
    : article
      ? article.body.join("\n")
      : id.startsWith("lesson:")
        ? courses[i]?.[2 + j * 2]
        : null;
  if (!text)
    return (
      <a className={css.link} href="/#assistant">
        {label}
        <ArrowUpRight size={14} />
      </a>
    );
  return (
    <details className={ui.citation}>
      <summary>{label}</summary>
      <p>{text}</p>
    </details>
  );
}

type Inbox = { modelConfig: ModelInfo; recent: Message[] };
export function PocketAssistant({
  book,
  daily,
  back,
  journal,
  backLabel = "返回成长",
  reading,
  questionDraft,
  thoughtId,
  sourceArticle,
  loading,
}: {
  book: Book;
  daily: Growth;
  back: () => void;
  journal: Journal;
  thoughtId?: string;
  sourceArticle?: Article;
  loading?: boolean;
  backLabel?: string;
  reading?: { title: string; body: string[]; remove: (sent?: boolean) => void };
  questionDraft?: { value: string; edit: (value: string) => void };
}) {
  const thought = book.state.notes.find((n) => n.id === thoughtId);
  const [data, show] = useState<Inbox>();
  const [error, fail] = useState(false);
  async function load(signal?: AbortSignal) {
    const res = await privateFetch(
      "/api/assistant" +
        (thoughtId ? "?thoughtId=" + encodeURIComponent(thoughtId) : ""),
      {
        cache: "no-store",
        signal,
      },
    );
    if (!res.ok) throw Error();
    const fresh = await res.json();
    if (!signal?.aborted) {
      show(fresh);
      fail(false);
    }
  }
  useEffect(() => {
    if (book.offline) return;
    const controller = new AbortController();
    void load(controller.signal).catch(() => {
      if (!controller.signal.aborted) fail(true);
    });
    return () => controller.abort();
  }, [book.offline, thoughtId]);
  return (
    <div className={css.stack}>
      <div className={css.split}>
        <button className={css.link} onClick={back}>
          <ArrowLeft size={16} />
          {backLabel}
        </button>
        <b>知行助手</b>
      </div>
      {thoughtId && !thought ? (
        <p role="status">这条思考已变更，请返回查看。</p>
      ) : data && thought && questionDraft ? (
        <Discussion
          growth={daily.view}
          key={thought.id + ":" + thought.time}
          note={thought}
          notes={book.state.notes}
          messages={data.recent}
          model={data.modelConfig}
          article={sourceArticle}
          loading={loading}
          draft={questionDraft.value}
          edit={questionDraft.edit}
          refresh={async () => {
            await Promise.all([load(), book.refresh()]);
          }}
          save={book.capture}
        />
      ) : data ? (
        <Assistant
          model={data.modelConfig}
          reading={reading}
          questionDraft={questionDraft}
          growth={daily.view}
          notes={book.state.notes}
          messages={data.recent}
          journal={journal}
          refresh={async () => {
            await Promise.all([load(), book.refresh()]);
          }}
          source={(item, label) => (
            <Citation item={item} label={label} book={book} />
          )}
        />
      ) : book.offline ? (
        <p role="status">联网后会重新读取助手和跟进记录。</p>
      ) : error ? (
        <button
          className={css.warning}
          onClick={() => void load().catch(() => fail(true))}
        >
          无法读取助手，点此重试
        </button>
      ) : (
        <p role="status">正在打开助手…</p>
      )}
    </div>
  );
}
