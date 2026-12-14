import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PawPrint, Send } from "lucide-react";
import { lessonSource, insightSource, isStudyRecord } from "../lib/study";
import type { Note } from "../lib/state";
import type { ModelInfo } from "../lib/model";
import { privateFetch } from "./session";
import { useDraftWarning } from "./use-draft-warning";
import ui from "./letter.module.css";

const introduction =
  "Transformer 把文字转成向量，再用自注意力让每个位置从上下文取信息。\n\n比如「削苹果」和「苹果手机」。能看到整句的模型可以从「削」或「手机」得到线索，让「苹果」有不同的表示。";
const next =
  "每个位置生成三组向量。查询 Q 表示它要找什么，键 K 表示各位置能匹配什么，值 V 是实际取回的信息。\n\n用 Q 和各个 K 做点积、缩放，再用 softmax 变成权重。假设两个位置的权重是 0.8 和 0.2，输出就是 0.8 × V₁ + 0.2 × V₂。权重由输入和训练学到的参数决定。\n\n多个注意力头可以同时提取不同的线索。每层还用前馈网络加工每个位置的信息，再交给下一层。";
const check =
  "换个例子，读到「鼠标放在桌上」和「松鼠爬上树」时，哪些字能帮你判断「鼠」的意思？试着说说这些线索如何改变表示。";
const transformer = /(?:^|[^a-z])transformers?(?![a-z])/i;
type Turn = { question: string; answer: string; by: string };
type Session = {
  text: string;
  history?: Turn[];
  turn?: Turn;
  detached?: boolean;
  saved?: string;
};
function introductionFor(text: string): Session {
  return {
    text: "",
    turn: { question: text, answer: introduction, by: "内置讲解" },
  };
}
function start(text: string): Session {
  // Specific questions should remain editable, even when they mention a known topic.
  return transformer.test(text) &&
    text.length <= 80 &&
    /原理|入门|^(什么是\s*)?transformers?[？?]?$/i.test(text)
    ? introductionFor(text)
    : { text };
}

export function useTutor(ready: boolean) {
  const [session, set] = useState<Session>();
  useEffect(() => {
    if (!ready) set(undefined);
  }, [ready]);
  useDraftWarning(!!session?.text.trim() && !session.saved);
  return { session, set };
}

export function Tutor({
  tutor,
  initial,
  notes,
  submit,
  pause,
}: {
  pause: () => void;
  tutor: ReturnType<typeof useTutor>;
  initial?: string;
  notes: Note[];
  submit: (note: Note) => Promise<boolean | "queued">;
}) {
  const { session, set } = tutor;
  const current = session ?? start(initial ?? "");
  const { text, turn, detached, saved } = current;
  const [model, configure] = useState<ModelInfo | null>();
  const [refresh, retry] = useState(0);
  const [busy, wait] = useState("");
  const [error, fail] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    const controller = new AbortController();
    privateFetch("/api/model", { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!controller.signal.aborted) configure(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) configure(null);
      });
    return () => {
      alive.current = false;
      controller.abort();
    };
  }, [refresh]);
  const stored =
    !turn &&
    (initial === text ||
      notes.some((n) => !n.public && n.body === text.trim()));
  const dirty = text.trim() && !stored && !saved;
  function canLeave() {
    return !dirty || confirm("放弃还没保存的文字？");
  }
  const previous = turn ? turn.question + "\n" + turn.answer : "";
  const material = detached ? "" : previous.slice(0, 8000);
  const focusNext = useRef(false);
  useLayoutEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    (session?.turn ? heading : input).current?.focus();
  }, [session]);
  function replace(value: Session) {
    fail("");
    focusNext.current = true;
    set(value);
  }
  function show(question: string, answer: string, by = "内置讲解") {
    replace({
      text: "",
      turn: { question, answer, by },
      history: turn ? [...(current.history ?? []), turn].slice(-12) : [],
    });
  }
  async function send() {
    if (!model?.enabled || !text.trim() || text.length > 2000 || busy) return;
    fail("");
    wait("正在讲解…");
    set(current);
    try {
      const r = await privateFetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lens: "study",
          q: text.trim(),
          topic: "",
          pace: 0,
          material,
          modelVersion: model.version,
        }),
      });
      if (!alive.current) return;
      if (r.status === 409) {
        configure(null);
        fail("模型设置已变更，请重新读取后核对。");
        return;
      }
      if (!r.ok) throw Error();
      const data = await r.json();
      if (!data.answer?.trim()) throw Error();
      if (alive.current) show(text.trim(), data.answer, model.model);
    } catch {
      if (alive.current)
        fail("还没收到回答，原文已保留。请检查连接后再发一次。");
    } finally {
      if (alive.current) wait("");
    }
  }
  async function save() {
    if (busy) return;
    const body = text.trim() || previous;
    const source = !turn
      ? "向小橘提问"
      : text.trim()
        ? insightSource + turn.question.slice(0, 100)
        : lessonSource + turn.by.slice(0, 80);
    if (!body || body.length > 12000) return;
    wait("保存中…");
    fail("");
    try {
      const ok = await submit({
        id: crypto.randomUUID(),
        kind: turn ? "随想" : "问题",
        body,
        source,
        public: false,
        time: Date.now(),
      });
      if (!ok) throw Error();
      if (alive.current)
        set({
          ...current,
          saved:
            ok === "queued" ? "已暂存到本机，联网后同步" : "已存入私密思考",
        });
    } catch {
      if (alive.current) fail("还没保存，请重试。");
    } finally {
      if (alive.current) wait("");
    }
  }
  const isLesson = turn?.by === "内置讲解";
  const savedTurn =
    turn &&
    notes.some((n) => !n.public && isStudyRecord(n) && n.body === previous);
  const canRead = transformer.test(text) && text.length <= 2000;
  const recent = notes.filter((n) => !n.public && n.body.trim() && !n.checkOn);
  return (
    <section className={ui.letter} aria-label="今日来信">
      <div className={ui.tutor}>
        <div className={ui.meta}>
          <PawPrint size={16} />
          小橘陪你学 {turn && " · " + turn.by}
        </div>
        {!!current.history?.length && (
          <details>
            <summary>回看前面的问答（不发送）</summary>
            {current.history.map((item, i) => (
              <div key={i} className={ui.explanation}>
                <strong>{item.question}</strong>
                {"\n"}
                {item.answer}
              </div>
            ))}
          </details>
        )}
        <h2 ref={heading} tabIndex={-1}>
          {turn?.question || (text ? "从这个问题开始" : "今天想弄懂什么？")}
        </h2>
        {turn && <div className={ui.explanation}>{turn.answer}</div>}
        {isLesson && (
          <div className={ui.buttons}>
            {turn.answer === introduction && (
              <button
                className={ui.primary}
                disabled={!!busy || !!text.trim()}
                onClick={() => show("Transformer 怎么分配注意力？", next)}
              >
                看看 Q、K、V 怎么算
              </button>
            )}
            {turn.answer !== check && (
              <button
                disabled={!!busy || !!text.trim()}
                onClick={() => show("自注意力 · 换个例子", check)}
              >
                考考我
              </button>
            )}
            {turn.answer === check && (
              <details>
                <summary>对照思路</summary>
                「桌上」与「标」提示电脑设备，「松」和「树」提示动物。通过给不同位置的值分配不同权重，「鼠」能获得不同的上下文信息。
              </details>
            )}
          </div>
        )}
        <label>
          {turn
            ? model?.enabled
              ? "继续追问，或说说你的理解"
              : "用自己的话讲一遍"
            : "你的问题"}
          <textarea
            onFocus={(e) => {
              const node = e.currentTarget;
              requestAnimationFrame(() => {
                if (
                  document.activeElement === node &&
                  node.getBoundingClientRect().bottom > innerHeight - 100
                )
                  node.scrollIntoView({ block: "center" });
              });
            }}
            ref={input}
            disabled={!!busy}
            value={text}
            rows={turn ? 2 : 3}
            maxLength={12000}
            placeholder={
              turn
                ? model?.enabled
                  ? "还有哪一步没想通？"
                  : "我现在的理解是……"
                : "比如，我想了解 Transformer 的底层原理"
            }
            onChange={(e) => {
              fail("");
              set({ ...current, text: e.target.value, saved: undefined });
            }}
          />
        </label>
        {text.length > 2000 && (
          <small>提问最多 2000 字，请精简后再发。完整原文可以保存。</small>
        )}
        {model?.enabled ? (
          <>
            {turn && (
              <button
                className={ui.attach}
                disabled={!!busy}
                aria-pressed={!detached}
                onClick={() => set({ ...current, detached: !detached })}
              >
                {detached
                  ? "附带上轮问答"
                  : "✓ 已附上轮问答" +
                    (previous.length > 8000 ? "前 8000 字" : "") +
                    " · 移除"}
              </button>
            )}
            <small>
              发送给 {new URL(model.baseUrl).host} 的 {model.model} · 仅发输入框
              {material ? "和上轮问答" : ""}，按服务商计费。
            </small>
          </>
        ) : model === null ? (
          <button
            className={ui.attach}
            onClick={() => {
              configure(undefined);
              retry(refresh + 1);
            }}
          >
            没读到模型设置，点此重试
          </button>
        ) : model ? (
          <small>
            未接入模型，不能生成新回答。可以先存下问题。
            <a href="/#model">接入模型后提问</a>
          </small>
        ) : (
          <small>正在读取模型设置…</small>
        )}
        <div className={ui.buttons}>
          {model?.enabled && (
            <button
              className={ui.primary}
              disabled={!!busy || !text.trim() || text.length > 2000}
              onClick={send}
            >
              <Send size={15} />
              {turn ? "发送追问" : "请小橘讲解"}
            </button>
          )}
          {canRead && (
            <button
              disabled={!!busy}
              onClick={() => replace(introductionFor(text))}
            >
              读 Transformer 入门
            </button>
          )}
          {!saved && (text.trim() ? !stored : turn && !savedTurn) && (
            <button
              disabled={!!busy || (!text.trim() && previous.length > 12000)}
              onClick={save}
            >
              {text.trim()
                ? turn
                  ? "记下我的理解"
                  : "只存问题"
                : "保存这段问答"}
            </button>
          )}
        </div>
        <div role="status">{busy || error || saved}</div>
        <div className={ui.bottom}>
          <select
            aria-label="从私密笔记继续"
            disabled={!!busy}
            value=""
            onChange={(e) => {
              const note = recent.find((n) => n.id === e.target.value);
              if (note && canLeave())
                replace(
                  isStudyRecord(note)
                    ? {
                        text: "",
                        turn: {
                          question: note.source.startsWith(insightSource)
                            ? note.source
                            : "上次的问答",
                          answer: note.body,
                          by: "私密笔记",
                        },
                      }
                    : start([note.title, note.body].filter(Boolean).join("\n")),
                );
            }}
          >
            <option value="" disabled>
              从私密笔记继续
            </option>
            {recent.map((n) => (
              <option key={n.id} value={n.id}>
                {n.body.slice(0, 48)}
              </option>
            ))}
          </select>
          <button
            disabled={!!busy}
            onClick={() => canLeave() && replace({ text: "" })}
          >
            换个问题
          </button>
          <button disabled={!!busy} onClick={pause}>
            歇一歇
          </button>
          {initial && session && (
            <button
              disabled={!!busy}
              onClick={() => canLeave() && set(undefined)}
            >
              回到原题
            </button>
          )}
          {!initial && (
            <button
              disabled={!!busy}
              onClick={() => canLeave() && set(undefined)}
            >
              返回来信
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
