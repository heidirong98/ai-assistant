"use client";
import { useRef, useState, type ReactNode } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronRight,
  Globe,
  Library,
  MessagesSquare,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import type { Message, Note } from "../lib/state";
import type { Journal } from "./review";
import type { ModelInfo } from "../lib/model";
import type { GrowthView } from "../lib/growth";
import { supportsWeb } from "../lib/followups";
import { FollowupList } from "./assistant-followups";
import { threadContext } from "../lib/discussion";
import { History, Steps, type Source } from "./assistant-history";
import { useAssistant } from "./use-assistant";
import ui from "./assistant.module.css";

type Props = {
  model: ModelInfo;
  growth?: GrowthView;
  notes: Note[];
  messages: Message[];
  refresh: () => Promise<void>;
  journal: Journal;
  source: (item: Source, label: string) => ReactNode;
  reading?: { title: string; body: string[]; remove: (sent?: boolean) => void };
  recall?: ReactNode;
  questionDraft?: { value: string; edit: (value: string) => void };
  quick?: {
    active: boolean;
    draft: string;
    edit: (value: string) => void;
    toggle: (quick: boolean) => void;
    box: ReactNode;
    clear: () => void;
    waiting: boolean;
  };
};

export function Assistant({
  model,
  growth,
  notes,
  messages,
  refresh,
  source,
  reading,
  journal,
  recall,
  questionDraft,
  quick,
}: Props) {
  const { working, steps, run, stop, notice, unsynced } = useAssistant(refresh);
  const [local, edit] = useState("");
  const question = quick?.draft ?? questionDraft?.value ?? local;
  const ask = quick?.edit ?? questionDraft?.edit ?? edit;
  const [refer, allow] = useState<boolean>();
  const [web, enableWeb] = useState(false);
  const [query, search] = useState("");
  const [previous, continueFrom] = useState<Message>();
  const [task, select] = useState<Note>();
  const field = useRef<HTMLTextAreaElement>(null);
  const article = useRef<HTMLElement>(null);
  const connected = model.enabled;
  const canSearch = connected && supportsWeb(model.baseUrl);
  const book = refer ?? !!growth?.enabled;
  const busy = !!working || !!quick?.waiting;
  const webSearch = canSearch && web;
  const useGoal = connected && book && growth?.enabled;
  const destination = connected ? new URL(model.baseUrl).host : "本机";
  const turns =
    unsynced && !messages.some((m) => m.agent?.id === unsynced.agent?.id)
      ? [unsynced, ...messages]
      : messages;
  const thread = threadContext(previous, turns);
  function focus() {
    quick?.toggle(false);
    requestAnimationFrame(() => {
      field.current?.focus({ preventScroll: true });
      article.current?.scrollIntoView({ block: "start" });
    });
  }
  function resume(message?: Message, note?: Note) {
    continueFrom(message);
    select(note);
    if (note) {
      if (!question.trim())
        ask(
          "对照原来的验证标准和最新结果，哪个判断需要修正？下一步还要验证什么？",
        );
    }
    focus();
  }
  function suggest(text: string) {
    ask(text);
    focus();
  }
  async function submit() {
    if (busy || !question.trim() || (webSearch && !query.trim())) return;
    const ok = await run("ask", {
      q: question.trim(),
      book,
      modelVersion: model.version,
      growthRev: useGoal ? growth.rev : undefined,
      parent: previous?.agent?.id,
      threadIds: previous?.agent ? thread.map((t) => t.id) : undefined,
      followup: task?.id,
      attachFollowup: !!task,
      webQuery: webSearch ? query.trim() : undefined,
      webConsent: webSearch,
      topic: reading?.title,
      material: reading?.body.join("\n").slice(0, 8000),
    });
    if (ok) {
      ask("");
      search("");
      enableWeb(false);
      continueFrom(undefined);
      select(undefined);
      allow(undefined);
      reading?.remove(true);
      requestAnimationFrame(() => {
        const latest = document.getElementById("chat-0");
        if (
          latest &&
          latest.getBoundingClientRect().bottom > window.innerHeight - 85
        )
          latest.scrollIntoView({ block: "start" });
      });
    }
  }
  const prompts = connected
    ? [
        useGoal
          ? "回看我的长期目标和最近的复盘，有什么新证据会改变你的判断？"
          : book
            ? "查我最近的复盘，找出一个已经被实际结果推翻的假设。"
            : "查一查选读里关于因果判断的例子，说明怎样找反例。",
        "实验组从 100 单到 110 单，对照组从 100 单到 108 单。帮我核算增量，拟一个能验证的跟进。",
      ]
    : ["增量", "产品判断", "注意力"];
  return (
    <div className={ui.stack}>
      {quick && (
        <div className={ui.modes} role="group" aria-label="助手模式">
          <button
            aria-pressed={!quick.active}
            disabled={busy}
            onClick={() => quick.toggle(false)}
          >
            <Sparkles size={16} />
            多步助手
          </button>
          <button
            aria-pressed={quick.active}
            disabled={busy}
            onClick={() => quick.toggle(true)}
          >
            <MessagesSquare size={16} />
            快速问答
          </button>
        </div>
      )}
      {quick?.active ? (
        quick.box
      ) : (
        <section className={ui.card + " " + ui.compose} ref={article}>
          <div className={ui.row}>
            <h2 className={ui.heading}>
              {connected ? "想核实什么？" : "先查一查资料"}
            </h2>
            <a className={ui.model} href="/#model">
              {connected ? model.model : "接入模型"}
              <ArrowUpRight size={15} />
            </a>
          </div>
          {!busy && recall}
          {useGoal && <p className={ui.goal}>长期目标 · {growth.goal}</p>}
          {!connected && (
            <p className={ui.muted}>
              当前只做本机关键词检索。接入支持工具调用的模型后，可以查证、核算和跟进。
            </p>
          )}
          {(reading || previous || task) && (
            <div className={ui.context}>
              {reading && (
                <button disabled={busy} onClick={() => reading.remove()}>
                  附带《{reading.title}》
                  {reading.body.join("\n").length > 8000 ? "前 8000 字" : ""}
                  <X size={15} />
                </button>
              )}
              {(previous || task) && (
                <button
                  disabled={busy}
                  onClick={() => {
                    continueFrom(undefined);
                    select(undefined);
                  }}
                >
                  {task
                    ? "附带跟进和结果" +
                      (previous ? "及原问答" : "") +
                      " · " +
                      task.body
                    : "附带这次问答 · " + previous?.question}
                  <X size={15} />
                </button>
              )}
            </div>
          )}
          {!!thread.length && (
            <details className={ui.preview}>
              <summary>核对附带的前文 · {thread.length} 轮</summary>
              {thread.map((t) => (
                <p key={t.id}>
                  {t.question}
                  {t.answer && "\n" + t.answer}
                </p>
              ))}
            </details>
          )}
          {reading && (
            <details className={ui.preview}>
              <summary>
                {connected ? "核对本次附带的原文" : "查看选中的原文"}
              </summary>
              <p>{reading.body.join("\n").slice(0, 8000)}</p>
            </details>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div className={ui.well}>
              <textarea
                aria-label="向知行提问"
                ref={field}
                rows={3}
                maxLength={2000}
                value={question}
                onChange={(e) => ask(e.target.value)}
                disabled={busy}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    (e.metaKey || e.ctrlKey) &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    void submit();
                  }
                }}
                placeholder={
                  connected
                    ? "写下一个判断、一组数字，或上次尝试的结果…"
                    : "输入主题词，查找匹配的原文…"
                }
              />
              {webSearch && (
                <div className={ui.web}>
                  <input
                    aria-label="公开搜索词"
                    value={query}
                    disabled={busy}
                    maxLength={128}
                    placeholder="单独填写公开搜索词，不含私人信息"
                    onChange={(e) => search(e.target.value)}
                  />
                  <span>
                    只将这里的词交给 DeepSeek
                    搜索一次，可能另计费。助手可核对结果附带的网页正文。
                  </span>
                </div>
              )}
              <div className={ui.bar}>
                <div className={ui.options}>
                  <button
                    className={ui.option}
                    aria-pressed={book}
                    type="button"
                    disabled={busy}
                    onClick={() => allow(!book)}
                    aria-label="查我的书房"
                  >
                    <Library size={15} />
                    查我的书房{book && <Check size={14} />}
                  </button>
                  {canSearch && (
                    <button
                      type="button"
                      className={ui.option}
                      aria-pressed={web}
                      disabled={busy}
                      onClick={() => enableWeb(!web)}
                    >
                      <Globe size={15} />
                      搜网页{web && <Check size={14} />}
                    </button>
                  )}
                </div>
                {working === "ask" ? (
                  <button type="button" className={ui.stop} onClick={stop}>
                    <Square size={14} />
                    停止
                  </button>
                ) : (
                  <button
                    className={ui.primary}
                    type="submit"
                    disabled={
                      busy || !question.trim() || (webSearch && !query.trim())
                    }
                  >
                    {connected ? "开始查证" : "本机检索"}
                    <ArrowUp size={17} />
                  </button>
                )}
              </div>
            </div>
            <div className={ui.disclosure}>
              {connected ? (
                <>
                  {destination} 将收到问题、所附材料和工具结果。
                  {book
                    ? "可查阅匹配的私密摘录。"
                    : task || previous || reading
                      ? "仅附带所选内容，不检索其他私密记录。"
                      : webSearch
                        ? "可查内置资料和本次网页结果。"
                        : "只查内置选读和课程。"}
                  每次最多调用模型 5 次，按服务商计费。
                </>
              ) : (
                "只在知行服务端检索，不调用外部模型。"
              )}
              回答存入私密推演。{growth?.enabled && "自动成长会参考推演记录。"}
            </div>
          </form>
          {working === "ask" ? (
            <div className={ui.live} role="status">
              <b>正在查证…</b>
              <Steps items={steps} />
            </div>
          ) : (
            !question &&
            !previous &&
            !task && (
              <div className={ui.prompts}>
                {prompts.map((p, i) => (
                  <button disabled={busy} key={i} onClick={() => suggest(p)}>
                    {connected
                      ? i === 0
                        ? useGoal
                          ? "哪些判断该修正了"
                          : book
                            ? "找一条反例"
                            : "从选读里找反例"
                        : "核算两组变化"
                      : p}
                    <ChevronRight size={14} />
                  </button>
                ))}
              </div>
            )
          )}
          {notice && (
            <p className={ui.notice} role="status">
              {notice}
            </p>
          )}
        </section>
      )}
      {!quick?.active && (
        <FollowupList
          notes={notes}
          busy={busy}
          journal={journal}
          resume={(note) =>
            resume(
              turns.find((m) => m.agent && "agent:" + m.agent.id === note.id),
              note,
            )
          }
        />
      )}
      <History
        save={journal.submit}
        notes={notes}
        busy={busy}
        source={source}
        messages={turns}
        clear={quick?.clear}
        resume={(message) => resume(message)}
        adopt={async (id) => {
          quick?.toggle(false);
          await run("adopt", { id, confirm: true });
          article.current?.scrollIntoView({ block: "start" });
        }}
      />
    </div>
  );
}
