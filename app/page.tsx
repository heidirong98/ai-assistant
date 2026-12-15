"use client";
import { ReadingBody, TranslatedPage } from "./reading-translation";
import { Cover } from "./cover";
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
} from "./readings";
import type { Reading as ReadingItem } from "../lib/reading-catalog";
import type { Picked } from "../lib/reading-picks";
import { useState, useEffect, useRef, ReactNode } from "react";
import {
  Sun,
  Compass,
  BookOpen,
  NotebookPen,
  ChartNoAxesColumn,
  Sparkles,
  Settings2,
  Search,
  Plus,
  Feather,
  Leaf,
  Mountain,
  CalendarDays,
  ChevronRight,
  ArrowUpRight,
  ArrowUp,
  ArrowRight,
  Bookmark,
  PanelLeft,
  Clock3,
  X,
  Check,
  PenLine,
  Trash2,
  Menu,
  Download,
  RefreshCw,
  Brain,
  Code2,
  Library,
  ChevronDown,
  Eye,
  LockKeyhole,
  Layers,
  Hourglass,
} from "lucide-react";
import { discussionTurn, noteArticle, excerpt } from "../lib/discussion";
import { MemoryCenter } from "./memory-center";
import { Discussion, Recall } from "./discussion";
import { Assistant } from "./assistant";
import { DueFollowups } from "./assistant-followups";
import assistantStyles from "./assistant.module.css";
import { GrowthSettings } from "./growth-settings";
import { GrowthPanel } from "./growth";
import { useGrowth } from "./use-growth";
import { Postcard, letterQuestion } from "./letter";
import { useMailbox } from "./use-mailbox";
import { guessKind } from "../lib/letter";
import {
  Find,
  Filters,
  contains,
  matchesNote,
  inReadingState,
  inNoteState,
} from "./find";
import { useDraftWarning } from "./use-draft-warning";
import { Trail } from "./trail";
import { Jot, useJots } from "./jot";
import desk from "./desk.module.css";
import type { Evidence } from "../lib/knowledge";
import { useSession, privateFetch } from "./session";
import { Access, Account } from "./access";
import { Courtyard } from "./courtyard";
import {
  articles,
  courses,
  paces,
  verses,
  domains,
  defaultBio,
  defaultThemes,
} from "../lib/content";
import { dailyPlan, pickCourse } from "../lib/daily";
import {
  exchangeText,
  linkedReviews,
  publicProfile,
  settled,
  type CustomArticle,
  type Note,
} from "../lib/state";

const pages = [
  "今日",
  "感知",
  "学习",
  "思考",
  "成长",
  "知行助手",
  "设置",
  "记忆中心",
];
const icons = [
  Sun,
  Compass,
  BookOpen,
  NotebookPen,
  ChartNoAxesColumn,
  Sparkles,
  Settings2,
  Brain,
];
const paceIcons = [Leaf, BookOpen, Mountain];
const kinds = ["问题", "观点", "复盘", "诗文", "节奏", "随想"];
const professionalCourses = new Set([
  "AI Agent 工程",
  "酒店商业",
  "认知心理学",
  "社会经济学",
]);

const clock = (v: number) =>
  new Date(v).toLocaleString("zh-CN", {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    if (!d.querySelector("article"))
      d.querySelector<HTMLElement>("input,textarea")?.focus();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <section className="sheet">
        <div className="row spread">
          <strong>{title}</strong>
          <button aria-label="关闭" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}

function Brand() {
  return (
    <div className="brand">
      <svg width="49" height="48" viewBox="0 0 56 52" fill="currentColor">
        <circle cx="37" cy="11" r="5.3" fill="#c25b3e" />
        <path d="M1 39 13 24 15 25 25 8 39 33 33 29 25 17 24 23 18 28 13 36 14 30Z" />
        <path d="m8 42 16-16 3 3-3 1-2 5-3 1-2 4 20-17 3-1 14 18-9-5-6-9-1 4-5 4-3 4 6-2 8 5-13-1-15 4z" />
        <path d="M6 46q23-6 45-2-22-1-45 2" />
      </svg>
      知行
    </div>
  );
}

export default function Home() {
  return (
    <Access brand={<Brand />}>
      {(username) => <Study username={username} />}
    </Access>
  );
}

function Study({ username }: { username: string }) {
  const {
    s,
    status,
    save,
    append: privateNote,
    say,
    toast,
    refresh,
    modelConfig,
    setModelConfig,
  } = useSession();
  const online = modelConfig?.enabled;
  const growth = useGrowth(
    status === "ok" || status === "conflict",
    [modelConfig?.version, s.rev, s.inboxCursor].join(":"),
  );
  const [refer, setRefer] = useState(true);
  const [quick, setQuick] = useState(false);
  const recall = !!online && growth.view?.enabled && refer;
  const [page, setPage] = useState(0),
    [mobile, setMobile] = useState(false),
    [mini, collapse] = useState(false),
    [previewCourtyard, setPreviewCourtyard] = useState(false);
  const [now, setNow] = useState<Date | null>(null),
    [modal, open] = useState(""),
    [filter, tag] = useState("全部"),
    [kindFilter, setKindFilter] = useState("全部"),
    [readingState, setReadingState] = useState("全部"),
    [noteState, setNoteState] = useState("全部");
  const [article, read] = useState<ReadingItem>(articles[0]),
    [lesson, learn] = useState([0, 0]),
    [draft, setDraft] = useState<Note | null>(null),
    [overrideSettle, setOverrideSettle] = useState(false),
    [showChain, setShowChain] = useState(false);
  const [bookDraft, setBookDraft] = useState({
    title: "",
    tag: "历史与经济",
    desc: "",
    text: "",
    ask: "",
  });
  const [query, search] = useState(""),
    [lens, setLens] = useState<"auto" | "triad">("auto"),
    [waiting, wait] = useState(false),
    [name, rename] = useState(""),
    [bio, setBio] = useState(""),
    [themesText, setThemesText] = useState("");
  const [libraryQuery, findBook] = useState("");
  const [notesQuery, findNote] = useState("");
  const origin = useRef<{
    modal: "lesson" | "read";
    scroll: number;
    key?: string;
  } | null>(null);
  const baseline = useRef<Note | null>(null);
  useDraftWarning(
    !!(
      modal === "note" &&
      draft &&
      JSON.stringify(draft) !== JSON.stringify(baseline.current)
    ) ||
      !!(
        bookDraft.title.trim() ||
        bookDraft.text.trim() ||
        bookDraft.ask.trim() ||
        bookDraft.desc.trim()
      ),
  );
  const [shelf, chooseShelf] = useState("选读");
  const [growthTab, chooseGrowth] = useState("判断足迹");
  const [returnTo, returnFrom] = useState<{
    key: string;
    label: "今日" | "阅读" | "思考" | "助手";
    thought?: string;
    page: number;
    scroll: number;
    sheet: number;
    material?: ReadingItem;
  }>();
  const jot = useJots(true);
  const question = jot(returnTo?.key ?? "ask:main");
  const q = question.draft.body;
  const ask = (body: string) => question.set({ ...question.draft, body });
  const context = question.draft.detached ? null : returnTo?.material;
  function detach(sent = false) {
    question.set(
      sent
        ? { body: "", detached: true }
        : { ...question.draft, detached: true },
    );
  }
  const box = useMailbox({
    pace: s.pace,
    ready: true,
    notes: s.notes,
    now,
    entry: online && growth.view?.enabled ? growth.view.today : undefined,
    submit: privateNote,
  });
  const readings = useReadings(
    s,
    now,
    status === "ok" || status === "conflict",
    box.tutor.session,
  );
  const journal = { box, jot, submit: privateNote };
  const menu = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!mobile) return;
    const wide = matchMedia("(min-width:901px)");
    const dismiss = () => setMobile(false);
    wide.addEventListener("change", dismiss);
    drawer.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.focus();
    return () => {
      wide.removeEventListener("change", dismiss);
      menu.current?.focus({ preventScroll: true });
    };
  }, [mobile]);

  useEffect(() => {
    setNow(new Date());
    const handleHash = () => {
      if (
        location.hash === "#memory" ||
        location.hash === "#model" ||
        location.hash === "#assistant"
      ) {
        setPage(
          location.hash === "#memory" ? 7 : location.hash === "#model" ? 6 : 5,
        );
        setQuick(false);
        setPreviewCourtyard(false);
        setMobile(false);
        open("");
        window.scrollTo(0, 0);
      }
    };
    handleHash();
    window.addEventListener("hashchange", handleHash);
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => {
      window.removeEventListener("hashchange", handleHash);
      clearInterval(t);
    };
  }, []);

  useEffect(() => {
    rename(s.name);
    setBio(s.bio ?? defaultBio);
    setThemesText((s.themes?.length ? s.themes : defaultThemes).join("，"));
  }, [s.name, s.bio, s.themes]);

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobile(false);
      if (
        !previewCourtyard &&
        !modal &&
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        setMobile(false);
        search("");
        open("search");
      }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [modal, previewCourtyard]);

  if (status === "loading" || !now)
    return (
      <div className="loading">
        <Brand />
      </div>
    );
  if (status === "error")
    return (
      <div className="loading">
        <button onClick={() => location.reload()}>
          本地数据读取失败，点击重试
        </button>
      </div>
    );

  if (previewCourtyard)
    return (
      <Courtyard
        brand={<Brand />}
        profile={publicProfile(s)}
        isOwnerPreview
        onEnterStudy={() => setPreviewCourtyard(false)}
      />
    );

  const allArticles = readings.all;
  const tags = [...new Set(allArticles.map((a) => a.tag))];

  const today = dailyPlan(s, now);
  const { day, pace } = today;
  const reflectionPrompt =
    [
      "换一个情境，我还会做出同样的判断吗？",
      "哪个输入最容易让助手出错？我会怎样验证？",
      "这段话让我重新看待了生活中的哪件事？",
      "哪个假设最影响结论？可以用什么数据验证？",
      "哪一句最值得留下？读出声后，我想怎么改？",
      "哪些细节有史料支撑，哪些是我的推断？",
      "对照原帖，下一次我最想调整哪一笔？",
      "今天学到的表达，可以用在怎样的日语对话里？",
      "换个场景，我会怎样用西语说这句话？",
      "哪一个英文词最难译？它改变了句子怎样的语气？",
      "这项规则的二阶效应是什么？谁在顺应激励，谁在承担代价？",
    ][today.course] || "这次练习后，我的判断发生了什么变化？";

  const hour = now.getHours(),
    greeting =
      hour < 6
        ? "夜深了"
        : hour < 12
          ? "上午好"
          : hour < 14
            ? "中午好"
            : hour < 18
              ? "下午好"
              : "晚上好";
  const [verse, poet] = verses[now.getDay()];
  const date = now
    .toLocaleDateString("zh-CN", {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long",
    })
    .replace("星期", "　星期");
  const lunar = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", {
    month: "long",
    day: "numeric",
  }).formatToParts(now);
  const ld = Number(lunar.find((x) => x.type === "day")?.value);
  const lunarDate =
    ld === 20 || ld === 30
      ? (lunar.find((x) => x.type === "month")?.value || "") +
        (ld === 20 ? "二十" : "三十")
      : lunar.find((x) => x.type === "month")?.value +
        (["初", "十", "廿"][Math.floor((ld - 1) / 10)] || "") +
        ("一二三四五六七八九十"[(ld - 1) % 10] || "");

  function go(i: number) {
    if (
      (location.hash === "#memory" && i !== 7) ||
      (location.hash === "#model" && i !== 6) ||
      (location.hash === "#assistant" && i !== 5)
    )
      history.replaceState(null, "", location.pathname + location.search);
    if (i === 7) history.replaceState(null, "", "#memory");
    if (i === 5 && page !== 5) setQuick(false);
    if (i !== 5 || (page === 5 && returnTo?.thought)) returnFrom(undefined);
    setPage(i);
    setMobile(false);
    open("");
    window.scrollTo(0, 0);
    if (i === 6) {
      rename(s.name);
      setBio(s.bio ?? defaultBio);
      setThemesText((s.themes?.length ? s.themes : defaultThemes).join("，"));
    }
  }

  function discuss(n: Note, material?: ReadingItem, question?: string) {
    const key = "thought:" + n.id + ":" + n.time;
    if (question && !jot(key).draft.body)
      jot(key).set({ body: question.slice(0, 2000) });
    const scroll = window.scrollY;
    const sheet =
      (modal === "note" ? origin.current?.scroll : undefined) ??
      document.querySelector("dialog")?.scrollTop ??
      0;
    origin.current = null;
    go(5);
    returnFrom({
      key,
      label: material
        ? "阅读"
        : page === 0
          ? "今日"
          : page === 5
            ? "助手"
            : "思考",
      page,
      thought: n.id,
      material,
      scroll,
      sheet,
    });
  }
  const thought = s.notes.find((n) => n.id === returnTo?.thought);
  function askWith(
    text: string,
    origin: "今日" | "阅读",
    material?: ReadingItem,
  ) {
    const key = material
      ? "ask:read:" + material.title
      : "ask:letter:" + box.letter?.day + ":" + box.letter?.id;
    const saved = jot(key);
    if (!saved.draft.body)
      saved.set({ body: text.slice(0, 2000), initial: text.slice(0, 2000) });
    returnFrom({
      key,
      label: origin,
      page,
      material,
      scroll: window.scrollY,
      sheet: document.querySelector("dialog")?.scrollTop ?? 0,
    });
    go(5);
  }
  function showLetterDetails(trail = false) {
    if (!trail && box.letter?.kind === "note") {
      const original = s.notes.find((item) => item.id === box.letter?.id);
      if (original) return record("", original);
    }
    if (!trail && box.letter?.kind === "followup") return go(5);
    chooseGrowth(
      !trail && box.letter?.kind === "daily" ? "每日行动" : "判断足迹",
    );
    go(4);
  }

  async function openSource({ id, title }: Pick<Evidence, "id" | "title">) {
    if (id.startsWith("note:")) {
      const n = s.notes.find((n) => n.id === id.slice(5));
      if (n) return record("", n);
    } else if (id.startsWith("book:") || id.startsWith("article:")) {
      const article = id.startsWith("book:")
        ? allArticles.find((a) => a.customId === id.slice(5))
        : articles[Number(id.slice(8))];
      if (article) return start(article);
    } else if (id.startsWith("lesson:")) {
      const [i, j] = id.slice(7).split("-").map(Number);
      if (courses[i] && [0, 1, 2].includes(j)) return lessonOpen(i, j);
    } else if (id.startsWith("chat:")) {
      for (const [i, message] of s.chat.entries()) {
        if (message.question.slice(0, 64) !== title) continue;
        const digest = await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(exchangeText(message)),
        );
        const hex = Array.from(new Uint8Array(digest), (v) =>
          v.toString(16).padStart(2, "0"),
        ).join("");
        if (id !== "chat:" + hex) continue;
        go(5);
        requestAnimationFrame(() =>
          document
            .getElementById("chat-" + i)
            ?.scrollIntoView({ block: "center" }),
        );
        return;
      }
    }
    say("原文已变更或来自另一台设备，请刷新后查看。");
  }

  function markRead(a: ReadingItem) {
    if (page === 0) readings.preserve(a.title);
    if (!s.read.includes(a.title)) void save({ read: [...s.read, a.title] });
  }
  function start(a: ReadingItem) {
    read(a);
    open("read");
    markRead(a);
  }

  function studyFromNote(n: Note) {
    if (!box.tutor.open(n, box.letter?.day)) return;
    if (box.screen === "rest") box.go("cover");
    go(0);
  }
  function record(src = "", n?: Note, initialKind = "问题", body = "") {
    const item = n || {
      id: "",
      kind: initialKind,
      body,
      source: src,
      time: Date.now(),
      createdAt: Date.now(),
      title: "",
      domain: domains[0],
      hypothesis: "",
      outcome: "",
      takeaway: "",
      public: false,
    };
    origin.current =
      modal === "read" || modal === "lesson"
        ? { modal, scroll: document.querySelector("dialog")?.scrollTop ?? 0 }
        : null;
    baseline.current = item;
    setDraft(item);
    setOverrideSettle(!!item.public);
    setShowChain(
      ["观点", "复盘"].includes(item.kind) ||
        !!(item.hypothesis || item.outcome || item.takeaway),
    );
    open("note");
  }

  function expandNote(key: string, source: string, kind?: string) {
    const quickNote = jot(key).draft;
    record(
      source,
      undefined,
      (quickNote.kind ?? kind) || guessKind(quickNote.body),
      quickNote.body,
    );
    if (origin.current) origin.current.key = key;
  }
  function returnToSource(saved = false) {
    const previous = origin.current;
    if (saved && previous?.key) jot(previous.key).set({ body: "" });
    open(previous?.modal ?? "");
    if (previous)
      requestAnimationFrame(() =>
        document.querySelector("dialog")?.scrollTo(0, previous.scroll),
      );
    origin.current = null;
  }
  function close() {
    if (modal === "note" && draft) {
      if (
        JSON.stringify(draft) !== JSON.stringify(baseline.current) &&
        !confirm("放弃完整笔记中未保存的修改？")
      )
        return;
      return returnToSource();
    }
    open("");
  }

  async function storeNote(forcePrivate?: boolean, chat = false) {
    if (!draft?.body.trim()) return;
    if (
      chat &&
      draft.id &&
      JSON.stringify(draft) === JSON.stringify(baseline.current)
    ) {
      discuss(draft, origin.current?.modal === "read" ? article : undefined);
      return;
    }
    const prev = s.notes.find((x) => x.id === draft.id);
    const createdAt =
      draft.createdAt ?? prev?.createdAt ?? prev?.time ?? Date.now();
    const wantPublic = forcePrivate ? false : !!draft.public;
    const isSettled = settled({ time: createdAt, createdAt }, Date.now());
    if (wantPublic && !isSettled && !prev?.public && !overrideSettle) {
      say("刚写下的内容建议隔夜沉淀；若已推敲成熟，请先勾选确认。");
      return;
    }
    const clean = (v?: string) => (v?.trim() ? v.trim() : undefined);
    const n: Note = {
      id: draft.id || crypto.randomUUID(),
      kind: draft.kind,
      body: draft.body.trim(),
      source: draft.source,
      memoryCorrected: prev?.memoryCorrected,
      study: !wantPublic && draft.kind === "随想" ? prev?.study : undefined,
      followUpId: prev?.followUpId ?? draft.followUpId,
      checkOn: prev?.checkOn,
      signal: prev?.signal,
      time: Date.now(),
      createdAt,
      title: clean(draft.title),
      domain: clean(draft.domain),
      hypothesis: clean(draft.hypothesis),
      outcome: clean(draft.outcome),
      takeaway: clean(draft.takeaway),
      public: wantPublic,
      publishedAt: wantPublic
        ? prev?.public && prev.publishedAt
          ? prev.publishedAt
          : Date.now()
        : undefined,
    };
    if (
      await save(
        { notes: [n, ...s.notes.filter((x) => x.id !== n.id)] },
        wantPublic ? "已定稿并陈列于公开前庭" : "已存入私密内院",
      )
    ) {
      const fromRead = origin.current?.modal === "read";
      returnToSource(true);
      if (chat) discuss(n, fromRead ? article : undefined);
    }
  }

  async function storeCustomArticle() {
    const paragraphs = bookDraft.text
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean)
      .slice(0, 40);
    if (!bookDraft.title.trim() || !paragraphs.length) return;
    const entry: CustomArticle = {
      id: crypto.randomUUID(),
      title: bookDraft.title.trim(),
      tag: bookDraft.tag.trim() || "私人藏书",
      desc: bookDraft.desc.trim() || paragraphs[0].slice(0, 46),
      body: paragraphs.map((p) => p.slice(0, 3000)),
      ask:
        bookDraft.ask.trim() || "合上这篇材料，哪一个判断值得放到现实中验证？",
      time: Date.now(),
    };
    if (
      await save({ library: [entry, ...(s.library || [])] }, "已收入内院藏书")
    ) {
      setBookDraft({
        title: "",
        tag: "历史与经济",
        desc: "",
        text: "",
        ask: "",
      });
      open("");
    }
  }

  function star(a: ReadingItem) {
    const active = s.stars.includes(a.title);
    return (
      <button
        title={active ? "取消收藏" : "收藏"}
        aria-label={active ? "取消收藏" : "收藏"}
        className={"icon star " + (active ? "active" : "")}
        onClick={() => {
          if (page === 0) readings.preserve(a.title);
          void save(
            {
              stars: active
                ? s.stars.filter((x) => x !== a.title)
                : [...s.stars, a.title],
            },
            active ? "已取消收藏" : "已加入感知 · 已收藏",
          );
        }}
      >
        <Bookmark fill={active ? "currentColor" : "none"} />
      </button>
    );
  }

  function item(a: ReadingItem, pick?: Picked) {
    return (
      <div
        key={(a.customId || "") + a.title}
        className={"item " + desk.reading}
      >
        <button className="story" onClick={() => start(a)}>
          <Cover article={a} />
          <span className="summary">
            <span className="meta">
              <b className={"label c" + a.img}>{a.tag}</b>
              <Credit article={a} />
              {!a.origin && (
                <>
                  <Clock3 />
                  {Math.max(1, a.body.length)} 分钟
                </>
              )}
              {s.read.includes(a.title) && " · 已读"}
            </span>
            <strong>{a.zh?.title ?? a.title}</strong>
            {pick ? (
              <>
                <ReadingAngle article={a} />
                <Reason pick={pick} shelf={readings} />
              </>
            ) : (
              a.desc && <span className="desc">{a.zh?.summary ?? a.desc}</span>
            )}
          </span>
        </button>
        <div className={desk.readingTools}>
          {star(a)}
          <TranslatedPage article={a} onOpen={() => markRead(a)} />
          <Original article={a} onOpen={() => markRead(a)} />
        </div>
      </div>
    );
  }

  const prompt = [
    "用技术×产品×商业评审我手头的方案",
    "这件事我很想催进度，帮我拆解节奏",
    "从社会经济学看激励与二阶效应",
  ];

  async function send(t: string) {
    if (!t.trim() || waiting) return;
    wait(true);
    ask(t);
    go(5);
    setQuick(true);
    try {
      const res = await privateFetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          q: t.trim(),
          modelVersion: modelConfig?.version,
          growthRev: recall ? growth.view?.rev : undefined,
          pace,
          lens,
          topic: context?.title || "",
          material: context?.body.join("\n").slice(0, 8000) || "",
        }),
      });
      const msg = await res.json();
      if (!res.ok) {
        say(msg.error || "模型请求失败，请检查设置。");
        return;
      }
      if (
        await save((v) => ({
          chat: [{ ...msg, question: t.trim() }, ...v.chat].slice(0, 80),
        }))
      ) {
        detach(true);
      }
    } catch {
      say("助手暂时没有回应，请检查模型设置后重试");
    } finally {
      wait(false);
    }
  }

  function chatBox(full = false) {
    function submit(text: string) {
      if (full) return void send(text);
      ask(text);
      go(5);
    }
    const ideas = full
      ? prompt
      : online
        ? [
            growth.view?.enabled
              ? "今天的行动依据是什么？找一个反例。"
              : "找出最近复盘中被推翻的假设",
            "对照两组数据，核实变化并拟一个跟进",
          ]
        : ["酒店定价", "AI Agent", "宋词"];
    return (
      <div className={"box assistant " + (full ? "wide" : "")}>
        <div className="row spread">
          <h2>
            <span className="orb">
              <Sparkles size={22} />
            </span>
            知行助手{!full && !online && <span className="mode">本地</span>}
          </h2>
          {full ? (
            <button className="model-shortcut" onClick={() => go(6)}>
              <small>{online ? modelConfig.model : "接入模型"}</small>
            </button>
          ) : (
            <button
              className="link"
              onClick={() => {
                go(5);
                setQuick(true);
              }}
            >
              快速问答 <ArrowUpRight size={15} />
            </button>
          )}
        </div>
        <p>
          {context
            ? "正在伴读《" + context.title + "》"
            : !full
              ? online
                ? "查原文、核对数字，再用结果回看判断。"
                : "输入关键词查资料，或接入模型开始多步查证。"
              : lens === "triad"
                ? "跨职能三重透镜：同时审视技术边界、产品心理与商业二阶效应。"
                : online
                  ? "少说套话，找真问题。想推演哪件事？"
                  : [
                      "读一首词或短文，留一个值得隔日再想的问题。",
                      "今天想把哪个判断想透？",
                      "挑一个旧假设，从技术、产品与商业找反例验证。",
                    ][pace]}
        </p>
        {full && (
          <div className="lens-bar">
            {online && growth.view?.enabled && (
              <button
                type="button"
                aria-pressed={refer}
                className={"lens-chip " + (refer ? "active" : "")}
                onClick={() => setRefer(!refer)}
              >
                <Library size={14} />
                {refer ? "已关联书房" : "关联书房"}
              </button>
            )}
            <button
              type="button"
              className={"lens-chip " + (lens === "triad" ? "active" : "")}
              aria-pressed={lens === "triad"}
              onClick={() => setLens(lens === "triad" ? "auto" : "triad")}
            >
              <Layers size={14} />
              跨职能透镜（技术 × 产品 × 商业）
            </button>
          </div>
        )}
        <div className="suggest">
          {(context
            ? ["这篇文章的核心假设怎么验证？", "用跨职能视角挑出盲区"]
            : ideas
          ).map((t) => (
            <button key={t} disabled={waiting} onClick={() => submit(t)}>
              {t}
              <ArrowUpRight size={15} />
            </button>
          ))}
        </div>
        {context && (
          <button className="link" disabled={waiting} onClick={() => detach()}>
            取消关联文章
          </button>
        )}
        <form
          className="ask"
          onSubmit={(e) => {
            e.preventDefault();
            submit(q);
          }}
        >
          <input
            maxLength={2000}
            value={q}
            disabled={waiting}
            onChange={(e) => ask(e.target.value)}
            placeholder={
              waiting
                ? "正在推演…"
                : !full
                  ? "写下问题，去助手选择资料…"
                  : lens === "triad"
                    ? "输入方案或疑问，按技术×产品×商业拆解…"
                    : "与知行推演问题或拆解节奏…"
            }
          />
          <button
            disabled={!q.trim() || waiting}
            aria-label={full ? "发送" : "带到多步助手"}
          >
            <ArrowUp size={18} />
          </button>
        </form>
        {full && (
          <small>
            {online
              ? (recall
                  ? "本次将参考你的长期目标、最近判断和相关书房摘录。可点击“已关联书房”关闭。"
                  : "本次仅发送问题、视角、时间建议和关联文章。") +
                (growth.view?.enabled && !recall
                  ? " 自动成长仍会参考已保存的推演。"
                  : "") +
                (context && context.body.join("\n").length > 8000
                  ? " 关联文章限前 8000 字。"
                  : "")
              : "当前按关键词与跨职能框架引导。点击“接入模型”可切换到个人 API。"}
          </small>
        )}
      </div>
    );
  }

  const completed = (i: number) =>
    [0, 1, 2].filter((n) => s.done.includes(i + "-" + n)).length;
  const next = (i: number) =>
    [0, 1, 2].find((n) => !s.done.includes(i + "-" + n)) ?? 0;

  function lessonOpen(i: number, j = next(i)) {
    learn([i, j]);
    open("lesson");
  }

  function reflectToday() {
    record(today.source, today.reflection, "复盘");
    if (!today.reflection) setDraft((d) => d && { ...d, kind: "复盘" });
  }

  function course(i: number) {
    const C = [Brain, Code2, Library, Mountain][i % 4];
    const isPro = professionalCourses.has(courses[i][0]);
    const count = completed(i);
    return (
      <button className="course" key={i} onClick={() => lessonOpen(i)}>
        <span className={"courseIcon c" + (i % 4)}>
          <C />
        </span>
        <div>
          <b>{courses[i][0]}</b>
          <small>
            {count === 3
              ? "已走完一轮 · 随时重温"
              : courses[i][1 + next(i) * 2]}
          </small>
        </div>
        <span className="progress">
          {isPro ? `${count}/3` : count > 0 ? `已涵泳 ${count}` : "随兴"}
        </span>
        <ChevronRight size={15} />
      </button>
    );
  }

  function heading(word: string, dest: number) {
    return (
      <div className="row spread">
        <h2>{word}</h2>
        <button className="link" onClick={() => go(dest)}>
          查看全部
          <ChevronRight size={15} />
        </button>
      </div>
    );
  }

  function tabs(names: string[], active: string, fn: (t: string) => void) {
    return (
      <div className="tabs">
        {names.map((x) => (
          <button
            key={x}
            aria-pressed={x === active}
            className={x === active ? "chosen" : ""}
            onClick={() => fn(x)}
          >
            {x}
          </button>
        ))}
      </div>
    );
  }

  const reviews = linkedReviews(s.notes);
  function needsValidation(n: Note) {
    return inNoteState(n, "待验证", reviews.has(n.id));
  }
  function noteStage(n: Note) {
    if (n.public) return "已公开于前庭";
    if (n.study) return "学习进度";
    if (n.takeaway?.trim()) return "已凝练定见";
    if (n.outcome?.trim() || reviews.has(n.id)) return "已复盘";
    if (n.checkOn) return n.checkOn + " 回看";
    if (n.hypothesis?.trim()) return "待验证假设";
    return "";
  }

  function note(n: Note, direct = false) {
    const stage = noteStage(n);
    const chat = direct && !n.public && !n.study;
    const fromReader =
      modal === "read" && article.title === n.source ? article : undefined;
    const startChat = () => discuss(n, fromReader);
    const editNote = () => record("", n);
    const label = discussionTurn(n, s.chat) ? "继续讨论" : "讨论这条思考";
    return (
      <div key={n.id} className={desk.noteRow}>
        <button className="entry" onClick={chat ? startChat : editNote}>
          <small className="entry-meta">
            <span>
              {n.signal || n.kind}
              {n.domain ? " · " + n.domain : ""}　{clock(n.time)}
            </span>
            {stage && (
              <span className={"stage-tag " + (n.public ? "pub" : "")}>
                {n.public ? <Eye size={12} /> : <LockKeyhole size={12} />}
                {stage}
              </span>
            )}
          </small>
          {n.title && <strong className="entry-title">{n.title}</strong>}
          {n.takeaway && <p className="entry-takeaway">定见：{n.takeaway}</p>}
          <p>{n.body}</p>
          {n.source && (
            <small>
              来自 · {noteArticle(n, allArticles)?.zh?.title ?? n.source}
            </small>
          )}
        </button>
        {direct && (
          <div className={desk.noteActions}>
            <button className="link" onClick={startChat}>
              <Sparkles size={15} />
              {label}
            </button>
            {chat && (
              <button className="link" onClick={editNote}>
                <PenLine size={15} />
                编辑笔记
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const openQuestions = s.notes.filter(needsValidation);
  const settledJudgments = s.notes.filter(
    (n) => !!n.takeaway?.trim() || n.kind === "观点",
  );
  const publicCount = s.notes.filter((n) => n.public === true).length;

  const shown = allArticles.filter(
    (a) =>
      (filter === "全部" || a.tag === filter) &&
      inReadingState(readingState, a.title, s.read, s.stars, !!a.customId) &&
      contains(
        libraryQuery,
        a.title,
        a.tag,
        a.ask,
        a.desc,
        a.origin?.site,
        a.zh?.title,
        a.zh?.summary,
        ...a.body,
      ),
  );
  const notes = s.notes.filter(
    (n) =>
      (kindFilter === "全部" || n.kind === kindFilter) &&
      inNoteState(n, noteState, reviews.has(n.id)) &&
      matchesNote(n, notesQuery),
  );

  const [ci, li] = lesson,
    c = courses[ci],
    key = ci + "-" + li;
  const ids = courses
    .map((_, i) => i)
    .sort(
      (a, b) =>
        Number(s.focus === courses[b][0]) - Number(s.focus === courses[a][0]) ||
        Number(completed(b) % 3 > 0) - Number(completed(a) % 3 > 0) ||
        completed(a) - completed(b),
    );
  const proIds = ids.filter((i) => professionalCourses.has(courses[i][0]));
  const humIds = ids.filter((i) => !professionalCourses.has(courses[i][0]));

  const match = (txt: string) =>
    txt.toLowerCase().includes(query.trim().toLowerCase());
  const hits =
    modal !== "search"
      ? []
      : [
          ...allArticles
            .filter((a) => match(JSON.stringify(a)))
            .map((a) => item(a)),
          ...ids.filter((i) => match(courses[i].join(" "))).map(course),
          ...s.notes
            .filter((n) => matchesNote(n, query))
            .map((n) => note(n, true)),
        ];

  const draftSettled = draft
    ? settled(
        {
          time: draft.createdAt ?? draft.time,
          createdAt: draft.createdAt ?? draft.time,
        },
        now.getTime(),
      )
    : false;
  const previouslyPublic = draft
    ? !!s.notes.find((n) => n.id === draft.id)?.public
    : false;

  const todayLesson = (
    <>
      <div className="paces">
        {paces.map((x, i) => {
          const I = paceIcons[i];
          return (
            <button
              key={i}
              aria-pressed={pace === i}
              onClick={() => {
                save(
                  { day, pace: i },
                  [
                    "约 10 分钟 · 读一首词或留一个问题，不必求满",
                    "约 30 分钟 · 专注一个主题，留白思考",
                    "约 60 分钟 · 挑一个旧假设动手证伪与复盘",
                  ][i],
                );
              }}
            >
              <I size={16} />
              {x}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => record("日常节奏觉察", undefined, "节奏")}
        >
          <Hourglass size={15} />
          慢半拍 · 节奏觉察
        </button>
      </div>
      <section className="box daily" aria-label="今日练习">
        <div className="row spread">
          <h2>
            <CalendarDays />
            今日研习
          </h2>
          <select
            aria-label="更换今日学习方向"
            value={today.course}
            onChange={(e) =>
              void save({
                plan: pickCourse(s, day, Number(e.target.value)),
              })
            }
          >
            {courses.map(([courseName], i) => (
              <option key={courseName} value={i}>
                {courseName}
              </option>
            ))}
          </select>
        </div>
        <div className="daily-meta" aria-live="polite">
          {today.weekend ? "周末" : hour >= 18 ? "今晚" : "今天"} · 建议{" "}
          {today.minutes} 分钟（尽兴即止，无需补打卡）
          {today.review
            ? " · 重温"
            : today.completed
              ? " · 已完成"
              : " · 练习 " + (today.lesson + 1)}
        </div>
        <h3>{today.title}</h3>
        <p>{courses[today.course][2 + today.lesson * 2]}</p>
        <p className="daily-guide">
          {
            [
              "挑一个细节体会即可。松弛一点，今天做到这里就好。",
              "研习 20 分钟，留 10 分钟合上材料写自己的独立判断。",
              "先写先验假设，再用两个反例对照验证，诚实记录复盘。",
            ][pace]
          }
        </p>
        <div className="row daily-actions">
          <button
            className={today.completed ? "plain" : "primary"}
            onClick={() => lessonOpen(today.course, today.lesson)}
          >
            <BookOpen size={16} />
            {today.completed ? "回看练习" : "开始练习"}
          </button>
          <button
            className={today.completed ? "primary" : "plain"}
            onClick={reflectToday}
          >
            <PenLine size={16} />
            {today.reflection ? "查看复盘" : "写下复盘"}
          </button>
        </div>
      </section>
    </>
  );
  const dailyAction = (
    <GrowthPanel
      growth={growth}
      open={openSource}
      notes={s.notes}
      online={!!online}
      modelVersion={modelConfig?.version || ""}
      journal={journal}
      setup={() => go(6)}
    />
  );

  return (
    <div
      className={"shell " + (mini ? "mini " : "") + (mobile ? "mobile" : "")}
    >
      {mobile && (
        <button
          className="shade"
          aria-label="收起菜单"
          onClick={() => setMobile(false)}
        />
      )}
      <aside ref={drawer} id="study-rail">
        <button onClick={() => go(0)} aria-label="知行首页">
          <Brand />
        </button>
        <nav>
          {pages.map((x, i) => {
            if (i === 6) return null;
            const I = icons[i];
            return (
              <button
                title={x}
                aria-label={x}
                key={x}
                aria-current={page === i ? "page" : undefined}
                className={page === i ? "current" : ""}
                onClick={() => go(i)}
              >
                <I />
                <span>{x}</span>
              </button>
            );
          })}
        </nav>
        <div className="bamboo" />
        <div className="foot">
          <button
            title="预览公开前庭"
            onClick={() => {
              setMobile(false);
              setPreviewCourtyard(true);
            }}
          >
            <Eye />
            <span>公开前庭</span>
          </button>
          <button
            title="设置"
            aria-current={page === 6 ? "page" : undefined}
            className={page === 6 ? "current" : ""}
            onClick={() => go(6)}
          >
            <Settings2 />
            <span>设置</span>
          </button>
          <button
            aria-label="个人设置"
            className="profile"
            onClick={() => go(6)}
          >
            <i />
            <span>{s.name}</span>
            <ChevronDown size={15} />
          </button>
        </div>
      </aside>
      <main inert={mobile}>
        <header>
          <button
            className="icon desktop"
            aria-label="收起或展开侧栏"
            onClick={() => collapse(!mini)}
          >
            <PanelLeft />
          </button>
          <button
            className="icon phone"
            ref={menu}
            aria-controls="study-rail"
            aria-expanded={mobile}
            aria-label="菜单"
            onClick={() => setMobile(true)}
          >
            <Menu />
          </button>
          <strong>
            {pages[page]}
            <span className={desk.place}> · 内院</span>
          </strong>
          <div className="grow" />
          <button
            aria-label="搜索"
            className="search"
            onClick={() => {
              search("");
              open("search");
            }}
          >
            <Search size={17} />
            <span>搜索知行</span>
            <kbd>⌘ K</kbd>
          </button>
          <button
            className="plain desktop"
            title="查看外人看到的公开前庭"
            onClick={() => setPreviewCourtyard(true)}
          >
            <Eye size={16} />
            前庭
          </button>
          <button
            className="primary"
            aria-label="记问题 / 思考"
            onClick={() => record()}
          >
            <Plus size={17} />
            <span className={desk.place}>记问题 / 思考</span>
            <span className={desk.compact}>记一笔</span>
          </button>
        </header>
        <div className="inner" key={page}>
          {page === 0 && (
            <>
              <div className={desk.greeting}>
                <h1>
                  {greeting}，{s.name}
                  <span className="seal">从容</span>
                </h1>
                <div className="date">
                  <CalendarDays size={15} />
                  {date}
                  <i />
                  农历{lunarDate}
                </div>
              </div>
              <Postcard
                box={box}
                loading={!growth.view && !growth.error}
                ask={(letter) =>
                  askWith(letterQuestion(letter, box.answer), "今日")
                }
                details={showLetterDetails}
                growth={growth}
              />
              <div className="columns">
                <div className="stack">
                  <div className={desk.shelf} role="group" aria-label="书桌">
                    {["选读", "研习", "待验证", "最近思考"].map((name) => (
                      <button
                        key={name}
                        aria-pressed={name === shelf}
                        onClick={() => chooseShelf(name)}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                  {shelf === "研习" && (
                    <>
                      {todayLesson}
                      {heading("修身与跨界路径", 2)}
                      <div className="box">{ids.slice(0, 4).map(course)}</div>
                    </>
                  )}

                  {shelf === "待验证" && (
                    <section className="box open-questions">
                      <div className="row spread">
                        <h2>
                          <Brain />
                          待验证的旧问题（{openQuestions.length}）
                        </h2>
                        <button
                          className="link"
                          onClick={() => {
                            go(3);
                            setKindFilter("全部");
                            setNoteState("待验证");
                            findNote("");
                          }}
                        >
                          查看全部
                          <ChevronRight size={15} />
                        </button>
                      </div>
                      <p className="muted">
                        发现问题 → 提出验证思路 → 诚实复盘 → 凝练成定见
                      </p>
                      {openQuestions.length ? (
                        openQuestions.slice(0, 4).map((n) => note(n))
                      ) : (
                        <button className="plain" onClick={() => record()}>
                          记一个想验证的问题
                        </button>
                      )}
                    </section>
                  )}

                  {shelf === "选读" && (
                    <section className="box selected">
                      <div className="row spread">
                        <h2>
                          <Compass />
                          今日选读
                        </h2>
                        <button
                          className={"link " + desk.shuffle}
                          disabled={!readings.canChange}
                          onClick={readings.next}
                        >
                          <RefreshCw size={14} />
                          {readings.restart ? "再看一轮" : "换一组"}
                        </button>
                      </div>
                      <ReadingTabs shelf={readings} />
                      <FeedStatus shelf={readings} />
                      <div aria-live="polite">
                        {readings.picks.map((pick) => item(pick.article, pick))}
                      </div>
                      <button className="more" onClick={() => go(1)}>
                        探索全部选读与私人藏书 <ArrowRight size={15} />
                      </button>
                    </section>
                  )}

                  {shelf === "最近思考" && (
                    <section className="box">
                      {heading("最近思考与定见", 3)}
                      {s.notes.length ? (
                        s.notes.slice(0, 2).map((n) => note(n, true))
                      ) : (
                        <button className="entry" onClick={() => record()}>
                          <PenLine size={16} />{" "}
                          记下一个真问题，或一段不想人云亦云的观察…
                        </button>
                      )}
                    </section>
                  )}
                </div>
                <div className="stack">
                  <Jot
                    {...jot("desk")}
                    learn={studyFromNote}
                    discuss={(n) => discuss(n)}
                    source="书桌快记"
                    notes={s.notes}
                    submit={privateNote}
                  />
                  {box.letter?.kind === "daily" && (
                    <DueFollowups
                      notes={s.notes}
                      now={now}
                      open={() => go(5)}
                    />
                  )}
                  {chatBox()}
                  <div className={desk.poem}>
                    {verse}
                    <small>—— {poet}</small>
                  </div>
                </div>
              </div>
            </>
          )}

          {page === 1 && (
            <section className="box">
              <div className="row spread">
                <h2>感知世界</h2>
                <button className="plain" onClick={() => open("addArticle")}>
                  <Plus size={16} />
                  收入藏书
                </button>
              </div>
              <div className={desk.filter}>
                <Find
                  label="搜索短读与藏书"
                  value={libraryQuery}
                  edit={findBook}
                  count={shown.length}
                />
              </div>
              <Filters
                reading
                status={readingState}
                select={setReadingState}
                categories={tags}
                category={filter}
                choose={tag}
              />
              <div className={desk.library}>{shown.map((a) => item(a))}</div>
              {!shown.length && (
                <div className="empty">
                  <p>
                    {libraryQuery
                      ? "没有找到匹配的文章。"
                      : readingState === "已收藏"
                        ? "读到喜欢的文章，点书签就能收在这里。"
                        : readingState === "未读"
                          ? "都读过了，挑一篇重温吧。"
                          : readingState === "私人藏书"
                            ? "选「收入藏书」，放进第一篇想保留的文章。"
                            : "这个分类暂时还没有文章。"}
                  </p>
                  <button
                    className="plain"
                    onClick={() => {
                      findBook("");
                      tag("全部");
                      setReadingState("全部");
                    }}
                  >
                    查看全部文章
                  </button>
                </div>
              )}
            </section>
          )}

          {page === 2 && (
            <div className="stack">
              {todayLesson}
              <section className="box">
                <h2>专业锤炼 · 技术 × 产品 × 商业</h2>
                <p className="muted">
                  训练发现问题、设计对照实验、计算商业账与看穿二阶效应的判断力。
                </p>
                <div className="tracks">{proIds.map(course)}</div>
              </section>
              <section className="box">
                <h2>精神涵泳 · 读史、诗词、写作与语言</h2>
                <p className="muted">
                  无用之用，方为大用。此处不赶进度、不设期限，兴至而读，尽兴即止。
                </p>
                <div className="tracks">{humIds.map(course)}</div>
              </section>
            </div>
          )}

          {page === 3 && (
            <section className="box">
              <div className="row spread">
                <h2>我的思考</h2>
                <div className="row" style={{ gap: 10 }}>
                  <button
                    className="plain"
                    onClick={() => record("日常节奏觉察", undefined, "节奏")}
                  >
                    <Hourglass size={15} />
                    节奏觉察
                  </button>
                  <button className="primary" onClick={() => record()}>
                    <PenLine size={15} />
                    记一笔
                  </button>
                </div>
              </div>
              <div className={desk.filter}>
                <Find
                  label="搜索思考"
                  value={notesQuery}
                  edit={findNote}
                  count={notes.length}
                />
              </div>
              <Filters
                status={noteState}
                select={setNoteState}
                categories={kinds}
                category={kindFilter}
                choose={setKindFilter}
              />
              {notes.map((n) => note(n, true))}
              {!notes.length && (
                <div className="empty">
                  <Feather />
                  {s.notes.length ? (
                    <>
                      <p>没有找到匹配的思考。</p>
                      <button
                        className="plain"
                        onClick={() => {
                          findNote("");
                          setKindFilter("全部");
                          setNoteState("全部");
                        }}
                      >
                        查看全部思考
                      </button>
                    </>
                  ) : (
                    <>
                      <p>最近有什么问题值得亲自验证？</p>
                      <button className="primary" onClick={() => record()}>
                        记下第一个问题
                      </button>
                    </>
                  )}
                </div>
              )}
            </section>
          )}

          {page === 4 && (
            <div className="stack">
              <div className={desk.shelf} role="group" aria-label="成长内容">
                {["判断足迹", "每日行动", "修身与研习"].map((name) => (
                  <button
                    key={name}
                    aria-pressed={growthTab === name}
                    onClick={() => chooseGrowth(name)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              {growthTab === "判断足迹" && (
                <Trail
                  returnToLetter={() => go(0)}
                  notes={s.notes}
                  clock={now}
                  growth={growth.view}
                />
              )}
              {growthTab === "每日行动" && dailyAction}
              {growthTab === "修身与研习" && (
                <>
                  <section className="box">
                    <h2>修身与沉淀</h2>
                    <p className="muted">
                      不追求刷满待办数字，只看是否留下了经得起推敲的判断与从容的心境。
                    </p>
                    <div className="stats">
                      {[
                        settledJudgments.length,
                        openQuestions.length,
                        publicCount,
                        s.notes.length,
                      ].map((v, i) => (
                        <div key={i}>
                          <strong>{v}</strong>
                          {
                            [
                              "已凝练的定见",
                              "待验证的问题",
                              "前庭公开篇章",
                              "内院累计记录",
                            ][i]
                          }
                        </div>
                      ))}
                    </div>
                    <h3>周期自省：勇气与松弛</h3>
                    <p>
                      过去七天你在内院留下了{" "}
                      {
                        s.notes.filter(
                          (n) => now.getTime() - n.time < 604800000,
                        ).length
                      }{" "}
                      条记录。本周有没有承认并修正过一次误判？有没有哪件事因为你刻意“慢半拍”反而处理得更从容？
                    </p>
                    <div className="row daily-actions">
                      <button
                        className="primary"
                        onClick={() =>
                          record("每周判断力复盘", undefined, "复盘")
                        }
                      >
                        写下判断力复盘
                      </button>
                      <button
                        className="plain"
                        onClick={() =>
                          record("每周节奏与沟通复盘", undefined, "节奏")
                        }
                      >
                        写下节奏与沟通觉察
                      </button>
                    </div>
                  </section>
                  <section className="box">
                    <h2>跨界研习足迹</h2>
                    {ids.map(course)}
                  </section>
                </>
              )}
            </div>
          )}

          {page === 5 && modelConfig && (
            <>
              {returnTo && (
                <button
                  className={desk.back}
                  onClick={() => {
                    go(returnTo.page);
                    if (returnTo.material) {
                      read(returnTo.material);
                      open("read");
                    }
                    requestAnimationFrame(() => {
                      window.scrollTo(0, returnTo.scroll);
                      document
                        .querySelector("dialog")
                        ?.scrollTo(0, returnTo.sheet);
                    });
                  }}
                >
                  返回{returnTo.label}
                </button>
              )}
              {returnTo?.thought && !thought ? (
                <p role="status">这条思考已变更，请返回查看。</p>
              ) : thought ? (
                <Discussion
                  growth={growth.view}
                  key={thought.id + ":" + thought.time}
                  note={thought}
                  notes={s.notes}
                  messages={s.chat}
                  model={modelConfig}
                  article={
                    returnTo?.material ?? noteArticle(thought, allArticles)
                  }
                  loading={readings.loading}
                  draft={q}
                  edit={ask}
                  refresh={refresh}
                  save={privateNote}
                />
              ) : (
                <Assistant
                  recall={
                    q.trim() && (
                      <Recall
                        text={q}
                        notes={s.notes}
                        open={(n) => discuss(n, undefined, q)}
                      />
                    )
                  }
                  model={modelConfig}
                  growth={growth.view}
                  notes={s.notes}
                  messages={s.chat}
                  refresh={refresh}
                  quick={{
                    active: quick,
                    draft: q,
                    edit: ask,
                    toggle: setQuick,
                    box: chatBox(true),
                    waiting,
                    clear: () => {
                      if (
                        confirm(
                          "清空推演记录和直接引用它们的成长判断？已采纳的跟进和复盘会保留。",
                        )
                      )
                        void save({ chat: [] });
                    },
                  }}
                  reading={
                    context
                      ? {
                          title: context.zh?.title ?? context.title,
                          body: context.zh ? [excerpt(context)] : context.body,
                          remove: detach,
                        }
                      : undefined
                  }
                  source={(source, label) => (
                    <button
                      className={assistantStyles.link}
                      onClick={() => openSource(source)}
                    >
                      {label}
                      <ArrowUpRight size={14} />
                    </button>
                  )}
                  journal={journal}
                />
              )}
            </>
          )}

          {page === 7 && <MemoryCenter refresh={refresh} />}
          {page === 6 && (
            <div className="stack">
              {modelConfig && (
                <GrowthSettings
                  growth={growth}
                  model={modelConfig}
                  onModelChange={setModelConfig}
                  onFirstRun={() => go(0)}
                  themes={s.themes?.length ? s.themes : defaultThemes}
                />
              )}
              <Account username={username} />
              <section className="box settings">
                <div className="row spread">
                  <h2>公开前庭与个人名片</h2>
                  <button
                    className="plain"
                    onClick={() => setPreviewCourtyard(true)}
                  >
                    <Eye size={16} />
                    预览公开前庭
                  </button>
                </div>
                <p>
                  访客未登录时只看到前庭名片、长期母题与你主动设为“公开”的定见/诗文，无任何社交评论干扰。
                </p>
                <label>
                  你的称呼（前庭与书房共用）
                  <input
                    maxLength={12}
                    value={name}
                    onChange={(e) => rename(e.target.value)}
                  />
                </label>
                <label>
                  前庭治学与行事自述（240 字内）
                  <textarea
                    rows={3}
                    maxLength={240}
                    className="settings-textarea"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                  />
                </label>
                <label>
                  长期探索母题（用中文逗号分隔，最多 12 项）
                  <input
                    className="settings-wide-input"
                    maxLength={320}
                    value={themesText}
                    onChange={(e) => setThemesText(e.target.value)}
                  />
                </label>
                <button
                  disabled={!name.trim()}
                  className="primary"
                  onClick={() => {
                    const parsedThemes = themesText
                      .split(/[，,、\n]+/)
                      .map((t) => t.trim().slice(0, 40))
                      .filter(Boolean)
                      .slice(0, 12);
                    void save(
                      {
                        name: name.trim(),
                        bio: bio.trim() || defaultBio,
                        themes: parsedThemes.length
                          ? parsedThemes
                          : defaultThemes,
                      },
                      "已更新前庭名片与称呼",
                    );
                  }}
                >
                  保存名片设置
                </button>
              </section>

              <section className="box settings">
                <h2>书房数据与备份</h2>
                <p>
                  笔记、私人藏书、阅读进度和最近 80 次推演存储在书房的 SQLite
                  数据库。导出文件含私密笔记和行动反馈，不含独立保存的长期目标、AI
                  判断或模型密钥。请妥善保管。
                </p>
                <button
                  className="plain"
                  onClick={() => {
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(
                      new Blob([JSON.stringify(s, null, 2)], {
                        type: "application/json",
                      }),
                    );
                    a.download = "知行-" + day + ".json";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
                  }}
                >
                  <Download size={16} />
                  导出个人数据
                </button>
              </section>
            </div>
          )}
        </div>
      </main>

      {modal && (
        <Modal
          key={modal}
          title={
            (
              {
                search: "搜索知行",
                read: "专题研读 · " + article.tag,
                note: draft?.id ? "推演与修订" : "记录问题与思考",
                lesson: c[0],
                addArticle: "收入私人藏书",
              } as Record<string, string>
            )[modal]
          }
          close={close}
        >
          {modal === "search" && (
            <>
              <input
                type="search"
                autoFocus
                placeholder="搜索藏书、学习路径、问题与定见"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {hits.length ? hits : <p>没有匹配的内容，换个关键词试试。</p>}
            </>
          )}

          {modal === "addArticle" && (
            <div className="note-form">
              <div className="note-grid">
                <input
                  autoFocus
                  maxLength={120}
                  placeholder="篇名（如：《史记·货殖列传》节选 / 定风波 / 定价实验报告）"
                  value={bookDraft.title}
                  onChange={(e) =>
                    setBookDraft({ ...bookDraft, title: e.target.value })
                  }
                />
                <input
                  maxLength={24}
                  placeholder="分类标签（如：历史与经济）"
                  value={bookDraft.tag}
                  onChange={(e) =>
                    setBookDraft({ ...bookDraft, tag: e.target.value })
                  }
                />
              </div>
              <input
                maxLength={200}
                placeholder="一句话导读（选填）"
                value={bookDraft.desc}
                onChange={(e) =>
                  setBookDraft({ ...bookDraft, desc: e.target.value })
                }
              />
              <textarea
                maxLength={12000}
                placeholder="粘贴或写下正文，按换行分段…"
                value={bookDraft.text}
                onChange={(e) =>
                  setBookDraft({ ...bookDraft, text: e.target.value })
                }
              />
              <input
                maxLength={240}
                placeholder="留给自己的思考题（选填，如：这段史料背后的利益结构是什么？）"
                value={bookDraft.ask}
                onChange={(e) =>
                  setBookDraft({ ...bookDraft, ask: e.target.value })
                }
              />
              <div className="row spread">
                <small>私人藏书仅存于内院，不会对外公开</small>
                <button
                  className="primary"
                  disabled={!bookDraft.title.trim() || !bookDraft.text.trim()}
                  onClick={storeCustomArticle}
                >
                  保存至藏书
                </button>
              </div>
            </div>
          )}

          {modal === "read" && (
            <article>
              <h2>
                {article.zh?.title ?? article.title}
                <span className="row" style={{ gap: 6 }}>
                  {article.customId && (
                    <button
                      className="icon"
                      title="移出藏书"
                      aria-label="移出藏书"
                      onClick={async () => {
                        if (
                          confirm("移除这篇藏书及直接引用它的成长判断？") &&
                          (await save(
                            {
                              library: (s.library || []).filter(
                                (x) => x.id !== article.customId,
                              ),
                            },
                            "已移出藏书",
                          ))
                        )
                          open("");
                      }}
                    >
                      <Trash2 />
                    </button>
                  )}
                  {star(article)}
                </span>
              </h2>
              <ReaderSource article={article} />
              <ReadingBody article={article} key={article.title} />
              <CompareReading article={article} />
              <blockquote>{article.ask}</blockquote>
              <Recall
                text={[article.title, excerpt(article)].join("\n")}
                notes={s.notes.filter((n) => n.source === article.title)}
                open={(n) => discuss(n, article)}
              />
              <Jot
                discuss={(n) => discuss(n, article)}
                key={article.title}
                {...jot("read:" + article.title)}
                source={article.title}
                notes={s.notes}
                submit={privateNote}
                reading
              />
              <div className="row actions">
                <button
                  className="primary"
                  onClick={() =>
                    expandNote("read:" + article.title, article.title)
                  }
                >
                  <PenLine size={16} />
                  展开完整笔记
                </button>
                <button
                  className="plain"
                  onClick={() =>
                    askWith(
                      jot("read:" + article.title).draft.body.trim() ||
                        "这篇文章想说明什么？请结合文章里的例子解释。",
                      "阅读",
                      article,
                    )
                  }
                >
                  <Sparkles size={16} />
                  就这篇问
                </button>
              </div>
              {s.notes
                .filter((n) => n.source === article.title)
                .map((n) => note(n, true))}
            </article>
          )}

          {modal === "note" && draft && (
            <div className="note-form">
              {tabs(kinds, draft.kind, (kind) => {
                setDraft({ ...draft, kind });
                if (["问题", "观点", "复盘"].includes(kind)) setShowChain(true);
              })}
              {draft.id &&
                !draft.public &&
                JSON.stringify(draft) === JSON.stringify(baseline.current) && (
                  <div className={desk.noteActions}>
                    <button
                      className="link"
                      onClick={() =>
                        discuss(
                          draft,
                          origin.current?.modal === "read"
                            ? article
                            : undefined,
                        )
                      }
                    >
                      <Sparkles size={15} />
                      讨论这条思考
                    </button>
                    <button
                      className="link"
                      onClick={() => studyFromNote(draft)}
                    >
                      {draft.study ? "继续学习" : "按主题学习"}
                    </button>
                  </div>
                )}
              {draft.source && (
                <small>
                  关联出处 ·{" "}
                  {noteArticle(draft, allArticles)?.zh?.title ?? draft.source}
                </small>
              )}
              {draft.id && reviews.has(draft.id) && (
                <p className="daily-guide">
                  关联复盘 · {reviews.get(draft.id)?.body}
                </p>
              )}

              {draft.kind === "节奏" && (
                <p className="daily-guide">
                  慢半拍觉察：此刻急着推进或想催进度的事，哪一步是真正阻塞全局的瓶颈，哪一步只是“想马上划掉清单”的急性子惯性？如果缓半天，用对齐边界代替催促，该怎么开口？
                </p>
              )}
              {draft.kind === "诗文" && (
                <p className="daily-guide">
                  宋词古意或短诗散文：先克制形容心情的词，只写景物、动作与留白；放一晚再读出声，删掉多余的解释。
                </p>
              )}
              {draft.followUpId?.startsWith("agent:") &&
                s.notes
                  .filter((note) => note.id === draft.followUpId)
                  .map((item) => (
                    <blockquote key={item.id}>
                      {item.body}
                      <br />
                      验证标准 · {item.hypothesis}
                    </blockquote>
                  ))}
              {draft.kind === "复盘" && draft.source === today.source && (
                <p className="daily-guide">{reflectionPrompt}</p>
              )}

              <div className="note-grid">
                <input
                  maxLength={120}
                  placeholder={
                    draft.kind === "诗文"
                      ? "篇名 / 词牌（选填）"
                      : "一句话标题（选填，公开到前庭时作为题目）"
                  }
                  value={draft.title || ""}
                  onChange={(e) =>
                    setDraft({ ...draft, title: e.target.value })
                  }
                />
                <select
                  aria-label="所属领域"
                  value={draft.domain || domains[0]}
                  onChange={(e) =>
                    setDraft({ ...draft, domain: e.target.value })
                  }
                >
                  {domains.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                autoFocus
                maxLength={12000}
                placeholder={
                  draft.kind === "问题"
                    ? "想弄懂什么？写下问题，或描述一个困惑…"
                    : "写下你的核心观察与论证（Ctrl/⌘ + Enter 快速存入内院）…"
                }
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter")
                    void storeNote();
                }}
              />

              <button
                type="button"
                className="link chain-toggle"
                onClick={() => setShowChain(!showChain)}
              >
                <Layers size={14} />
                {showChain
                  ? "收起判断力闭环（验证思路 · 诚实复盘 · 一句话定见）"
                  : "展开判断力闭环（验证思路 · 诚实复盘 · 一句话定见）"}
              </button>

              {showChain && (
                <div className="judgment-chain">
                  <label>
                    <span>
                      验证思路 / 先验假设{" "}
                      <small>（仅留内院，可从技术·产品·商业设证伪条件）</small>
                    </span>
                    <textarea
                      rows={2}
                      maxLength={4000}
                      placeholder="我的假设是什么？用什么最小实验或数据能推翻它？"
                      value={draft.hypothesis || ""}
                      onChange={(e) =>
                        setDraft({ ...draft, hypothesis: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    <span>
                      实践结果与诚实复盘{" "}
                      <small>（仅留内院，猜错了也坦然记下原因）</small>
                    </span>
                    <textarea
                      rows={2}
                      maxLength={4000}
                      placeholder="验证结果如何？哪里判断准了，哪里被现实打脸了？"
                      value={draft.outcome || ""}
                      onChange={(e) =>
                        setDraft({ ...draft, outcome: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    <span>
                      一句话定见{" "}
                      <small>（一针见血的结论；若公开，将作为前庭提要）</small>
                    </span>
                    <input
                      maxLength={600}
                      placeholder="删掉所有铺垫，把最终结论浓缩成一两句有分量的话"
                      value={draft.takeaway || ""}
                      onChange={(e) =>
                        setDraft({ ...draft, takeaway: e.target.value })
                      }
                    />
                  </label>
                </div>
              )}

              <div className="publish-panel">
                <label className="publish-check">
                  <input
                    type="checkbox"
                    checked={!!draft.public}
                    onChange={(e) =>
                      setDraft({ ...draft, public: e.target.checked })
                    }
                  />
                  <span>
                    陈列至「公开前庭」
                    <small>
                      （公开内容包括标题、一句话定见和正文。验证思路与失败复盘不在前庭展示）
                    </small>
                  </span>
                </label>

                {draft.public && !draftSettled && !previouslyPublic && (
                  <div className="settle-box">
                    <p>
                      <Hourglass size={14} />
                      <strong>慢半拍 · 隔夜沉淀提示：</strong>
                      这条记录写下尚不足 12
                      小时。建议先存入内院放一晚，隔日重读、删去三句多余解释后再公开，让说出去的每句话都有分量。
                    </p>
                    <label className="publish-check">
                      <input
                        type="checkbox"
                        checked={overrideSettle}
                        onChange={(e) => setOverrideSettle(e.target.checked)}
                      />
                      <span>这是已反复推敲成熟的旧作/定稿，确认直接公开</span>
                    </label>
                  </div>
                )}
              </div>

              <div className="row spread">
                <small>
                  {draft.body.length} 字 ·{" "}
                  {draft.public ? "公开于前庭" : "私密存内院"}
                </small>
                <div className="row" style={{ gap: 8 }}>
                  {draft.id && (
                    <button
                      className="icon"
                      title="删除记录"
                      onClick={async () => {
                        if (
                          confirm(
                            "删除这条记录及直接引用它的成长判断？其他手写记录会保留。",
                          ) &&
                          (await save(
                            { notes: s.notes.filter((x) => x.id !== draft.id) },
                            "记录已删除",
                          ))
                        )
                          open("");
                      }}
                    >
                      <Trash2 />
                    </button>
                  )}
                  {draft.public && !draftSettled && !previouslyPublic && (
                    <button
                      type="button"
                      className="plain"
                      disabled={!draft.body.trim()}
                      onClick={() => void storeNote(true)}
                    >
                      先存内院沉淀
                    </button>
                  )}
                  <button
                    className="primary"
                    disabled={
                      !draft.body.trim() ||
                      (!!draft.public &&
                        !draftSettled &&
                        !previouslyPublic &&
                        !overrideSettle)
                    }
                    onClick={() => void storeNote()}
                  >
                    {draft.public ? "定稿并公开" : "保存至内院"}
                  </button>
                  {!draft.public && (
                    <button
                      className="plain"
                      disabled={!draft.body.trim()}
                      onClick={() => void storeNote(true, true)}
                    >
                      保存并讨论
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {modal === "lesson" && (
            <article>
              {tabs(
                [0, 1, 2].map(
                  (n) =>
                    "练习 " +
                    (n + 1) +
                    (s.done.includes(ci + "-" + n) ? " ✓" : ""),
                ),
                "练习 " + (li + 1) + (s.done.includes(key) ? " ✓" : ""),
                (x) => learn([ci, Number(x[3]) - 1]),
              )}
              <h2>{c[1 + 2 * li]}</h2>
              <p>{c[2 + 2 * li]}</p>
              <Jot
                key={key}
                {...jot("lesson:" + key)}
                lesson
                initialKind={professionalCourses.has(c[0]) ? "复盘" : "诗文"}
                source={c[0] + " · " + c[1 + 2 * li]}
                notes={s.notes}
                submit={privateNote}
              />
              <div className="row actions">
                <button
                  className="plain"
                  onClick={() =>
                    expandNote(
                      "lesson:" + key,
                      c[0] + " · " + c[1 + 2 * li],
                      professionalCourses.has(c[0]) ? "复盘" : "诗文",
                    )
                  }
                >
                  <PenLine size={16} />
                  展开完整笔记
                </button>
                <button
                  className="primary"
                  disabled={s.done.includes(key)}
                  onClick={async () => {
                    if (
                      await save(
                        {
                          done: [...s.done, key],
                          focus: c[0],
                          plan: today.plan,
                        },
                        "已记录研习足迹",
                      )
                    )
                      open("");
                  }}
                >
                  <Check size={16} />
                  {s.done.includes(key) ? "已研习" : "完成本节研习"}
                </button>
              </div>
              {s.notes
                .filter((n) => n.source === c[0] + " · " + c[1 + 2 * li])
                .map((n) => note(n))}
            </article>
          )}
          {toast && <p role="status">{toast}</p>}
          {status === "conflict" && (
            <p>其他页面已更新。请复制要保留的文字再刷新。</p>
          )}
        </Modal>
      )}

      {status === "conflict" ? (
        <button className="toast" onClick={() => location.reload()}>
          其他页面已更新。请保留草稿后点此刷新
        </button>
      ) : (
        toast &&
        !modal && (
          <div role="status" className="toast">
            {toast}
          </div>
        )
      )}
    </div>
  );
}
