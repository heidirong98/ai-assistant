import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PawPrint, Send } from "lucide-react";
import {
  begin,
  updatePlan,
  levels,
  minutes,
  reviewIndex,
  checkpoints,
  labels,
  type Lesson,
  type Action,
} from "../lib/learning";
import { lessonSource, insightSource } from "../lib/study";
import { matchingReading } from "../lib/study-reading";
import type { Note } from "../lib/state";
import type { ModelInfo } from "../lib/model";
import { privateFetch } from "./session";
import { StudyPath } from "./study-path";
import { RichAnswer } from "./rich-answer";
import { loadTopic, type Session, type useTutor } from "./use-tutor";
import ui from "./letter.module.css";

export function Tutor({
  tutor,
  initial,
  notes,
  submit,
  pause,
  day,
  pace,
  goal,
  latest,
}: {
  tutor: ReturnType<typeof useTutor>;
  initial?: string;
  notes: Note[];
  submit: (n: Note) => Promise<boolean | "queued">;
  pause: () => void;
  day: string;
  pace: number;
  goal?: string;
  latest?: Note;
}) {
  const { session, set, leave } = tutor;
  const current: Session = session ?? {
    text: initial ?? "",
    original: initial,
  };
  const { text, turn, plan, activity, detached, saved, previous, reading } =
    current;
  const profile = current.profile ?? {
    goal: "",
    level: levels[0],
    minutes: minutes[pace] ?? 30,
  };
  const [model, configure] = useState<ModelInfo | null>();
  const [refresh, retry] = useState(0);
  const [busy, wait] = useState("");
  const [error, fail] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const alive = useRef(false);
  const focusNext = useRef(false);
  useLayoutEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    (session?.turn && !session.activity ? heading : input).current?.focus();
  }, [session]);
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

  function replace(value: Session | undefined) {
    fail("");
    focusNext.current = true;
    set(value);
  }
  const recent = notes.filter((n) => !n.public && n.body.trim() && !n.checkOn);
  const paths = checkpoints(recent, day);
  const attached = detached ? undefined : plan;
  const selected = attached?.steps[activity?.index ?? attached.current];
  const challenge = activity?.mode === "quiz";
  const action: Action = current.planning
    ? "plan"
    : activity?.mode === "quiz"
      ? "grade"
      : (activity?.mode ?? (turn && !detached ? "follow" : "ask"));
  const source = turn ? turn.question + "\n" + turn.answer : "";
  const material = [
    profile.goal && "本次目标：" + profile.goal,
    "基础：" + profile.level + "，每次 " + profile.minutes + " 分钟",
    attached && "原题：" + attached.topic,
    attached &&
      "路径：" +
        attached.steps
          .map((s, i) => i + 1 + ". " + s.title + "（" + labels[s.grade] + "）")
          .join(" / "),
    selected && "本步：" + selected.title + "。目标：" + selected.aim,
    selected?.evidence && "上次表现：" + selected.evidence,
    challenge && selected && "本次自测题：" + selected.quiz,
    !detached && current.extra && "我选的笔记：" + current.extra,
    !detached && turn && "上轮问答：" + source,
  ]
    .filter(Boolean)
    .join("\n");
  const preview = material.slice(0, 8000);
  const canSend =
    !!model?.enabled && !!text.trim() && text.length <= 2000 && !busy;
  const local = !turn && text.length <= 2000 && matchingReading(text);
  const due = latest?.study && reviewIndex(latest.study, day) >= 0;
  const activityTitle = challenge
    ? selected?.quiz
    : activity
      ? selected?.title
      : undefined;
  const title = activityTitle || turn?.question || "今天想弄懂什么？";
  const longTitle = title.length > 36 || title.includes("\n");
  const savedQuestion =
    !turn &&
    (current.original === text || recent.some((n) => n.body === text.trim()));
  const hasDraft = !!text.trim();
  const explained = turn && !activity;
  const standalone = !turn || detached;
  const storingPlan = !!attached && !activity && !hasDraft;
  function choose(index: number, mode: "teach" | "quiz" | "simplify") {
    if (!plan || (hasDraft && !saved)) return;
    replace({
      ...current,
      activity: { index, mode },
      detached: false,
      text:
        mode === "quiz"
          ? ""
          : mode === "teach"
            ? "讲讲「" + plan.steps[index].title + "」，用一个具体的例子。"
            : "我还没弄懂「" +
              plan.steps[index].title +
              "」，请换个更简单的例子。",
    });
  }
  async function send() {
    if (!canSend || !model) return;
    const q = text.trim();
    fail("");
    wait(challenge ? "正在看你的答案…" : "正在讲解…");
    set(current);
    try {
      const r = await privateFetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lens: "study",
          action,
          q,
          topic: "",
          pace,
          material: preview,
          modelVersion: model.version,
        }),
      });
      if (!alive.current) return;
      if (r.status === 409) {
        configure(null);
        fail("模型设置已变更，请重新读取后核对。");
        return;
      }
      const data = (await r.json()) as Lesson & { error?: string };
      if (!r.ok || !data.answer)
        throw Error(data.error || "还没收到回答，请检查连接后重试。");
      if (!alive.current) return;
      if (data.incomplete && attached) {
        fail(
          data.answer + "\n没有收到完整的评估或练习，进度未改变。可以重试。",
        );
        return;
      }
      const index = activity?.index ?? attached?.current ?? 0;
      const path = attached
        ? updatePlan(attached, index, action, data, day)
        : begin(
            action === "follow" && turn ? turn.question.slice(0, 2000) : q,
            profile,
            data,
          );
      replace({
        text: "",
        profile,
        plan: path,
        incomplete: data.incomplete,
        paused: data.pause,
        changed: true,
        previous:
          turn && !detached ? [...(previous ?? []), turn].slice(-12) : [],
        turn: {
          question: challenge ? selected!.quiz : q,
          answer: (challenge ? "我的回答：" + q + "\n\n" : "") + data.answer,
          by: model.model,
        },
      });
    } catch (e) {
      if (alive.current)
        fail(
          (e instanceof Error && !(e instanceof TypeError)
            ? e.message
            : "还没收到回答，请检查连接后重试。") + " 原文已保留。",
        );
    } finally {
      if (alive.current) wait("");
    }
  }
  async function save() {
    if (busy || activity) return;
    const body = hasDraft ? text.trim() : source;
    if (!body || body.length > 12000) return;
    wait("保存中…");
    fail("");
    try {
      const ok = await submit({
        id: crypto.randomUUID(),
        kind: standalone ? "问题" : "随想",
        body,
        source:
          !standalone && turn
            ? hasDraft
              ? insightSource + turn.question.slice(0, 90)
              : lessonSource + turn.by.slice(0, 80)
            : "向小橘提问",
        ...(attached ? { study: attached } : {}),
        public: false,
        time: Date.now(),
      });
      if (!ok) throw Error();
      if (alive.current)
        set({
          ...current,
          changed: false,
          saved:
            ok === "queued" ? "已暂存到本机，联网后同步" : "已存入私密思考",
        });
    } catch {
      if (alive.current) fail("还没保存，请重试。");
    } finally {
      if (alive.current) wait("");
    }
  }
  function edit(value: string) {
    fail("");
    set({ ...current, text: value, saved: undefined });
  }
  function resume(note: Note) {
    if (!leave()) return;
    replace(loadTopic(note, day));
  }
  return (
    <section className={ui.letter} aria-label="今日来信">
      <div className={ui.tutor}>
        <div className={ui.meta}>
          <PawPrint size={16} />
          {challenge
            ? selected?.due && selected.due <= day
              ? "到期复习"
              : "试着讲一遍"
            : "小橘陪你学"}{" "}
          {turn && !activity && " · " + turn.by}
        </div>
        {!turn && !session && latest?.study && (
          <button
            className={ui.resume}
            disabled={!!busy}
            onClick={() => resume(latest)}
          >
            {due ? "今天复习" : "接着上次"} · {latest.study.topic.slice(0, 45)}
          </button>
        )}
        {!!previous?.length && (
          <details>
            <summary>回看前面的问答（不发送）</summary>
            {previous.map((item, i) => (
              <div key={i} className={ui.explanation}>
                <strong>{item.question}</strong>
                <RichAnswer text={item.answer} />
              </div>
            ))}
          </details>
        )}
        <h2
          ref={heading}
          tabIndex={-1}
          className={longTitle ? ui.longQuestion : undefined}
        >
          {title}
        </h2>
        {explained && <RichAnswer text={turn.answer} />}
        {explained && plan && !current.paused && (
          <StudyPath
            plan={plan}
            day={day}
            choose={choose}
            disabled={!!busy || (hasDraft && !saved) || !!detached}
          />
        )}
        {storingPlan && (
          <div className={ui.keep}>
            {!saved && (
              <button disabled={!!busy || source.length > 12000} onClick={save}>
                保存学习进度
              </button>
            )}
            <small role="status">
              {busy ||
                error ||
                saved ||
                "私密保存本轮、目标和路径，到期在今日复习。"}
            </small>
          </div>
        )}
        {explained && !plan && !reading && !current.paused && (
          <button
            className={ui.attach}
            disabled={!!busy || hasDraft}
            onClick={() =>
              replace({ text: turn.question, profile, planning: true })
            }
          >
            {current.incomplete ? "未生成路径，重新安排" : "我想系统学一学"}
          </button>
        )}
        {reading && (
          <details>
            <summary>用自己的话试一试</summary>
            {reading}
          </details>
        )}
        <label>
          {challenge
            ? "你的答案"
            : activity
              ? "发送前可修改"
              : turn
                ? model?.enabled
                  ? "继续追问，或说说你的理解"
                  : "用自己的话讲一遍"
                : null}
          <textarea
            aria-label={!turn ? "问题或笔记" : undefined}
            ref={input}
            value={text}
            maxLength={12000}
            rows={2}
            disabled={!!busy}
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
            placeholder={
              challenge
                ? "写下你的思路，不确定也没关系"
                : turn
                  ? "我理解的是……"
                  : "写个问题，或贴一段笔记…"
            }
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        {text.length > 2000 && (
          <small>提问最多 2000 字，请精简后再发。原记录不会被修改。</small>
        )}
        {model?.enabled ? (
          <>
            {!turn && <small>先讲清楚，再安排学习路径。</small>}
            {(!plan || detached) && (
              <details className={ui.preferences}>
                <summary>
                  学习目标与基础 · {profile.level} · {profile.minutes} 分钟
                </summary>
                <fieldset disabled={!!busy}>
                  <label>
                    我学它是为了
                    <input
                      value={profile.goal}
                      maxLength={500}
                      placeholder="选填，比如给同事讲清楚"
                      onChange={(e) =>
                        set({
                          ...current,
                          profile: { ...profile, goal: e.target.value },
                        })
                      }
                    />
                  </label>
                  {goal && (
                    <button
                      className={ui.attach}
                      onClick={() =>
                        set({ ...current, profile: { ...profile, goal } })
                      }
                    >
                      填入我的长期目标
                    </button>
                  )}
                  <label>
                    我的基础
                    <select
                      value={profile.level}
                      onChange={(e) =>
                        set({
                          ...current,
                          profile: { ...profile, level: e.target.value },
                        })
                      }
                    >
                      {levels.map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    这次可用时间
                    <select
                      value={profile.minutes}
                      onChange={(e) =>
                        set({
                          ...current,
                          profile: {
                            ...profile,
                            minutes: Number(e.target.value),
                          },
                        })
                      }
                    >
                      {minutes.map((n) => (
                        <option key={n} value={n}>
                          {n} 分钟
                        </option>
                      ))}
                    </select>
                  </label>
                  {!detached && recent.length > 0 && (
                    <label>
                      参考一条笔记（前 1000 字）
                      <select
                        value={current.extra ?? ""}
                        onChange={(e) =>
                          set({ ...current, extra: e.target.value })
                        }
                      >
                        <option value="">不附加笔记</option>
                        {recent.map((n) => (
                          <option key={n.id} value={n.body.slice(0, 1000)}>
                            {n.body.slice(0, 42)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </fieldset>
              </details>
            )}
            <small>
              发给 {new URL(model.baseUrl).host} 的 {model.model} · 按服务商计费
            </small>
            <details key={action} className={ui.preview}>
              <summary>
                核对随问题发送的内容
                {current.extra && !detached ? " · 已附笔记" : ""}
                {preview.length < material.length ? "（前 8000 字）" : ""}
              </summary>
              <div className={ui.explanation}>{preview}</div>
            </details>
            {turn && !activity && (
              <button
                className={ui.attach}
                disabled={!!busy}
                aria-pressed={!detached}
                onClick={() =>
                  set({
                    ...current,
                    detached: !detached,
                    profile: detached
                      ? plan?.profile
                      : { goal: "", minutes: minutes[pace], level: levels[0] },
                    extra: undefined,
                  })
                }
              >
                {detached ? "恢复上轮问答" : "移除上轮问答和学习背景"}
              </button>
            )}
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
            未接入模型，不能生成讲解或评估。可以先保存，或读相关选篇。
            <a href="/#model">接入模型</a>
          </small>
        ) : (
          <small>正在读取模型设置…</small>
        )}
        <div className={ui.buttons}>
          {model?.enabled && (hasDraft || !turn || activity) && (
            <button className={ui.primary} disabled={!canSend} onClick={send}>
              <Send size={15} />
              {challenge
                ? "核对我的答案"
                : turn && !activity && !detached
                  ? "发送追问"
                  : "请小橘讲解"}
            </button>
          )}
          {local && !current.extra && (
            <button
              disabled={!!busy}
              onClick={() =>
                replace({
                  text: "",
                  turn: {
                    question: text,
                    answer: local.body.join("\n\n"),
                    by: "内置选读",
                  },
                  reading: local.ask,
                })
              }
            >
              读《{local.title}》
            </button>
          )}
          {activity && (
            <button
              disabled={!!busy}
              onClick={() => {
                if (!hasDraft || confirm("放弃这次没有提交的文字？"))
                  replace({ ...current, activity: undefined, text: "" });
              }}
            >
              返回讲解
            </button>
          )}
          {!activity &&
            !storingPlan &&
            !saved &&
            (hasDraft ? !savedQuestion : !!turn && !detached) && (
              <button
                disabled={!!busy || (!hasDraft && source.length > 12000)}
                onClick={save}
              >
                {hasDraft
                  ? standalone
                    ? "只存问题"
                    : "记下我的理解"
                  : "保存这段问答"}
              </button>
            )}
        </div>
        {attached && hasDraft && !saved && !activity && (
          <small>
            记下理解时一并保存目标和路径。自测作答后才会调整复习时间。
          </small>
        )}
        {!storingPlan && (
          <div role="status">{busy || error || (!activity && saved)}</div>
        )}
        <div className={ui.bottom}>
          <select
            aria-label="从私密笔记继续"
            disabled={!!busy}
            value=""
            onChange={(e) => {
              const n = recent.find((n) => n.id === e.target.value);
              if (n) resume(n);
            }}
          >
            <option value="" disabled>
              从私密笔记继续
            </option>
            {paths.length > 0 && (
              <optgroup label="学习路径">
                {paths.map((n) => (
                  <option key={n.id} value={n.id}>
                    {reviewIndex(n.study, day) >= 0 ? "今天复习 · " : ""}
                    {n.study.topic.slice(0, 34)} ·{" "}
                    {n.study.profile.goal || n.study.profile.level}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="私密笔记">
              {recent
                .filter((n) => !n.study)
                .map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.body.slice(0, 48)}
                  </option>
                ))}
            </optgroup>
          </select>
          <button
            disabled={!!busy}
            onClick={() => leave() && replace({ text: "" })}
          >
            换个问题
          </button>
          <button disabled={!!busy} onClick={pause}>
            歇一歇
          </button>
          {initial && session && (
            <button
              disabled={!!busy}
              onClick={() => leave() && replace(undefined)}
            >
              回到原题
            </button>
          )}
          {!initial && (
            <button
              disabled={!!busy}
              onClick={() => leave() && replace(undefined)}
            >
              返回来信
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
