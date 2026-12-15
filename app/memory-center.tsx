import { useEffect, useState, useRef } from "react";
import {
  ArrowLeft,
  BookOpen,
  Feather,
  LockKeyhole,
  PawPrint,
  Plus,
  Search,
} from "lucide-react";
import {
  categories,
  type Category,
  type MemoryAction,
  type MemoryView,
} from "../lib/memory-center";
import { MemoryReview, type Snapshot } from "./memory-review";
import { labels } from "../lib/learning";
import { privateFetch } from "./session";
import ui from "./memory-center.module.css";

type Entry = MemoryView["saved"][number] | MemoryView["pending"][number];
type Editor = {
  id: string;
  action: MemoryAction;
  kind: Category;
  text: string;
  judgmentTime?: number;
};
const tabs = ["长期记忆", "关于我", "能力图谱", "成长变化", "待确认"] as const;
const date = (time: number) =>
  new Date(time).toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" });
const personal = ["成长目标", "学习偏好", "经历", "本人纠正", "其他"];
const skills = ["我的优势", "能力练习", "知识", "实践反馈"];
const empty: Editor = { action: "add", id: "", kind: "学习偏好", text: "" };

export function MemoryCenter({
  refresh,
  back,
}: {
  refresh: () => Promise<void>;
  back?: () => void;
}) {
  const [data, setData] = useState<Snapshot>();
  const [tab, select] = useState<(typeof tabs)[number]>("长期记忆");
  const [query, search] = useState("");
  const [edit, set] = useState<Editor>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [notice, tell] = useState("");
  const [attempt, retry] = useState(0);
  const [recovery, retain] = useState("");
  const [conflict, stale] = useState(false);
  const editorBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!edit?.action) return;
    const frame = requestAnimationFrame(() =>
      editorBox.current?.scrollIntoView({
        block: "center",
        behavior: "instant",
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [edit?.action, edit?.id, error]);
  useEffect(() => {
    const c = new AbortController();
    fail("");
    privateFetch("/api/memory", { cache: "no-store", signal: c.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const result = await r.json();
        if (!c.signal.aborted) setData(result);
      })
      .catch(() => {
        if (!c.signal.aborted) fail("暂时读不到记忆，请检查连接。");
      });
    return () => c.abort();
  }, [attempt]);
  if (!data)
    return (
      <div role="status">
        {error || "正在翻阅记忆…"}
        {error && <button onClick={() => retry(attempt + 1)}>重试</button>}
      </div>
    );
  const { saved, pending, judgments, practice, goal } = data;
  const pendingTab = tab === "待确认",
    changes = tab === "成长变化";
  const shown = (pendingTab ? pending : saved).filter(
    (n) =>
      (tab === "关于我"
        ? personal.includes(n.kind)
        : tab === "能力图谱"
          ? skills.includes(n.kind)
          : changes
            ? ("corrected" in n && n.corrected) ||
              n.kind === "实践反馈" ||
              n.kind === "本人纠正"
            : true) &&
      [n.text, n.kind, n.question]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function begin(next?: Editor) {
    fail("");
    tell("");
    stale(false);
    set(next);
  }
  async function commit(d: Editor) {
    if (!data || busy) return;
    wait(true);
    fail("");
    tell("");
    try {
      const res = await privateFetch("/api/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...d, rev: data.rev, cursor: data.cursor }),
      });
      if (res.status === 409) {
        stale(true);
        fail("书房已更新。请重新核对最新内容后再保存。");
        return;
      }
      if (!res.ok) {
        fail("未能保存。请检查内容是否重复或过长。");
        return;
      }
      setData(await res.json());
      retain("");
      set(undefined);
      tell(
        {
          add: "已记住。",
          accept: "已确认，已加入长期记忆。",
          edit: "已纠正，以后查这条记忆时会读到你的新说法。",
          correct: "已把你的纠正记入长期记忆。",
          forget: "已从长期记忆移除。",
          dismiss: "已忽略，未加入记忆。",
        }[d.action],
      );
      if (d.action === "add") {
        select("长期记忆");
        search("");
      }
      await refresh().catch(() => tell("已保存，其他页面请刷新查看。"));
    } catch {
      fail("连接中断，尚未确认保存结果。请检查网络后重试。");
    } finally {
      wait(false);
    }
  }
  const destructive = edit?.action === "forget" || edit?.action === "dismiss";
  const editor = edit && (
    <div ref={editorBox} className={ui.editor}>
      {destructive ? (
        <>
          <b>
            {edit.action === "forget" ? "忘记这条记忆？" : "忽略这条建议？"}
          </b>
          <p>原有问答仍保留在讨论记录里。</p>
        </>
      ) : (
        <>
          <label>
            记忆分类
            <select
              disabled={busy || edit.action === "correct"}
              value={edit.kind}
              onChange={(e) =>
                set({ ...edit, kind: e.target.value as Category })
              }
            >
              {categories.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            希望小橘怎样理解你？
            <textarea
              autoFocus
              disabled={busy}
              rows={3}
              maxLength={edit.kind === "其他" ? 600 : 594}
              value={edit.text}
              onChange={(e) => set({ ...edit, text: e.target.value })}
              placeholder="例如，我想先自己试着分析，再听你指出遗漏。"
            />
          </label>
          <small>
            私密保存。选带或授权查书房、自动成长时，相关内容可能发给模型。
          </small>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className={ui.row}>
        {conflict ? (
          <button
            onClick={() => {
              if (!destructive) retain(edit.text);
              setData(undefined);
              retry(attempt + 1);
              begin();
            }}
          >
            重新读取
          </button>
        ) : (
          <button
            className={ui.primary}
            disabled={busy || (!destructive && !edit.text.trim())}
            onClick={() => void commit(edit)}
          >
            {busy
              ? "保存中…"
              : edit.action === "forget"
                ? "确认忘记"
                : edit.action === "dismiss"
                  ? "确认忽略"
                  : edit.action === "edit" || edit.action === "correct"
                    ? "保存纠正"
                    : "确认记住"}
          </button>
        )}
        <button disabled={busy} onClick={() => begin()}>
          取消
        </button>
      </div>
    </div>
  );
  function entry(n: Entry) {
    const start = (action: MemoryAction) =>
      begin({ action, id: n.id, text: n.text, kind: n.kind });
    return (
      <article key={n.id} className={ui.item}>
        <div className={ui.meta}>
          <b>{n.kind === "其他" ? "个人记忆" : n.kind}</b>
          <span>
            {pendingTab
              ? "尚未记住"
              : "corrected" in n && n.corrected
                ? "你已纠正"
                : "你已确认"}{" "}
            · {date(n.time)}
          </span>
        </div>
        <p>{n.text}</p>
        {n.question && (
          <details>
            <summary>查看当时的提问</summary>
            <p>{n.question}</p>
          </details>
        )}
        {edit?.id === n.id ? (
          editor
        ) : (
          <div className={ui.row}>
            <button
              disabled={!!edit}
              onClick={() => start(pendingTab ? "accept" : "edit")}
            >
              <Feather size={15} />
              {pendingTab ? "核对并记住" : "纠正"}
            </button>
            <button
              disabled={!!edit}
              onClick={() => start(pendingTab ? "dismiss" : "forget")}
            >
              {pendingTab ? "忽略" : "忘记"}
            </button>
          </div>
        )}
      </article>
    );
  }
  function judgment(d: MemoryView["judgments"][number]) {
    const correction = saved.find((n) => n.origin === d.id);
    const latest = d.result.find((n) => n.kind === "随想");
    return (
      <article className={ui.item} key={d.id}>
        <div className={ui.meta}>
          <b>小橘的暂时判断</b>
          <span>{d.day}</span>
        </div>
        <p>{d.text}</p>
        {d.result.map((r, i) => (
          <p key={i}>
            你的{r.kind === "随想" ? "纠正" : "复盘"} · {r.text}
          </p>
        ))}
        {correction && (
          <p className={ui.correction}>你的纠正 · {correction.text}</p>
        )}
        <details>
          <summary>为什么这样理解我？</summary>
          <p>{d.reason}</p>
          {d.evidence.map((e, i) => (
            <blockquote key={i}>
              {e.title}
              <br />
              {e.excerpt}
            </blockquote>
          ))}
        </details>
        {edit?.action === "correct" && edit.id === d.id ? (
          editor
        ) : (
          <button
            disabled={!!edit}
            onClick={() =>
              begin({
                action: "correct",
                id: d.id,
                kind: "本人纠正",
                text: correction?.text || latest?.text || "",
                judgmentTime: d.time,
              })
            }
          >
            纠正这个判断
          </button>
        )}
      </article>
    );
  }
  return (
    <section className={ui.center} aria-label="记忆中心">
      {back && (
        <button onClick={back}>
          <ArrowLeft size={16} />
          返回成长
        </button>
      )}
      <div className={ui.hero}>
        <div className={ui.meta}>
          <span>
            <PawPrint size={17} /> 小橘的手记
          </span>
          <span>
            <LockKeyhole size={14} /> 仅自己可见
          </span>
        </div>
        <h1>{back ? "记忆中心" : "小橘眼中的我"}</h1>
        <p>
          {saved.length
            ? "你确认了 " + saved.length + " 条记忆。"
            : "你还没有确认过记忆。"}
          {pending.length
            ? "还有 " + pending.length + " 条建议等你核对。"
            : "没有待确认的建议。"}
        </p>
        <button
          className={ui.primary}
          disabled={!!edit}
          onClick={() =>
            begin({
              ...empty,
              kind:
                tab === "能力图谱"
                  ? "能力练习"
                  : tab === "成长变化"
                    ? "实践反馈"
                    : empty.kind,
            })
          }
        >
          <Plus size={16} />
          添加记忆
        </button>
      </div>
      {!!saved.length && (
        <MemoryReview
          data={data}
          key={data.rev + ":" + (data.cursor ?? "")}
          disabled={!!edit}
          correct={() => begin({ ...empty, kind: "本人纠正" })}
        />
      )}
      {recovery && (
        <div className={ui.item}>
          <b>未保存的草稿</b>
          <p>{recovery}</p>
          <button onClick={() => retain("")}>收起草稿</button>
        </div>
      )}
      {edit?.action === "add" && editor}
      {notice && (
        <p className={ui.notice} role="status">
          {notice}
        </p>
      )}
      <div role="group" aria-label="记忆视图" className={ui.tabs}>
        {tabs.map((t) => (
          <button
            key={t}
            aria-pressed={t === tab}
            disabled={!!edit}
            onClick={() => {
              select(t);
              search("");
              tell("");
            }}
          >
            {t}
            {t === "待确认" && pending.length > 0 ? " " + pending.length : ""}
          </button>
        ))}
      </div>
      {tab === "关于我" && goal && (
        <div className={ui.item}>
          <b>当前成长目标</b>
          <p>{goal}</p>
          <small>来自成长设置。修改记忆不会改变这个目标。</small>
        </div>
      )}
      {(changes
        ? judgments
        : tab === "长期记忆" && !query
          ? judgments.slice(0, 1)
          : []
      ).map(judgment)}
      {tab === "能力图谱" && (
        <p className={ui.hint}>
          优势和练习方向由你确认。自测只说明这一次的表现。
          {saved.some((n) => n.kind === "其他") &&
            "旧记忆可在「长期记忆」点「纠正」后选择分类。"}
        </p>
      )}
      {pendingTab && (
        <p className={ui.hint}>
          这些是小橘从对话中提出的建议，确认后才会成为长期记忆。
        </p>
      )}
      {!changes && (
        <label className={ui.search}>
          <Search size={17} />
          <input
            type="search"
            aria-label="搜索记忆"
            disabled={!!edit}
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="搜索记忆、分类或原问题"
          />
        </label>
      )}
      {tab === "能力图谱"
        ? skills.map((kind) => {
            const list = shown.filter((n) => n.kind === kind);
            return list.length ? (
              <section key={kind} aria-label={kind}>
                {list.map(entry)}
              </section>
            ) : null;
          })
        : shown.map(entry)}
      {tab === "能力图谱" && !query && practice.length > 0 && (
        <section className={ui.item}>
          <b>最近自测</b>
          {practice.slice(0, 8).map((p, i) => (
            <details key={i}>
              <summary>
                {p.title} · {labels[p.grade]}
              </summary>
              <p>
                {date(p.time)} · {p.evidence}
              </p>
            </details>
          ))}
        </section>
      )}
      {!shown.length &&
        !(changes && judgments.length) &&
        !(tab === "能力图谱" && practice.length && !query) && (
          <div className={ui.blank}>
            <BookOpen size={22} />
            <p>
              {query
                ? "没有匹配的记忆。"
                : pendingTab
                  ? "没有待确认的建议。"
                  : changes
                    ? "还没有纠正、实践反馈或成长判断。"
                    : tab === "能力图谱"
                      ? "还没有能力记录。可以添加一项优势，或写下想练的能力。"
                      : "可以从一件希望小橘记住的小事开始。"}
            </p>
          </div>
        )}
      <p className={ui.hint}>
        打开这里不会调用模型。记忆来自你确认的内容，成长判断来自已授权的分析。忘记一条记忆会移除对应的私密笔记，历史问答仍会保留。
      </p>
    </section>
  );
}
