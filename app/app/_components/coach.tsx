import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MemoryCenter } from "../../memory-center";
import { RichAnswer } from "../../rich-answer";
import {
  ArrowRight,
  ChevronRight,
  BookOpen,
  ArrowLeft,
  RefreshCw,
  ChevronDown,
  Import,
  Feather,
  Sparkles,
  X,
  Check,
} from "lucide-react";
import {
  type dailyFocus,
  historyFor,
  practices,
  suggestion,
  dayOf,
} from "../../../lib/coach";
import { linkedReviews } from "../../../lib/state";
import type { Article } from "../../../lib/content";
import { beijingDay, signals } from "../../../lib/reflections.mjs";
import type { ModelInfo } from "../../../lib/model";
import { privateFetch } from "../../session";
import { CoachPicker } from "./coach-picker";
import { TideHeading } from "./tide";
import { ImportReflections } from "./import-reflections";
import { post, type Book } from "./use-book";
import type { Growth } from "../../use-growth";
import { DailyAction } from "./daily-action";
import { Review, type Journal } from "../../review";
import { Trail } from "../../trail";
import { GrowthRecaps } from "../../growth-recaps";
import { AssistantLink, PocketAssistant } from "./pocket-assistant";
import css from "../mobile.module.css";
import ui from "./coach.module.css";

type Item = ReturnType<typeof suggestion>;
type RecordNote = (kind: string) => void;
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
        <RichAnswer text={answer} />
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
          当前没有启用模型。可在网页版「设置」查看模型接入，仍可使用本地练习。
        </p>
      ) : (
        !error && <small>正在读取模型设置…</small>
      )}
      {error && <p role="status">{error}</p>}
    </div>
  );
}

function Evidence({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 82;
  return (
    <p>
      {long && !expanded ? text.slice(0, 82) + "…" : text}
      {long && (
        <button
          className={ui.expand}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "收起" : "展开"}
        </button>
      )}
    </p>
  );
}

function ReflectionDate({
  guide,
  history,
}: {
  guide: Item;
  history: ReturnType<typeof historyFor>;
}) {
  const [expanded, setExpanded] = useState(false);
  const sheet = useRef<HTMLDialogElement>(null);
  const { note, practice } = guide;
  const { timeline, days, recent } = history;
  const label = "近 14 天有 " + days + " 天写过「" + practice.label + "」";
  return (
    <>
      <div className={ui.meta}>
        <small>
          {date(Date.parse(dayOf(note)))} · {note.signal || note.kind}
        </small>
        {days > 0 && (
          <button
            className={ui.trace}
            aria-expanded={expanded}
            aria-label={label}
            aria-haspopup="dialog"
            onClick={() => {
              setExpanded(true);
              sheet.current?.showModal();
            }}
          >
            近 14 天
            <span aria-hidden="true">
              {timeline.map(({ day, marked }) => (
                <i key={day} data-marked={marked} />
              ))}
            </span>
            <ChevronDown size={14} />
          </button>
        )}
      </div>

      <dialog
        className={ui.history}
        ref={sheet}
        aria-label={practice.label + "相关记录"}
        onClose={() => setExpanded(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div>
          <div className={ui.sheetHead}>
            <div className={css.split}>
              <h2>{practice.label}</h2>
              <button
                className={ui.icon}
                aria-label="关闭相关记录"
                onClick={() => sheet.current?.close()}
              >
                <X size={18} />
              </button>
            </div>
            <small>近 14 天 · 有 {days} 天留下了记录</small>
          </div>
          {expanded &&
            recent.map((n) => {
              const day = dayOf(n);
              return (
                <div key={n.id} className={ui.memory}>
                  <small>
                    <time dateTime={day}>{day.slice(5).replace("-", ".")}</time>{" "}
                    · {n.signal || n.kind}
                  </small>
                  <Evidence text={n.body} />
                </div>
              );
            })}
        </div>
      </dialog>
    </>
  );
}

function Practice({
  archive,
  item,
  book,
  open,
  journal,
  clock,
}: {
  archive: () => void;
  item: Item;
  book: Book;
  open: (a: Article) => void;
  journal: Journal;
  clock: Date;
}) {
  const { note } = item;
  const [lens, pick] = useState(item.practice);
  const [more, setMore] = useState(false);
  const links = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (more) links.current?.scrollIntoView({ block: "start" });
  }, [more]);
  const [ask, toggle] = useState(false);
  const [plan, setPlan] = useState<{ value: string; rev: number } | null>(
    () => book.plans.current.get(note.id) ?? null,
  );
  function edit(next: typeof plan) {
    if (next) book.plans.current.set(note.id, next);
    else book.plans.current.delete(note.id);
    setPlan(next);
  }
  const guide = useMemo(() => suggestion(note, lens), [note, lens]);
  const history = useMemo(
    () => historyFor(book.state.notes, guide, clock),
    [book.state.notes, guide, clock],
  );
  const { experience } = history;
  const positive = note.signal === "做得好";
  const saved = note.hypothesis?.trim();
  const label = positive ? "复用方法" : "判断";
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
  const reviewing =
    (journal.box.letter?.id === note.id && !!journal.box.draft) ||
    !!journal.jot("review:" + note.id).draft.kind;
  const review = (
    <Review
      journal={journal}
      id={note.id}
      source={"回看 · " + lens.label}
      question={guide.review}
      label={saved ? "写下复盘" : "直接复盘"}
      className={css.primary + " " + ui.full}
      disabled={book.busy}
    />
  );
  return (
    <section>
      <TideHeading clock={clock}>
        {saved
          ? positive
            ? "再试一次，如何？"
            : "回看当时的判断。"
          : positive
            ? "这一步，值得留下。"
            : lens.heading}
      </TideHeading>
      <div className={ui.thread}>
        <div className={ui.origin}>
          <ReflectionDate key={lens.label} guide={guide} history={history} />
          <Evidence text={note.body} />
        </div>
        {(saved || experience) && (
          <div className={ui.past}>
            <small>
              {saved
                ? "当时写下的" + label
                : date(experience.time) + " · 你曾写下"}
            </small>
            <Evidence
              key={saved || experience.note.id}
              text={saved || experience.body}
            />
          </div>
        )}
      </div>
      <h3 className={ui.question}>{saved ? guide.review : guide.title}</h3>
      {plan ? (
        <div className={ui.editor}>
          <label>
            {label}
            <textarea
              autoFocus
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
              onClick={() => {
                if (
                  plan.value === (saved ?? "") ||
                  !plan.value.trim() ||
                  confirm("放弃未保存的文字？")
                )
                  edit(null);
              }}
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
      ) : saved || reviewing ? (
        review
      ) : (
        <button className={css.primary + " " + ui.full} onClick={start}>
          <Feather size={17} />
          {positive ? "写下复用方法" : "写下我的判断"}
        </button>
      )}
      <div className={ui.links} ref={links}>
        <button
          className={css.link}
          aria-expanded={more}
          onClick={() => setMore(!more)}
        >
          更多练习 <ChevronDown size={15} />
        </button>
        <button className={css.link} onClick={archive}>
          查看其他思考 <ArrowRight size={16} />
        </button>
      </div>
      <div hidden={!more} className={ui.morePanel}>
        <div className={ui.tools}>
          <CoachPicker
            variant="lens"
            name="切换练习视角"
            title={lens.label}
            disabled={!!plan || ask || reviewing}
            value={lens.label}
            options={practices.map(({ label }) => ({ value: label, label }))}
            onChange={(value) =>
              pick(practices.find((p) => p.label === value)!)
            }
          />

          {saved ? (
            <button
              className={css.link}
              disabled={!!plan || reviewing}
              onClick={start}
            >
              修改{label}
              <ArrowRight size={15} />
            </button>
          ) : (
            !plan && !reviewing && review
          )}
        </div>
        <p className={css.muted}>{guide.action}</p>
        {saved && experience && (
          <div className={ui.past}>
            <small>{date(experience.time)} · 你曾写下</small>
            <Evidence text={experience.body} />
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

        <small className={ui.tip}>
          视角由本机根据记录匹配。AI 只在确认后接收预览文字。
        </small>
      </div>
    </section>
  );
}

export type GrowthView = {
  memory?: boolean;
  trail?: boolean;
  assistant?: boolean;
  id?: string;
  archive?: boolean;
  day?: string;
  importing?: boolean;
};
type CoachProps = {
  returnToLetter: () => void;
  journal: Journal;
  book: Book;
  daily: Growth;
  clock: Date;
  open: (a: Article) => void;
  record: RecordNote;
  focus: ReturnType<typeof dailyFocus>;
  view: GrowthView;
  change: (view: GrowthView) => void;
  children: ReactNode;
};

function Archive({ book, focus, clock, view, change, children }: CoachProps) {
  const { notes } = book.state;
  const { prompts } = focus;
  const reviews = linkedReviews(notes.filter((n) => !n.public));
  const imported = notes.filter((n) => n.signal && !n.public);
  const days = [...new Set(imported.map(dayOf))].sort().reverse();
  const current = view.day && days.includes(view.day) ? view.day : days[0];
  const today = imported.filter((n) => dayOf(n) === current);
  const active = prompts.find((p) => p.note.id === view.id) ?? focus.active;
  function changeDay(day: string) {
    change({ ...view, day });
  }
  return (
    <div className={css.stack}>
      <div className={css.split}>
        <button
          className={css.link}
          onClick={() => change({ ...view, archive: false })}
        >
          <ArrowLeft size={16} />
          返回成长
        </button>
        <button
          className={ui.icon}
          aria-label="刷新书房"
          onClick={book.refresh}
        >
          <RefreshCw size={17} />
        </button>
      </div>
      {today.length > 0 && (
        <div className={ui.daily}>
          <div className={css.split}>
            <strong>每日回顾</strong>
            <CoachPicker
              variant="date"
              name="回顾日期"
              title={current === beijingDay(clock) ? "今天" : current}
              value={current}
              options={days.map((day) => ({
                value: day,
                label: day.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, "$1年$2月$3日"),
              }))}
              onChange={changeDay}
            />
          </div>
          {signals.flatMap((s) =>
            today
              .filter((n) => n.signal === s)
              .map((n) =>
                focus.openIds.has(n.id) ? (
                  <button
                    className={ui.signal}
                    key={n.id}
                    aria-pressed={active?.note.id === n.id}
                    onClick={() => change({ id: n.id, day: current })}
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

      <div className={css.split}>
        <h2>我的思考</h2>
        {(prompts.length > 1 || (!active && prompts.length === 1)) && (
          <CoachPicker
            variant="record"
            name="选择教练记录"
            title="换一条"
            value={active?.note.id ?? ""}
            options={prompts.map(({ note }) => ({
              value: note.id,
              label:
                note.body.slice(0, 32) + (note.body.length > 32 ? "…" : ""),
              detail: date(note.time) + " · " + (note.signal || note.kind),
            }))}
            onChange={(value) => {
              const note = prompts.find((p) => p.note.id === value)?.note;
              if (note)
                change({
                  id: note.id,
                  day: note.signal ? dayOf(note) : current,
                });
            }}
          />
        )}
      </div>
      {children}
    </div>
  );
}

export function GrowthCoach(props: CoachProps) {
  const { book, clock, open, record, focus, view, change } = props;
  const { completed, prompts } = focus;
  const active = prompts.find((p) => p.note.id === view.id) ?? focus.active;
  function archive() {
    change({ ...view, archive: true });
  }
  if (view.memory)
    return (
      <MemoryCenter
        refresh={book.refresh}
        back={() => change({ ...view, memory: false })}
      />
    );
  if (view.importing)
    return (
      <ImportReflections
        book={book}
        close={(d) =>
          change(d ? { archive: true, day: d } : { ...view, importing: false })
        }
      />
    );
  if (view.archive) return <Archive {...props} />;
  if (view.assistant)
    return (
      <PocketAssistant
        book={book}
        daily={props.daily}
        back={() => change({ ...view, assistant: false })}
        journal={props.journal}
        questionDraft={{
          value: props.journal.jot("ask:main").draft.body,
          edit: (body) => props.journal.jot("ask:main").set({ body }),
        }}
      />
    );
  return (
    <div className={ui.journal}>
      <div className={css.split}>
        <h1>成长</h1>
        <button
          className={css.link}
          onClick={() => change({ ...view, memory: true })}
        >
          记忆中心
        </button>
        <button
          className={css.link}
          onClick={() => change({ ...view, importing: true })}
        >
          <Import size={15} />
          导入日总结
        </button>
      </div>
      <div className={ui.sections} role="group" aria-label="成长内容">
        <button
          aria-pressed={!view.trail}
          onClick={() => change({ ...view, trail: false })}
        >
          当下练习
        </button>
        <button
          aria-pressed={!!view.trail}
          onClick={() => change({ ...view, trail: true })}
        >
          判断足迹
        </button>
        <button onClick={archive}>我的思考</button>
      </div>
      {view.trail ? (
        <div className={css.stack}>
          <Trail
            returnToLetter={props.returnToLetter}
            notes={book.state.notes}
            clock={clock}
            growth={props.daily.view}
          />
          {props.daily.view?.enabled && (
            <GrowthRecaps view={props.daily.view} />
          )}
        </div>
      ) : (
        <>
          <AssistantLink
            notes={book.state.notes}
            open={() => change({ ...view, assistant: true })}
          />
          {props.daily.view?.enabled && !view.id ? (
            <>
              <DailyAction
                growth={props.daily}
                {...{ book, box: props.journal.box, archive, open }}
              />
            </>
          ) : active ? (
            <Practice
              key={active.note.id}
              item={active}
              {...{ book, clock, open, journal: props.journal, archive }}
            />
          ) : (
            <section>
              <TideHeading clock={clock}>
                {completed ? "今天，先到这里。" : "今天，有什么想法？"}
              </TideHeading>
              {completed ? (
                <div className={ui.past}>
                  <small>今天的复盘</small>
                  <Evidence text={completed.body} />
                </div>
              ) : (
                <>
                  <p className={ui.intro}>
                    记下一件卡住你的事，或是一次做得不错的尝试。也可以从飞象导入今天的记录。
                  </p>
                  <button
                    className={css.primary + " " + ui.full}
                    onClick={() => record("问题")}
                  >
                    <Feather size={16} />
                    记一个问题
                  </button>
                </>
              )}
              <div className={ui.links}>
                {!completed && (
                  <button className={css.link} onClick={() => record("节奏")}>
                    记一次沟通
                  </button>
                )}
                <button className={css.link} onClick={archive}>
                  查看其他思考 <ArrowRight size={16} />
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
