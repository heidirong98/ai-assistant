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
  Moon,
  PenLine,
  RefreshCw,
  Sparkles,
  Sun,
  UserRound,
} from "lucide-react";
import {
  articles,
  courses,
  paces,
  verses,
  type Article,
} from "../../../lib/content";
import { noteArticle, excerpt } from "../../../lib/discussion";
import { dailyPlan } from "../../../lib/daily";
import { dailyFocus } from "../../../lib/coach";
import { kinds, type Capture } from "../../../lib/pocket";
import { linkedReviews, type Note, type State } from "../../../lib/state";
import { useBook, type Book } from "./use-book";
import {
  Find,
  Filters,
  matchesNote,
  contains,
  inNoteState,
  inReadingState,
} from "../../find";
import { useReadingPanels } from "./use-reading-panels";
import { useGrowth } from "../../use-growth";
import { Postcard, letterQuestion } from "../../letter";
import { useMailbox } from "../../use-mailbox";
import { useDraftWarning } from "../../use-draft-warning";
import { Classify, Jot, useJots } from "../../jot";
import { guessKind, type Letter } from "../../../lib/letter";
import { PocketAssistant } from "./pocket-assistant";
import { DueFollowups } from "../../assistant-followups";
import { GrowthCoach, type GrowthView } from "./coach";
import { ReadingBody, TranslatedPage } from "../../reading-translation";
import { Cover } from "../../cover";
import {
  Credit,
  FeedStatus,
  ReadingTabs,
  Original,
  ReaderSource,
  CompareReading,
  ReadingAngle,
  Reason,
  useReadings,
} from "../../readings";
import type { Reading } from "../../../lib/reading-catalog";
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
  kind: undefined as string | undefined,
  body: "",
  source: "随身快记",
};
function Stories({
  list,
  open,
  book,
}: {
  list: Reading[];
  open: (a: Article) => void;
  book: Book;
}) {
  return (
    <section className={css.stories}>
      {list.map((a, i) => (
        <button key={a.title + i} className={css.story} onClick={() => open(a)}>
          <Cover
            article={a}
            className={css.emblem}
            fallback={<Emblem img={a.img} />}
          />
          <span className={css.storyBody}>
            <span className={css.storyMeta}>
              <span className={css.tagBadge}>{a.tag}</span>
              <span>
                {book.state.read.includes(a.title)
                  ? "已读"
                  : a.origin
                    ? a.origin.kind
                    : Math.max(1, Math.ceil(a.body.join("").length / 240)) +
                      " min"}
              </span>
            </span>
            <strong>{a.zh?.title ?? a.title}</strong>
            {a.origin && <Credit article={a} />}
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
function Explore({
  all,
  open,
  book,
  query,
  search,
  tag,
  choose,
  status,
  select,
}: {
  open: (a: Article) => void;
  book: Book;
  query: string;
  search: (q: string) => void;
  tag: string;
  choose: (t: string) => void;
  status: string;
  select: (status: string) => void;
  all: Reading[];
}) {
  const list = all.filter(
    (a) =>
      (tag === "全部" || a.tag === tag) &&
      inReadingState(
        status,
        a.title,
        book.state.read,
        book.state.stars,
        !!a.customId,
      ) &&
      contains(
        query,
        a.title,
        a.tag,
        a.desc,
        a.ask,
        a.origin?.site,
        a.zh?.title,
        a.zh?.summary,
        ...a.body,
      ),
  );
  return (
    <div className={css.stack}>
      <Find
        label="搜索短读与藏书"
        value={query}
        edit={search}
        count={list.length}
      />
      <Filters
        reading
        guest={book.auth.mode !== "ready"}
        status={status}
        select={select}
        categories={[...new Set(all.map((a) => a.tag))]}
        category={tag}
        choose={choose}
      />
      {list.length ? (
        <Stories {...{ list, open, book }} />
      ) : (
        <div className={css.card}>
          <p className={css.muted}>
            {!query && status === "私人藏书" && !book.state.library?.length
              ? "在电脑端的「感知」里收入藏书，就可以在这里读了。"
              : "没有找到匹配的文章。"}
          </p>
          <button
            className={css.link}
            onClick={() => {
              search("");
              choose("全部");
              select("全部");
            }}
          >
            查看全部文章
          </button>
        </div>
      )}
    </div>
  );
}
function CapturePage({
  draft,
  set,
  book,
  finish,
  learn,
  chat,
}: {
  learn: (note: Capture) => void;
  chat: (note: Capture) => void;
  draft: typeof blank;
  set: (draft: typeof blank) => void;
  book: Book;
  finish: (note: Capture) => void;
}) {
  const sending = useRef(false);
  const [receipt, saveReceipt] = useState<Capture>();
  const [unfold, expand] = useState(false);
  const [listening, listen] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const kind = draft.kind || guessKind(draft.body);
  async function save() {
    if (listening || sending.current || !draft.body.trim()) return;
    sending.current = true;
    const note: Capture = {
      kind,
      source: draft.source,
      body: draft.body.trim(),
      id: crypto.randomUUID(),
      time: Date.now(),
    };
    try {
      const saved = await book.capture(note);
      if (saved) {
        saveReceipt(saved === true ? note : undefined);
        expand(false);
        set(blank);
        finish(note);
      }
    } finally {
      sending.current = false;
    }
  }
  return (
    <div className={css.stack}>
      <section className={css.paper}>
        <textarea
          aria-label="快记内容"
          ref={field}
          value={draft.body}
          onChange={(e) => {
            saveReceipt(undefined);
            set({ ...draft, body: e.target.value });
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              (e.metaKey || e.ctrlKey) &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              void save();
            }
          }}
          disabled={book.busy}
          maxLength={12000}
          rows={5}
          placeholder={
            draft.kind === "问题"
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
      <Classify
        body={draft.body}
        kind={draft.kind}
        select={(kind) => set({ ...draft, kind })}
        disabled={listening || book.busy}
        notes={book.state.notes}
      />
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
      {receipt && !draft.body && (
        <div className={css.receipt} role="status">
          <div className={css.split}>
            <span>
              <Check size={15} />
              已存为私密{receipt.kind}
            </span>
            <button
              aria-expanded={unfold}
              onClick={() => expand(!unfold)}
              className={css.link}
            >
              {unfold ? "收起" : "查看刚才的思考"} <ChevronRight size={15} />
            </button>
          </div>
          {unfold && <p>{receipt.body}</p>}
          <button className={css.link} onClick={() => chat(receipt)}>
            讨论这条思考
          </button>
          <button className={css.link} onClick={() => learn(receipt)}>
            按主题学习
          </button>
        </div>
      )}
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

function readingFor(s: State, clock: Date, guestPace: number | null) {
  const plan = dailyPlan(s, clock);
  const pace = guestPace ?? plan.pace;
  return {
    ...plan,
    pace,
    verse: verses[clock.getDay()],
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
    ready,
    s.rev + ":" + (s.inboxCursor || ""),
    true,
    tab === 3,
    tab !== 0 && tab !== 3,
  );
  const checking = auth.mode === "loading";
  const [clock, tick] = useState<Date | null>(null);
  const [draft, set] = useState(blank);
  const { story, discussion, read, discuss, back, leave } = useReadingPanels(
    path,
    ready,
  );
  const [growth, setGrowth] = useState<GrowthView>({});
  const [filter, filterBy] = useState("全部");
  const [archiveQuery, findNotes] = useState("");
  const [section, switchTo] = useState("来信");
  const reading = section === "阅读";
  const [query, search] = useState("");
  const [tag, chooseTag] = useState("全部");
  const [readingState, setReadingState] = useState("全部");
  const [noteState, setNoteState] = useState("全部");
  const jot = useJots(ready);
  const box = useMailbox({
    notes: s.notes,
    now: clock,
    pace: s.pace,
    ready,
    entry: daily.view?.enabled ? daily.view.today : undefined,
    pending: book.queue,
    submit: book.capture,
  });
  const journal = {
    box,
    jot,
    offline: book.offline,
    pending: book.queue,
    submit: book.capture,
  };
  const [typing, keyboard] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () => {
      const target = document.activeElement;
      const open =
        innerHeight - viewport.height > 130 &&
        (target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement);
      keyboard(open);
      if (
        open &&
        target.getBoundingClientRect().bottom >
          viewport.offsetTop + viewport.height
      )
        target.scrollIntoView({ block: "center" });
    };
    viewport.addEventListener("resize", resize);
    document.addEventListener("focusout", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      document.removeEventListener("focusout", resize);
    };
  }, []);
  const [guestPace, choose] = useState<number | null>(null);
  const readings = useReadings(
    s,
    clock,
    ready,
    box.tutor.session,
    ready ? null : guestPace,
    1,
  );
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
      switchTo("来信");
      search("");
      chooseTag("全部");
      findNotes("");
      filterBy("全部");
      setReadingState("全部");
      setNoteState("全部");
    }
  }, [ready]);
  useDraftWarning(!!draft.body.trim());
  function go(index: number, view: GrowthView = {}) {
    if (index === 3) setGrowth(view);
    leave();
    if (index === 0 && tab === 0) switchTo("来信");
    if (path !== tabs[index][0])
      window.history.pushState(null, "", tabs[index][0]);
    window.scrollTo(0, 0);
  }
  function learn(note: Note) {
    if (!box.tutor.open(note, box.letter?.day)) return;
    if (box.screen === "rest") box.go("cover");
    switchTo("来信");
    go(0);
  }
  function record(kind: string) {
    if (!draft.body.trim()) set({ ...blank, kind });
    else book.say("先接着写上次的草稿。");
    go(2);
  }
  function markRead(a: Article) {
    if (ready && tab === 0 && reading) readings.preserve(a.title);
    if (ready && !s.read.includes(a.title))
      void mutate({ action: "read", title: a.title, value: true });
  }
  function open(a: Article) {
    read(a);
    markRead(a);
  }
  function ask(text: string, attached?: Article) {
    const id = attached
      ? "ask:read:" + attached.title
      : "ask:letter:" + box.letter?.day + ":" + box.letter?.id;
    const saved = jot(id);
    if (!saved.draft.body)
      saved.set({ body: text.slice(0, 2000), initial: text.slice(0, 2000) });
    discuss({ id, attached, back: story ? "阅读" : "今日" });
  }
  function chat(n: Note) {
    discuss({
      id: "thought:" + n.id + ":" + n.time,
      thoughtId: n.id,
      back: story ? "阅读" : tab === 2 ? "快记" : "思考",
    });
  }
  function askLetter(l: Letter) {
    ask(letterQuestion(l, box.answer));
  }
  const day = clock?.toLocaleDateString("sv-SE");
  const today =
    reading && tab === 0 && clock
      ? readingFor(s, clock, ready ? null : guestPace)
      : null;
  const pick = readings.picks[0]?.article;
  const starred = story && s.stars.includes(story.title);
  const reviews = useMemo(() => linkedReviews(s.notes), [s.notes]);
  const visible = s.notes.filter(
    (n) =>
      (filter === "全部" || n.kind === filter) &&
      inNoteState(n, noteState, reviews.has(n.id)) &&
      matchesNote(n, archiveQuery),
  );
  const prompt = discussion && jot(discussion.id);
  const selected = discussion?.attached;
  const currentNote = discussion?.thoughtId
    ? s.notes.find((n) => n.id === discussion.thoughtId)
    : undefined;
  const storyNotes = story
    ? s.notes.filter((n) => n.source === story.title)
    : [];
  return (
    <>
      {ready && discussion && prompt ? (
        <div className={css.content}>
          <PocketAssistant
            key={discussion.id}
            thoughtId={discussion.thoughtId}
            sourceArticle={
              currentNote &&
              (story?.title === currentNote.source
                ? story
                : noteArticle(currentNote, readings.all))
            }
            loading={readings.loading}
            book={book}
            daily={daily}
            back={back}
            backLabel={"返回" + discussion.back}
            questionDraft={{
              value: prompt.draft.body,
              edit: (body) => prompt.set({ ...prompt.draft, body }),
            }}
            reading={
              selected && !prompt.draft.detached
                ? {
                    title: selected.zh?.title ?? selected.title,
                    body: selected.zh ? [excerpt(selected)] : selected.body,
                    remove: (sent) =>
                      prompt.set(
                        sent
                          ? { body: "", detached: true }
                          : { ...prompt.draft, detached: true },
                      ),
                  }
                : undefined
            }
            journal={journal}
          />
        </div>
      ) : story && (ready || articles.includes(story)) ? (
        <div key={story.title} className={css.view}>
          <div className={css.readerBar}>
            <button className={css.readerBtn} onClick={back}>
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
            <h1>{story.zh?.title ?? story.title}</h1>
            <ReaderSource article={story} />
            <ReadingBody article={story} />
            <CompareReading article={story} />
            <div className={css.quote}>
              <span className={css.quoteLabel}>思考提示</span>
              {story.ask}
            </div>
            {ready ? (
              <div className={css.storyTools}>
                <Jot
                  key={story.title}
                  discuss={chat}
                  {...jot("read:" + story.title)}
                  source={story.title}
                  notes={s.notes}
                  submit={book.capture}
                  offline={book.offline}
                  reading
                />
                <button
                  className={css.link}
                  onClick={() =>
                    ask(
                      jot("read:" + story.title).draft.body.trim() ||
                        "这篇文章想说明什么？请结合文章里的例子解释。",
                      story,
                    )
                  }
                >
                  <Sparkles size={16} />
                  就这篇问
                </button>
              </div>
            ) : (
              <button className={css.primary} onClick={() => go(4)}>
                登录后写下思考
              </button>
            )}
            {storyNotes.length > 0 && (
              <div className={`${css.notesCard} ${css.readerNotes}`}>
                {storyNotes.map((n) => (
                  <Entry
                    note={n}
                    key={n.id}
                    chat={() => chat(n)}
                    source={story.zh?.title}
                  />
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
                {clock ? (
                  <JournalDate
                    clock={clock}
                    timeZone={section === "来信" ? "Asia/Shanghai" : undefined}
                  />
                ) : (
                  <span />
                )}
                <div className={css.modes} role="group" aria-label="今日内容">
                  {["来信", "夜航", "阅读"].map((name) => (
                    <button
                      key={name}
                      aria-pressed={section === name}
                      onClick={() => switchTo(name)}
                    >
                      {name}
                    </button>
                  ))}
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
                {section === "来信" && (
                  <>
                    <Postcard
                      box={box}
                      loading={
                        checking || (ready && !daily.view && !daily.error)
                      }
                      offline={book.offline}
                      login={() => go(4)}
                      ask={askLetter}
                      growth={daily}
                      details={(trail) =>
                        go(
                          3,
                          trail || box.letter?.kind === "story"
                            ? { trail: true }
                            : box.letter?.kind === "followup"
                              ? { assistant: true }
                              : box.letter?.kind === "note"
                                ? { id: box.letter.id }
                                : {},
                        )
                      }
                    />
                    {ready && clock && box.letter?.kind === "daily" && (
                      <DueFollowups
                        notes={s.notes}
                        now={clock}
                        open={() => go(3, { assistant: true })}
                      />
                    )}
                    {ready && (
                      <div className={css.shortcuts}>
                        <button onClick={() => go(2)}>
                          <PenLine size={17} />
                          <span>{draft.body ? "接着写" : "随手记一句"}</span>
                          <ChevronRight size={15} />
                        </button>
                        {box.answer && box.letter?.kind !== "daily" ? (
                          <button onClick={() => switchTo("夜航")}>
                            <Moon size={17} />
                            <span>去夜航</span>
                            <ChevronRight size={15} />
                          </button>
                        ) : (
                          <button onClick={() => go(3, { trail: true })}>
                            <Leaf size={17} />
                            <span>判断足迹</span>
                            <ChevronRight size={15} />
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
                <div
                  hidden={section === "来信"}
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
                        disabled={!readings.canChange}
                        onClick={readings.next}
                      >
                        <RefreshCw size={13} />
                        {readings.restart ? "再看一轮" : "换一篇"}
                      </button>
                    </div>
                    {ready && (
                      <div>
                        <ReadingTabs shelf={readings} />
                        <FeedStatus shelf={readings} />
                      </div>
                    )}
                    {pick && (
                      <div className={css.recommendation} aria-live="polite">
                        <button
                          className={css.feature}
                          onClick={() => open(pick)}
                        >
                          <span className={css.featureBody}>
                            <span className={css.featureMeta}>
                              <span className={css.tagBadge}>{pick.tag}</span>
                              {s.read.includes(pick.title) && "已读"}
                            </span>
                            <strong>{pick.zh?.title ?? pick.title}</strong>
                            <Reason pick={readings.picks[0]} shelf={readings} />
                          </span>
                          <Cover
                            article={pick}
                            className={css.emblem + " " + css.emblemFeature}
                            fallback={<Emblem img={pick.img} size="feature" />}
                          />
                          <ReadingAngle article={pick} />
                        </button>
                        <div className={css.readingCredit}>
                          <Credit article={pick} />
                          <div className={css.readingLinks}>
                            <TranslatedPage
                              article={pick}
                              onOpen={() => markRead(pick)}
                            />
                            <Original
                              article={pick}
                              onOpen={() => markRead(pick)}
                            />
                          </div>
                        </div>
                      </div>
                    )}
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
                        <Jot
                          key={today.source}
                          {...jot("lesson:" + today.source)}
                          lesson
                          source={today.source}
                          notes={s.notes}
                          submit={book.capture}
                          offline={book.offline}
                        />
                        <div className={css.split}>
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
            {tab === 1 && (
              <Explore
                all={readings.all}
                {...{
                  open,
                  book,
                  query,
                  search,
                  tag,
                  choose: chooseTag,
                  status: readingState,
                  select: setReadingState,
                }}
              />
            )}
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
                learn={learn}
                chat={chat}
                book={book}
                draft={draft}
                set={set}
                finish={() => {
                  filterBy("全部");
                  setNoteState("全部");
                  findNotes("");
                }}
              />
            )}
            {ready && tab === 3 && clock && focus && (
              <GrowthCoach
                {...{ book, clock, open, record, focus, daily, journal }}
                returnToLetter={() => {
                  switchTo("来信");
                  go(0);
                }}
                view={growth}
                change={(v) => go(3, v)}
              >
                <div className={css.stack}>
                  <Find
                    label="搜索思考"
                    value={archiveQuery}
                    count={visible.length}
                    edit={(q) => {
                      findNotes(q);
                      setDepth(12);
                    }}
                  />
                  <Filters
                    status={noteState}
                    select={(choice) => {
                      setNoteState(choice);
                      setDepth(12);
                    }}
                    categories={kinds}
                    category={filter}
                    choose={(choice) => {
                      filterBy(choice);
                      setDepth(12);
                    }}
                  />
                  {visible.length > 0 ? (
                    <div className={css.notesCard}>
                      {visible.slice(0, depth).map((n) => (
                        <Entry
                          key={n.id}
                          note={n}
                          chat={() => chat(n)}
                          source={noteArticle(n, readings.all)?.zh?.title}
                          learn={n.public ? undefined : () => learn(n)}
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
                    <div className={css.card}>
                      <p className={css.muted}>
                        {s.notes.length
                          ? "没有找到匹配的思考。"
                          : "最近有什么问题值得亲自验证？"}
                      </p>
                      {s.notes.length ? (
                        <button
                          className={css.link}
                          onClick={() => {
                            filterBy("全部");
                            setNoteState("全部");
                            findNotes("");
                          }}
                        >
                          查看全部思考
                        </button>
                      ) : (
                        <button
                          className={css.link}
                          onClick={() => record("问题")}
                        >
                          记下第一个问题
                        </button>
                      )}
                    </div>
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
      <div
        hidden={typing}
        role="navigation"
        aria-label="随身书房"
        className={css.dock}
      >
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

function Entry({
  note: n,
  chat,
  source,
  onThink,
  learn,
}: {
  note: Note;
  chat?: () => void;
  source?: string;
  onThink?: () => void;
  learn?: () => void;
}) {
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
      {n.source && <small>来自 · {source ?? n.source}</small>}
      {chat && (
        <div>
          <button className={css.link} onClick={chat}>
            <Sparkles size={15} />
            讨论这条思考
          </button>
        </div>
      )}
      {learn && (
        <button className={css.link} onClick={learn}>
          {n.study ? "继续学习" : "按主题学习"}
        </button>
      )}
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
