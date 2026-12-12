import { useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  BookOpen,
  Leaf,
  FilePlus2,
  Feather,
  Sparkles,
  X,
  Check,
  PenLine,
} from "lucide-react";
import {
  coaching,
  historyFor,
  practices,
  suggestion,
  dayOf,
} from "../../../lib/coach";
import { linkedReviews, type Note } from "../../../lib/state";
import type { Article } from "../../../lib/content";
import { beijingDay, signals } from "../../../lib/reflections.mjs";
import type { ModelInfo } from "../../../lib/model";
import { privateFetch } from "../../session";
import { ImportReflections } from "./import-reflections";
import { post, type Book } from "./use-book";
import css from "../mobile.module.css";
import ui from "./coach.module.css";

type Item = ReturnType<typeof suggestion>;
type RecordNote = (
  kind: string,
  source?: string,
  followUpId?: string,
  question?: string,
) => void;
const date = (time: number) =>
  new Date(time).toLocaleDateString("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "long",
    day: "numeric",
  });

function AskModel({ item, close }: { item: Item; close: () => void }) {
  const [model, setup] = useState<ModelInfo>();
  const [error, fail] = useState("");
  const [preview, edit] = useState(
    (
      item.practice.label +
      " · " +
      (item.note.signal || item.note.kind) +
      "\n" +
      item.note.body
    ).slice(0, 2000),
  );
  const [answer, result] = useState("");
  const [busy, wait] = useState(false);
  useEffect(() => {
    privateFetch("/api/model", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        setup(await r.json());
      })
      .catch(() => fail("未能读取模型配置，请稍后重试。"));
  }, []);
  async function send() {
    if (!model?.enabled || !preview.trim() || busy) return;
    fail("");
    wait(true);
    try {
      const data = await post(
        { consent: true, text: preview, modelVersion: model.version },
        "/api/mobile/coach",
      );
      result(data.answer);
    } catch (e) {
      fail(
        e instanceof Error && e.message === "409"
          ? "模型设置已变更，请关闭后重新预览。"
          : "请求没有成功。文字已保留，请稍后重试。",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <div className={ui.inset}>
      <div className={css.split}>
        <b>{answer ? "AI 追问" : "发送前确认"}</b>
        <button
          className={ui.icon}
          disabled={busy}
          aria-label="关闭 AI 追问"
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      {answer ? (
        <p>{answer}</p>
      ) : model?.enabled ? (
        <>
          <small>
            仅将下框文字发给 {new URL(model.baseUrl).host} 的 {model.model}
            。请先删去敏感信息，调用可能产生费用。
          </small>
          <textarea
            rows={4}
            maxLength={2000}
            aria-label="发给模型的文字"
            value={preview}
            disabled={busy}
            onChange={(e) => edit(e.target.value)}
          />
          <button
            className={css.primary + " " + ui.full}
            disabled={busy || !preview.trim()}
            onClick={send}
          >
            {busy ? "思考中…" : "确认发送给模型"}
          </button>
        </>
      ) : model ? (
        <p>
          当前没有启用模型。可在网页版「设置」查看模型接入，仍可用下方练习。
        </p>
      ) : (
        !error && <small>正在读取模型设置…</small>
      )}
      {error && <p role="status">{error}</p>}
    </div>
  );
}

function Evidence({ text }: { text: string }) {
  return text.length > 72 ? (
    <details>
      <summary>{text.slice(0, 72)}…</summary>
      <p>{text}</p>
    </details>
  ) : (
    <p>{text}</p>
  );
}

function Practice({
  item,
  book,
  open,
  record,
  clock,
}: {
  item: Item;
  book: Book;
  open: (a: Article) => void;
  record: RecordNote;
  clock: Date;
}) {
  const { note } = item;
  const [lens, pick] = useState(item.practice);
  const [ask, toggle] = useState(false);
  const [plan, setPlan] = useState<{ value: string; rev: number } | null>(
    () => book.plans.current.get(note.id) ?? null,
  );
  function edit(next: typeof plan) {
    if (next) book.plans.current.set(note.id, next);
    else book.plans.current.delete(note.id);
    setPlan(next);
  }
  const guide = suggestion(note, lens);
  const { days, experience, recent } = historyFor(
    book.state.notes,
    guide,
    clock,
  );
  const positive = note.signal === "做得好";
  const saved = note.hypothesis?.trim();
  const label = positive ? "复用方法" : "验证思路";
  function start() {
    edit({ value: saved ?? "", rev: book.state.rev });
  }
  async function save() {
    if (!plan || !plan.value.trim()) return;
    if (
      await book.mutate(
        { action: "hypothesis", rev: plan.rev, value: plan.value, id: note.id },
        "已保存到原记录，电脑端也能看到",
      )
    )
      edit(null);
  }
  function review() {
    record("复盘", "回看 · " + lens.label, note.id, guide.review);
  }
  return (
    <section className={ui.coach}>
      <div className={ui.scene}>
        <div className={css.split}>
          <span className={ui.eyebrow}>
            <Leaf size={16} />
            成长教练
          </span>
          <label className={ui.lens}>
            {lens.label}
            <ChevronDown size={14} />
            <select
              aria-label="切换练习视角"
              disabled={!!plan || ask}
              value={lens.label}
              onChange={(e) =>
                pick(practices.find((p) => p.label === e.target.value)!)
              }
            >
              {practices.map((p) => (
                <option key={p.label}>{p.label}</option>
              ))}
            </select>
          </label>
        </div>
        <h2>{saved ? guide.review : guide.title}</h2>
      </div>
      <div className={ui.body}>
        <div className={ui.quote}>
          <small>
            {date(note.time)}　·　{note.signal || note.kind}
          </small>
          <Evidence text={note.body} />
        </div>
        {saved ? (
          <>
            <b>当时写下的{label}</b>
            <Evidence text={saved} />
          </>
        ) : (
          <p>{guide.action}</p>
        )}
        {experience && (
          <div className={ui.past}>
            <small>{date(experience.time)}　·　你曾经写下</small>
            <Evidence text={experience.body} />
          </div>
        )}
        {days >= 2 && (
          <details className={ui.history}>
            <summary>
              近 14 天有 {days} 天留下「{lens.label}」相关记录
            </summary>
            {recent.map((n) => (
              <p key={n.id}>
                {date(n.time)} · {n.body.slice(0, 120)}
                {n.body.length > 120 ? "…" : ""}
              </p>
            ))}
          </details>
        )}
        {plan ? (
          <div className={ui.inset}>
            <label>
              {label}
              <textarea
                aria-label={label}
                rows={4}
                maxLength={4000}
                placeholder={guide.example}
                disabled={book.busy}
                value={plan.value}
                onChange={(e) => edit({ ...plan, value: e.target.value })}
              />
            </label>
            {plan.rev !== book.state.rev && (
              <small>书房已有更新。请复制文字后取消，核对原记录再编辑。</small>
            )}
            <div className={css.split}>
              <button
                className={css.link}
                disabled={book.busy}
                onClick={() => edit(null)}
              >
                取消
              </button>
              <button
                className={css.primary}
                disabled={
                  book.busy || !plan.value.trim() || plan.rev !== book.state.rev
                }
                onClick={save}
              >
                保存{label}
              </button>
            </div>
          </div>
        ) : (
          <div className={ui.actions}>
            <button className={css.primary} onClick={saved ? review : start}>
              <PenLine size={16} />
              {saved ? "写下复盘" : "写下" + label}
            </button>
            <button className={css.link} onClick={saved ? start : review}>
              {saved ? "修改思路" : "直接复盘"}
              <ArrowRight size={15} />
            </button>
          </div>
        )}
        <div className={ui.tools}>
          <button
            className={css.link}
            disabled={!!plan}
            onClick={() => open(guide.reading)}
          >
            <BookOpen size={16} />
            关联短读
          </button>
          <button
            className={css.link}
            onClick={() => toggle(!ask)}
            aria-expanded={ask}
          >
            <Sparkles size={16} />
            {ask ? "收起追问" : "请 AI 追问"}
          </button>
        </div>
        {ask && <AskModel item={guide} close={() => toggle(false)} />}
      </div>
    </section>
  );
}

export function GrowthCoach({
  book,
  clock,
  open,
  record,
}: {
  book: Book;
  clock: Date;
  open: (a: Article) => void;
  record: RecordNote;
}) {
  const { notes } = book.state;
  const prompts = coaching(notes);
  const [importing, setImport] = useState(false);
  const [choice, select] = useState("");
  const [day, setDay] = useState("");
  const reviews = linkedReviews(notes);
  const imported = notes.filter((n) => n.signal);
  const days = [...new Set(imported.map(dayOf))].sort().reverse();
  const current = days.includes(day) ? day : days[0];
  const today = imported.filter((n) => dayOf(n) === current);
  const firstForDay =
    prompts.find(
      (p) => p.note.signal === "困境" && dayOf(p.note) === current,
    ) ?? prompts.find((p) => p.note.signal && dayOf(p.note) === current);
  const active =
    prompts.find((p) => p.note.id === choice) ??
    (day || prompts[0]?.note.signal ? firstForDay : prompts[0]);
  const ids = new Set(prompts.map((p) => p.note.id));
  function changeDay(d: string) {
    setDay(d);
    select("");
  }
  if (importing)
    return (
      <ImportReflections
        book={book}
        close={(d) => {
          setImport(false);
          if (d) changeDay(d);
          window.scrollTo(0, 0);
        }}
      />
    );
  return (
    <>
      <div className={ui.top}>
        <button className={css.link} onClick={() => setImport(true)}>
          <FilePlus2 size={17} />
          导入日总结
        </button>
        {(prompts.length > 1 || (!active && prompts.length === 1)) && (
          <label className={ui.choose}>
            换一条
            <ChevronDown size={14} />
            <select
              aria-label="选择教练记录"
              value={active?.note.id ?? ""}
              onChange={(e) => {
                const note = prompts.find(
                  (p) => p.note.id === e.target.value,
                )?.note;
                if (note?.signal) setDay(dayOf(note));
                select(e.target.value);
              }}
            >
              {!active && (
                <option disabled value="">
                  选择其他记录
                </option>
              )}
              {prompts.map((p) => (
                <option key={p.note.id} value={p.note.id}>
                  {date(p.note.time)} · {p.note.body.slice(0, 32)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {today.length > 0 && (
        <div className={ui.daily}>
          <div className={css.split}>
            <strong>每日回顾</strong>
            <label className={ui.choose}>
              {current === beijingDay(clock) ? "今天" : current}
              <ChevronDown size={14} />
              <select
                aria-label="回顾日期"
                value={current}
                onChange={(e) => changeDay(e.target.value)}
              >
                {days.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
          </div>
          {signals.flatMap((s) =>
            today
              .filter((n) => n.signal === s)
              .map((n) =>
                ids.has(n.id) ? (
                  <button
                    className={ui.signal}
                    key={n.id}
                    aria-pressed={active?.note.id === n.id}
                    onClick={() => select(n.id)}
                  >
                    <span>{s}</span>
                    <span>{n.body}</span>
                    <ChevronRight size={15} />
                  </button>
                ) : (
                  <details key={n.id}>
                    <summary className={ui.signal}>
                      <span>{s}</span>
                      <span>{n.body}</span>
                      <Check size={15} />
                    </summary>
                    <p>{n.body}</p>
                    <p>{n.takeaway || n.outcome || reviews.get(n.id)?.body}</p>
                  </details>
                ),
              ),
          )}
        </div>
      )}
      {active ? (
        <>
          <Practice
            key={active.note.id}
            item={active}
            {...{ book, clock, open, record }}
          />
          <small className={ui.tip}>
            视角按记录在本机匹配，可手动调整。AI 只在确认后接收预览文字。
          </small>
        </>
      ) : (
        <section className={ui.coach}>
          <div className={ui.scene}>
            <span className={ui.eyebrow}>
              <Leaf size={16} />
              成长教练
            </span>
            <h2>
              {notes.length
                ? "留一点时间，看看变化。"
                : "今天，哪件事值得再想想？"}
            </h2>
          </div>
          <div className={ui.body}>
            <p>
              写下一次卡住的瞬间，或导入一天的回顾。做得好的事，也值得留下来。
            </p>
            <div className={ui.actions}>
              <button className={css.primary} onClick={() => record("问题")}>
                <Feather size={16} />
                记一个问题
              </button>
              <button className={css.link} onClick={() => record("节奏")}>
                记一次沟通
              </button>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
