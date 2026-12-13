"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Bookmark,
  Check,
  ChevronRight,
  Compass,
  Feather,
  Leaf,
  LockKeyhole,
  Mountain,
  PenLine,
  RefreshCw,
  Search,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import {
  articles,
  courses,
  paces,
  verses,
  type Article,
} from "../../../lib/content";
import { dailyPlan } from "../../../lib/daily";
import { dailyFocus } from "../../../lib/coach";
import { kinds, type Capture } from "../../../lib/pocket";
import type { Note, State } from "../../../lib/state";
import { useBook, type Book } from "./use-book";
import { useGrowth } from "../../use-growth";
import { TodayLink } from "./daily-action";
import { DueFollowups } from "../../assistant-followups";
import { GrowthCoach, type GrowthView } from "./coach";
import { Emblem } from "./emblem";
import { JournalDate } from "./journal-date";
import { Voyage } from "./voyage";
import { Voice } from "./voice";
import { Login, Profile } from "./profile";
import css from "../mobile.module.css";

const tabs = [
  ["/app", "今日", Sun],
  ["/app/explore", "探索", Compass],
  ["/app/capture", "快记", PenLine],
  ["/app/growth", "成长", Leaf],
  ["/app/profile", "我的", UserRound],
] as const;
const icons = [Feather, BookOpen, Mountain];
const stamp = (time: number) =>
  new Date(time).toLocaleString("zh-CN", {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const blank = {
  kind: "随想",
  body: "",
  source: "随身快记",
  question: "",
  followUpId: undefined as string | undefined,
};
function Stories({
  list,
  open,
  book,
}: {
  list: Article[];
  open: (a: Article) => void;
  book: Book;
}) {
  return (
    <section className={css.stories}>
      {list.map((a, i) => (
        <button key={a.title + i} className={css.story} onClick={() => open(a)}>
          <Emblem img={a.img} />
          <span className={css.storyBody}>
            <span className={css.storyMeta}>
              <span className={css.tagBadge}>{a.tag}</span>
              <span>
                {book.state.read.includes(a.title)
                  ? "已读"
                  : Math.max(1, Math.ceil(a.body.join("").length / 240)) +
                    " min"}
              </span>
            </span>
            <strong>{a.title}</strong>
          </span>
          {book.state.stars.includes(a.title) ? (
            <Bookmark
              size={16}
              fill="currentColor"
              className={css.storyArrowActive}
            />
          ) : (
            <ChevronRight size={16} className={css.storyArrow} />
          )}
        </button>
      ))}
    </section>
  );
}
function Explore({ open, book }: { open: (a: Article) => void; book: Book }) {
  const [query, search] = useState("");
  const [tag, choose] = useState("全部");
  const library = (book.state.library ?? []).map((a) => ({ ...a, img: 3 }));
  const list = [...library, ...articles].filter(
    (a) =>
      (tag === "全部" ||
        tag === a.tag ||
        (tag === "收藏" && book.state.stars.includes(a.title)) ||
        (tag === "藏书" && "id" in a)) &&
      [a.title, a.tag, ...a.body]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <div className={css.stack}>
      <label className={css.search}>
        <Search size={18} />
        <input
          type="search"
          placeholder="搜索短读与藏书"
          aria-label="搜索短读与藏书"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className={css.chips}>
        {[
          "全部",
          ...(book.auth.mode === "ready" ? ["收藏", "藏书"] : []),
          ...new Set(articles.map((a) => a.tag)),
        ].map((t) => (
          <button key={t} aria-pressed={tag === t} onClick={() => choose(t)}>
            {t}
          </button>
        ))}
      </div>
      {list.length ? (
        <Stories {...{ list, open, book }} />
      ) : (
        <p className={css.muted}>暂无内容。换个分类或关键词试试。</p>
      )}
    </div>
  );
}
function CapturePage({
  draft,
  set,
  book,
  finish,
}: {
  draft: typeof blank;
  set: (draft: typeof blank) => void;
  book: Book;
  finish: (note: Capture) => void;
}) {
  const sending = useRef(false);
  const [listening, listen] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const original =
    draft.kind === "复盘" &&
    book.state.notes.find((n) => n.id === draft.followUpId);
  const daily =
    draft.followUpId?.startsWith("growth:") &&
    ["复盘", "随想"].includes(draft.kind);
  async function save() {
    if (listening || sending.current || !draft.body.trim()) return;
    sending.current = true;
    const note: Capture = {
      kind: draft.kind,
      source: draft.source,
      followUpId: draft.kind === "复盘" || daily ? draft.followUpId : undefined,
      body: draft.body.trim(),
      id: crypto.randomUUID(),
      time: Date.now(),
    };
    try {
      if (await book.capture(note)) {
        set(blank);
        finish(note);
      }
    } finally {
      sending.current = false;
    }
  }
  return (
    <div className={css.stack}>
      <div className={css.chips}>
        {kinds.map((k) => (
          <button
            key={k}
            disabled={listening || book.busy}
            aria-pressed={draft.kind === k}
            onClick={() => set({ ...draft, kind: k })}
          >
            {k}
          </button>
        ))}
      </div>
      {original && (
        <section className={css.card}>
          <small>原记录 · {original.signal || original.kind}</small>
          <p>{original.body}</p>
          {original.hypothesis && <p>当时的思路 · {original.hypothesis}</p>}
          <b>{draft.question}</b>
        </section>
      )}
      {daily && (
        <section className={css.card}>
          <small>
            {draft.kind === "复盘" ? "回看行动与验证标准" : "知行目前的判断"}
          </small>
          <p>{draft.question}</p>
        </section>
      )}
      <section className={css.paper}>
        {draft.source !== blank.source && (
          <div className={css.paperSource}>
            <small>来自 · {draft.source}</small>
            <button
              aria-label="取消关联"
              onClick={() =>
                set({ ...draft, source: blank.source, followUpId: undefined })
              }
            >
              <X size={16} />
            </button>
          </div>
        )}
        <textarea
          aria-label="快记内容"
          ref={field}
          value={draft.body}
          onChange={(e) => set({ ...draft, body: e.target.value })}
          disabled={book.busy}
          maxLength={12000}
          rows={7}
          placeholder={
            daily && draft.kind === "随想"
              ? "哪里理解错了？还需要补充什么细节？"
              : draft.kind === "问题"
                ? "今天，什么问题值得再想一次？"
                : draft.kind === "节奏"
                  ? "当时发生了什么？我在担心什么？"
                  : draft.kind === "复盘"
                    ? "试过以后，有什么改变？"
                    : "此刻，想记下什么？"
          }
        />
        <div className={css.paperMeta}>
          <small>
            <LockKeyhole size={12} /> 仅自己可见
          </small>
          <small>{draft.body.length} 字</small>
        </div>
      </section>
      <Voice
        disabled={book.busy}
        listening={listening}
        set={listen}
        append={(text) => {
          set({
            ...draft,
            body: ((field.current?.value ?? draft.body) + text).slice(0, 12000),
          });
        }}
      />
      <button
        className={css.primary}
        disabled={!draft.body.trim() || book.busy || listening}
        onClick={save}
      >
        {book.busy ? "保存中…" : book.offline ? "暂存到本机" : "保存快记"}
        <ArrowRight size={17} />
      </button>
      {book.queue.length > 0 && (
        <section className={css.card}>
          <h2>待同步 · {book.queue.length}</h2>
          {book.queue.map((entry) => (
            <div key={entry.id} className={css.row}>
              <small>{stamp(entry.time)}</small>
              <p>{entry.body}</p>
              <div className={css.split}>
                <button className={css.link} onClick={() => book.send([entry])}>
                  同步到书房
                </button>
                <button
                  className={css.link}
                  onClick={() => {
                    if (confirm("移除后无法找回这条本机快记，确认移除？"))
                      void book.remove(entry.id);
                  }}
                >
                  移除
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function greeting(clock: Date) {
  const hour = clock.getHours();
  if (hour < 6) return "夜深了";
  if (hour < 11) return "早上好";
  if (hour < 14) return "中午好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

function readingFor(
  s: State,
  clock: Date,
  guestPace: number | null,
  rotation: number,
) {
  const plan = dailyPlan(s, clock);
  const pace = guestPace ?? plan.pace;
  const selected = articles.filter((a) =>
    pace === 0
      ? [2, 3].includes(a.img) || a.tag === "世界探索"
      : pace === 1 || ["酒店商业", "AI 前沿", "社会经济"].includes(a.tag),
  );
  const index = Math.floor(Date.parse(plan.day) / 86400000) + rotation;
  return {
    ...plan,
    pace,
    verse: verses[clock.getDay()],
    pick: selected[index % selected.length],
  };
}

export function Pocket() {
  const path = usePathname();
  const tab = Math.max(
    0,
    tabs.findIndex((t) => t[0] === path),
  );
  const book = useBook();
  const { auth, state: s, mutate } = book;
  const ready = auth.mode === "ready";
  const daily = useGrowth(
    ready && (tab === 0 || tab === 3),
    s.rev + ":" + (s.inboxCursor || ""),
    true,
    tab === 3,
  );
  const checking = auth.mode === "loading";
  const [clock, tick] = useState<Date | null>(null);
  const [draft, set] = useState(blank);
  const [story, read] = useState<Article | null>(null);
  const [growth, setGrowth] = useState<GrowthView>({});
  const [filter, filterBy] = useState("全部");
  const [reading, setReading] = useState(false);
  const [rotation, rotate] = useState(0);
  const [guestPace, choose] = useState<number | null>(null);
  const [depth, setDepth] = useState(12);
  const focus = useMemo(
    () =>
      ready && clock && (tab === 3 || (tab === 0 && reading))
        ? dailyFocus(s.notes, clock)
        : null,
    [ready, clock, tab, reading, s.notes],
  );
  useEffect(() => {
    tick(new Date());
    const timer = setInterval(() => tick(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!ready) {
      set(blank);
      setGrowth({});
      read(null);
    }
  }, [ready]);
  useEffect(() => {
    read(null);
    window.scrollTo(0, 0);
  }, [path]);
  useEffect(() => {
    if (!draft.body) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft.body]);
  function go(index: number, view: GrowthView = {}) {
    if (index === 3) setGrowth(view);
    read(null);
    if (path !== tabs[index][0])
      window.history.pushState(null, "", tabs[index][0]);
    window.scrollTo(0, 0);
  }
  function record(
    kind = "随想",
    source = blank.source,
    followUpId?: string,
    question = "",
  ) {
    if (!draft.body.trim())
      set({ ...blank, kind, source, followUpId, question });
    else book.say("先接着写上次的草稿，原有来源已保留。");
    go(2);
  }
  function open(a: Article) {
    read(a);
    window.scrollTo(0, 0);
    if (ready && !s.read.includes(a.title))
      void mutate({ action: "read", title: a.title, value: true });
  }
  const day = clock?.toLocaleDateString("sv-SE");
  const today =
    reading && tab === 0 && clock
      ? readingFor(s, clock, ready ? null : guestPace, rotation)
      : null;
  const starred = story && s.stars.includes(story.title);
  const visible = s.notes.filter((n) => filter === "全部" || n.kind === filter);
  const storyNotes = story
    ? s.notes.filter((n) => n.source === story.title)
    : [];
  return (
    <>
      {story ? (
        <div key={story.title} className={css.view}>
          <div className={css.readerBar}>
            <button className={css.readerBtn} onClick={() => read(null)}>
              <ArrowLeft size={16} />
              返回
            </button>
            {ready && (
              <button
                className={css.readerBtn}
                disabled={book.busy}
                aria-pressed={!!starred}
                onClick={() =>
                  mutate(
                    { action: "star", title: story.title, value: !starred },
                    starred ? "已取消收藏" : "已收藏",
                  )
                }
              >
                <Bookmark fill={starred ? "currentColor" : "none"} size={15} />
                {starred ? "已收藏" : "收藏"}
              </button>
            )}
          </div>
          <div className={css.reader}>
            <span className={css.tagBadge}>{story.tag}</span>
            <h1>{story.title}</h1>
            {story.body.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            <div className={css.quote}>
              <span className={css.quoteLabel}>思考提示</span>
              {story.ask}
            </div>
            <button
              className={css.primary}
              onClick={() => record("问题", story.title)}
            >
              <PenLine size={16} />
              写下思考
            </button>
            {storyNotes.length > 0 && (
              <div className={`${css.notesCard} ${css.readerNotes}`}>
                {storyNotes.map((n) => (
                  <Entry note={n} key={n.id} />
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div key={tab} className={css.view}>
          {tab === 0 ? (
            <section className={css.hero}>
              <div className={css.split}>
                <h1 className={css.brand}>
                  <span className={css.brandMark} aria-hidden="true">
                    <Mountain size={14} strokeWidth={2.1} />
                  </span>
                  知行
                </h1>
                <button className={css.heroPill} onClick={() => go(4)}>
                  {checking ? "书房" : ready ? "我的书房" : "登录书房"}{" "}
                  <ChevronRight size={14} />
                </button>
              </div>
              <div className={css.todayLine}>
                {clock ? <JournalDate clock={clock} /> : <span />}
                <div className={css.modes} role="group" aria-label="今日内容">
                  <button
                    aria-pressed={!reading}
                    onClick={() => setReading(false)}
                  >
                    夜航
                  </button>
                  <button
                    aria-pressed={reading}
                    onClick={() => setReading(true)}
                  >
                    阅读
                  </button>
                </div>
              </div>
            </section>
          ) : tab === 3 && ready ? null : (
            <div className={css.head}>
              <h1>{["今日", "探索", "随手记", "成长", "我的"][tab]}</h1>
              <button
                aria-label="刷新书房"
                className={css.headAction}
                onClick={book.refresh}
              >
                <RefreshCw size={16} />
              </button>
            </div>
          )}
          <div className={css.content}>
            {book.offline && (
              <button className={css.warning} onClick={book.refresh}>
                <span>连接中断 · 点此重试</span>
                <RefreshCw size={14} />
              </button>
            )}
            {!!book.queue.length && tab !== 2 && ready && (
              <button className={css.warning} onClick={() => go(2)}>
                <span>{book.queue.length} 条快记待同步</span>
                <ChevronRight size={15} />
              </button>
            )}
            {tab === 0 && (
              <div className={css.stack}>
                {ready && <TodayLink growth={daily} go={() => go(3)} />}
                {ready && clock && (
                  <DueFollowups
                    notes={s.notes}
                    now={clock}
                    open={() => go(3, { assistant: true })}
                  />
                )}
                <div
                  className={
                    reading ? css.welcome : `${css.welcome} ${css.illustrated}`
                  }
                >
                  <span className={css.salutation}>
                    {clock && greeting(clock)}
                    {ready && s.name ? "，" + s.name : ""}
                  </span>
                  <div hidden={reading}>
                    <Voyage day={day} open={open} />
                  </div>
                </div>
                {today && (
                  <>
                    <div className={css.paces}>
                      {paces.map((p, i) => {
                        const Icon = icons[i];
                        return (
                          <button
                            key={p}
                            disabled={checking || book.busy}
                            aria-pressed={today.pace === i}
                            onClick={() => {
                              rotate(0);
                              if (ready)
                                void mutate({
                                  action: "pace",
                                  day: today.day,
                                  pace: i,
                                });
                              else choose(i);
                            }}
                          >
                            <Icon size={15} />
                            {p}
                          </button>
                        );
                      })}
                    </div>
                    <div className={css.sectionHead}>
                      <h2>今日短读</h2>
                      <button
                        className={css.link}
                        onClick={() => rotate(rotation + 1)}
                      >
                        <RefreshCw size={13} />
                        换一篇
                      </button>
                    </div>
                    <button
                      className={css.feature}
                      onClick={() => open(today.pick)}
                    >
                      <span className={css.featureBody}>
                        <span className={css.featureMeta}>
                          <span className={css.tagBadge}>{today.pick.tag}</span>
                          <span>
                            {Math.max(
                              1,
                              Math.ceil(today.pick.body.join("").length / 240),
                            )}{" "}
                            min
                          </span>
                        </span>
                        <strong>{today.pick.title}</strong>
                        <span className={css.featureDesc}>
                          {today.pick.desc}
                        </span>
                      </span>
                      <Emblem img={today.pick.img} size="feature" />
                    </button>
                    <div className={css.verseBox}>
                      <p>{today.verse[0].replace("，", "，\n")}</p>
                      <small>— {today.verse[1]}</small>
                    </div>
                    {ready &&
                      !daily.view?.enabled &&
                      today.pace === 2 &&
                      focus?.active && (
                        <button className={css.prompt} onClick={() => go(3)}>
                          <span className={css.promptIcon} aria-hidden="true">
                            <Leaf size={18} />
                          </span>
                          <span>
                            <span className={css.promptTitle}>成长教练</span>
                            <small>
                              {focus.active.note.hypothesis
                                ? focus.active.review
                                : focus.active.title}
                            </small>
                          </span>
                          <ChevronRight size={16} className={css.storyArrow} />
                        </button>
                      )}
                    {ready && today.pace > 0 && (
                      <details className={css.card}>
                        <summary>
                          今日研习 ·{" "}
                          {today.completed ? "已完成" : today.minutes + " 分钟"}
                        </summary>
                        <div className={css.split}>
                          <small>学习方向</small>
                          <select
                            aria-label="学习方向"
                            disabled={book.busy}
                            value={today.course}
                            onChange={(e) =>
                              mutate({
                                action: "course",
                                day: today.day,
                                course: Number(e.target.value),
                              })
                            }
                          >
                            {courses.map(([name], i) => (
                              <option key={name} value={i}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <h2>{today.title}</h2>
                        <p>{courses[today.course][2 + today.lesson * 2]}</p>
                        {today.pace === 2 && (
                          <div className={css.quote}>
                            再换一个情境试试。两次结果有什么差别？
                          </div>
                        )}
                        <div className={css.split}>
                          <button
                            className={css.link}
                            onClick={() => record("复盘", today.source)}
                          >
                            写下复盘
                          </button>
                          <button
                            className={css.link}
                            disabled={today.completed || book.busy}
                            onClick={() =>
                              mutate(
                                {
                                  action: "done",
                                  day: today.day,
                                  course: today.course,
                                  lesson: today.lesson,
                                },
                                "练习已完成",
                              )
                            }
                          >
                            <Check size={16} />
                            {today.completed ? "已完成" : "完成练习"}
                          </button>
                        </div>
                      </details>
                    )}
                    <div className={css.split}>
                      <button className={css.link} onClick={() => go(1)}>
                        更多短读 <ChevronRight size={14} />
                      </button>
                      {ready && s.notes.length > 0 ? (
                        <button
                          className={css.link}
                          onClick={() => go(3, { archive: true })}
                        >
                          最近思考 <ChevronRight size={14} />
                        </button>
                      ) : (
                        <button className={css.link} onClick={() => go(2)}>
                          {ready || checking ? "随手记" : "登录书房"}{" "}
                          <ChevronRight size={14} />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
            {tab === 1 && <Explore {...{ open, book }} />}
            {tab >= 2 && checking && (
              <p className={css.muted} role="status">
                正在连接书房…
              </p>
            )}
            {(tab === 2 || tab === 3) && !checking && !ready && (
              <Login book={book} />
            )}
            {ready && tab === 2 && (
              <CapturePage
                book={book}
                draft={draft}
                set={set}
                finish={(note) => {
                  filterBy("全部");
                  go(
                    3,
                    note.followUpId?.startsWith("agent:")
                      ? { assistant: true }
                      : note.followUpId
                        ? {}
                        : ["问题", "观点", "节奏"].includes(note.kind)
                          ? { id: note.id }
                          : { archive: true },
                  );
                }}
              />
            )}
            {ready && tab === 3 && clock && focus && (
              <GrowthCoach
                {...{ book, clock, open, record, focus, daily }}
                view={growth}
                change={(v) => go(3, v)}
              >
                <div className={css.stack}>
                  <div className={css.chips}>
                    {["全部", ...kinds].map((k) => (
                      <button
                        key={k}
                        aria-pressed={k === filter}
                        onClick={() => {
                          filterBy(k);
                          setDepth(12);
                        }}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                  {visible.length > 0 ? (
                    <div className={css.notesCard}>
                      {visible.slice(0, depth).map((n) => (
                        <Entry
                          key={n.id}
                          note={n}
                          onThink={
                            focus.openIds.has(n.id)
                              ? () =>
                                  go(3, { ...growth, id: n.id, archive: false })
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  ) : (
                    <p className={css.muted}>还没有这类记录。</p>
                  )}
                  {visible.length > depth && (
                    <button
                      className={css.link}
                      onClick={() => setDepth(depth + 12)}
                    >
                      更早的记录
                    </button>
                  )}
                </div>
              </GrowthCoach>
            )}
            {tab === 4 && !checking && <Profile book={book} />}
          </div>
        </div>
      )}
      <div role="navigation" aria-label="随身书房" className={css.dock}>
        {tabs.map(([p, label, Icon], i) => (
          <button
            key={p}
            aria-current={tab === i ? "page" : undefined}
            onClick={() => go(i)}
          >
            <span>
              <Icon size={19} />
            </span>
            {label}
          </button>
        ))}
      </div>
      {book.notice && (
        <div className={css.notice} role="status">
          {book.notice}
        </div>
      )}
    </>
  );
}

function Entry({ note: n, onThink }: { note: Note; onThink?: () => void }) {
  return (
    <details className={css.entry}>
      <summary>
        <small>
          {n.signal || n.kind}　·　{stamp(n.time)}　{n.public ? "已公开" : ""}
        </small>
        <strong>{n.title || n.body.slice(0, 52)}</strong>
      </summary>
      <p>{n.body}</p>
      {n.hypothesis && <p>假设 · {n.hypothesis}</p>}
      {n.outcome && <p>复盘 · {n.outcome}</p>}
      {n.takeaway && <p>定见 · {n.takeaway}</p>}
      {n.source && <small>来自 · {n.source}</small>}
      {onThink && (
        <div>
          <button className={css.link} onClick={onThink}>
            和教练一起想 <ArrowRight size={15} />
          </button>
        </div>
      )}
    </details>
  );
}
