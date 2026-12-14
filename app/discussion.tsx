import { RunDetails, Steps } from "./assistant-history";
import type { GrowthView } from "../lib/growth";
import { Fragment, useRef, useState } from "react";
import { RichAnswer } from "./rich-answer";
import type { Article } from "../lib/content";
import type { Note, Message } from "../lib/state";
import type { ModelInfo } from "../lib/model";
import {
  discussionInput,
  discussionTurn,
  memorySource,
  rankedMemories,
  threadContext,
  relatedThought,
  thoughtText,
} from "../lib/discussion";
import { useAssistant } from "./use-assistant";
import ui from "./assistant.module.css";

export function Recall({
  text,
  notes,
  open,
}: {
  text: string;
  notes: Note[];
  open: (n: Note) => void;
}) {
  const hit = relatedThought(text, notes);
  if (!hit) return null;
  return (
    <div className={ui.recall}>
      <small>你也写过 · {hit.matches.slice(0, 3).join("、")}</small>
      <p>
        {hit.note.body.slice(0, 110)}
        {hit.note.body.length > 110 ? "…" : ""}
      </p>
      <button className="link" onClick={() => open(hit.note)}>
        和这条思考一起聊 →
      </button>
    </div>
  );
}

export function Discussion({
  note,
  growth,
  notes,
  messages,
  model,
  article,
  loading,
  draft,
  edit,
  refresh,
  save,
}: {
  note: Note;
  growth?: GrowthView;
  notes: Note[];
  messages: Message[];
  model: ModelInfo;
  article?: Article;
  loading?: boolean;
  draft: string;
  edit: (v: string) => void;
  refresh: () => Promise<void>;
  save: (n: Note) => Promise<boolean | "queued">;
}) {
  const { steps, run, working, stop, notice, unsynced } = useAssistant(refresh);
  const history = messages.filter((m) => m.agent?.thoughtId === note.id);
  if (unsynced && !history.some((m) => m.agent?.id === unsynced.agent?.id))
    history.unshift(unsynced);
  const [fresh, restart] = useState(false);
  const last = fresh ? undefined : discussionTurn(note, history);
  const preceding = last?.agent?.parent
    ? history.find(
        (m) =>
          m.agent?.id === last.agent?.parent &&
          m.agent?.thoughtTime === note.time,
      )
    : undefined;
  const reply = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const lastPrefix = useRef("");
  const [showHistory, setShowHistory] = useState(false);
  const [include, setInclude] = useState(true);
  const [tools, setTools] = useState(true);
  const [book, allow] = useState(false);
  const [chosen, choose] = useState("");
  const thread = threadContext(last, history);
  const memories = rankedMemories(
    thoughtText(note) + " " + draft,
    notes,
    note.id,
  );
  const memory = memories.find((r) => r.note.id === chosen)?.note;
  const goal = book && growth?.enabled ? growth : undefined;
  const input = discussionInput(
    article && !include ? { ...note, source: "" } : note,
    draft,
    include ? article : undefined,
    memory,
  );
  const hasSource =
    !!note.source &&
    !["随身快记", "书桌快记", memorySource].includes(note.source);
  const waitingForSource = loading && !article && hasSource;
  const canSend = !waitingForSource && (!last || !!draft.trim());
  function followPoint(title: string) {
    const topic = title.replace(/[。？！?!：:]$/, "");
    const prefix = "关于「" + topic + "」，";
    const question = draft.startsWith(lastPrefix.current)
      ? draft.slice(lastPrefix.current.length)
      : draft;
    const example = "能举个具体例子吗？";
    const text = question.trim() ? question : example;
    if ((prefix + text).length <= 2000) {
      edit(prefix + text);
      lastPrefix.current = prefix;
    }
    const input = field.current;
    input?.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      if (!input) return;
      const start = text === example ? prefix.length : input.value.length;
      input.setSelectionRange(start, input.value.length);
      input.scrollIntoView({ block: "center" });
    });
  }
  async function send() {
    if (working || !model.enabled || !canSend) return;
    if (
      await run("ask", {
        ...input,
        discussionTools: tools,
        book,
        growthRev: goal?.rev,
        threadIds: thread.map((t) => t.id),
        thoughtId: note.id,
        thoughtTime: note.time,
        parent: last?.agent?.id,
        modelVersion: model.version,
      })
    ) {
      edit("");
      lastPrefix.current = "";
      restart(false);
      allow(false);
      choose("");
      requestAnimationFrame(() => {
        const answer = reply.current;
        if (!answer) return;
        const bounds = answer.getBoundingClientRect();
        if (bounds.top < 70 || bounds.bottom > innerHeight - 90)
          answer.scrollIntoView({ block: "start" });
      });
    }
  }
  return (
    <section className={ui.stack} aria-label="思考讨论">
      <div className={ui.card}>
        <h2 className={ui.heading}>
          {article ? "和小橘讨论这篇文章" : "和小橘讨论这条思考"}
        </h2>
        {article ? (
          <label className={ui.attachment}>
            <input
              type="checkbox"
              checked={include}
              disabled={!!working}
              onChange={(e) => setInclude(e.target.checked)}
            />
            <span>
              带上{article.zh ? "中文摘译和" : ""}
              {article.origin?.kind === "摘要"
                ? "摘要"
                : article.origin?.kind === "导读"
                  ? "导读"
                  : "文章节选"}{" "}
              · {article.zh?.title ?? article.title}
            </span>
          </label>
        ) : (
          note.source && (
            <small>
              出处 · {note.source}
              {waitingForSource
                ? " · 正在查找原文…"
                : hasSource
                  ? " · 未附文章"
                  : ""}
            </small>
          )
        )}
        <div className={ui.question}>
          <small>我的思考</small>
          {note.body.length > 280 ? (
            <details>
              <summary>{note.body.slice(0, 120)}… 展开原文</summary>
              <p className={ui.thought}>{note.body}</p>
            </details>
          ) : (
            <p className={ui.thought}>{note.body}</p>
          )}
        </div>
        {[preceding, last].map(
          (turn) =>
            turn && (
              <Fragment key={turn.agent!.id}>
                {turn.question !== note.body.trim() && (
                  <div className={ui.question}>
                    <small>我</small>
                    <p className={ui.thought}>{turn.question}</p>
                  </div>
                )}
                <div
                  className={ui.response}
                  ref={turn === last ? reply : undefined}
                  aria-live={turn === last ? "polite" : undefined}
                >
                  <RichAnswer
                    discussion
                    text={turn.answer}
                    follow={
                      turn === last && model.enabled && !working
                        ? followPoint
                        : undefined
                    }
                  />
                </div>
              </Fragment>
            ),
        )}
        {last?.agent && (
          <>
            {last.sources?.map((item) => (
              <small key={item.ref}>
                [{item.ref}] {item.kind} · {item.title}
              </small>
            ))}
            <RunDetails
              key={last.agent.id}
              agent={last.agent}
              notes={notes}
              busy={!!working}
              save={save}
              manual
              fallback={last.answer
                .match(/建议记住[：:]([^\n]+)/)?.[1]
                ?.trim()
                .slice(0, 580)}
              adopt={(id) => void run("adopt", { id, confirm: true })}
            />
          </>
        )}
        {last && (
          <button
            className={ui.link}
            disabled={!!working}
            onClick={() => {
              restart(true);
              allow(false);
              choose("");
            }}
          >
            从原问题重新聊
          </button>
        )}
        {!last && !!history.length && (
          <p className={ui.hint}>
            这次从原问题开始。之前的回复保留在下方记录中，不会随问题发送。
          </p>
        )}
        {model.enabled ? (
          <>
            <textarea
              ref={field}
              className={ui.reply}
              aria-label={last ? "继续讨论" : "补充问题"}
              rows={2}
              maxLength={2000}
              value={draft}
              disabled={!!working}
              placeholder={
                last
                  ? "接着问，或说说你的看法…"
                  : "可补充一句，留空就直接发送上面的思考"
              }
              onChange={(e) => edit(e.target.value)}
            />
            {!!memories.length && (
              <details className={ui.preview}>
                <summary>
                  {memory
                    ? "带上记忆 · " + memory.body.slice(0, 36)
                    : memories[0].score
                      ? "有相关记忆 · 选择带上"
                      : "选择一条记忆"}
                </summary>
                {memories.map(({ note: n }) => (
                  <label key={n.id} className={ui.attachment}>
                    <input
                      type="checkbox"
                      checked={chosen === n.id}
                      disabled={!!working}
                      onChange={(e) => choose(e.target.checked ? n.id : "")}
                    />
                    <span>{n.body.slice(0, 600)}</span>
                  </label>
                ))}
              </details>
            )}
            <label className={ui.attachment}>
              <input
                type="checkbox"
                checked={book}
                disabled={!!working}
                onChange={(e) => {
                  allow(e.target.checked);
                  if (e.target.checked) setTools(true);
                }}
              />
              <span>本次查我的书房{growth?.enabled ? "和成长目标" : ""}</span>
            </label>
            {book && (
              <small>
                可按需发送私密笔记、记忆、藏书、阅读、推演和复盘
                {goal ? "，含目标、行动与回顾" : ""}。发送后自动关闭。
              </small>
            )}
            <details className={ui.preview}>
              <summary>
                核对发给 {new URL(model.baseUrl).host} 的内容 ·{" "}
                {thread.length ? "前文 " + thread.length + " 轮 · " : ""}
                {tools ? "可用工具" : "仅对话"}
              </summary>
              <label className={ui.attachment}>
                <input
                  type="checkbox"
                  checked={tools}
                  disabled={!!working}
                  onChange={(e) => {
                    setTools(e.target.checked);
                    if (!e.target.checked) allow(false);
                  }}
                />
                <span>
                  允许查内置资料、核算、拟记忆和跟进（最多 5
                  次模型请求，不联网搜索）。模型不支持工具时可关闭。
                </span>
              </label>
              <p>
                {[
                  goal && "成长目标：" + goal.goal,
                  goal?.today && "今日行动：" + goal.today.action,
                  "本次提问：" + input.q,
                  "主题：" + input.topic,
                  input.material,
                  ...thread.map(
                    (t) =>
                      "前文提问：" +
                      t.question +
                      (t.answer ? "\n回复：" + t.answer : ""),
                  ),
                ]
                  .filter(Boolean)
                  .join("\n\n")}
              </p>
            </details>
            <div className={ui.row + " " + ui.discussActions}>
              {working ? (
                <button className={ui.secondary} onClick={stop}>
                  正在讨论 · 停止
                </button>
              ) : (
                <button
                  className={ui.primary}
                  disabled={!canSend}
                  onClick={send}
                >
                  {last
                    ? "发送追问"
                    : draft.trim()
                      ? "发送讨论"
                      : "发送我的问题"}
                </button>
              )}
            </div>
          </>
        ) : (
          <p>
            思考已保存。<a href="/#model">接入模型</a>{" "}
            后可从「我的思考」回来讨论。
          </p>
        )}
        {working && !!steps.length && <Steps items={steps} />}
        <p role="status">{notice}</p>
        <small>
          讨论仅自己可见。材料最多 8000 字，另附同一对话最近 6 轮问答和更早 10
          次提问的摘录。
        </small>
      </div>
      {history.length > 0 && (
        <details
          className={ui.card}
          onToggle={(e) => setShowHistory(e.currentTarget.open)}
        >
          <summary>讨论记录 · {history.length} 轮</summary>
          {showHistory &&
            history.map((m) => (
              <div key={m.agent!.id} className={ui.exchange}>
                <div className={ui.question}>
                  <b>{m.question}</b>
                </div>
                <RichAnswer text={m.answer} />
              </div>
            ))}
        </details>
      )}
    </section>
  );
}
