"use client";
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
} from "lucide-react";
import { ModelSettings } from "./model-settings";
import { useSession, privateFetch } from "./session";
import { Access, Account } from "./access";
import { articles, courses, paces, verses, type Article } from "../lib/content";
import { dailyPlan, pickCourse } from "../lib/daily";
import type { Note } from "../lib/state";
const pages = ["今日", "感知", "学习", "思考", "成长", "知行助手", "设置"];
const icons = [
  Sun,
  Compass,
  BookOpen,
  NotebookPen,
  ChartNoAxesColumn,
  Sparkles,
  Settings2,
];
const paceIcons = [Leaf, BookOpen, Mountain];
const tags = ["全部", ...new Set(articles.map((a) => a.tag)), "已收藏"];
const kinds = ["随想", "问题", "观点", "复盘"];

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
  const { s, status, save, say, toast, modelConfig, setModelConfig } =
    useSession();
  const online = modelConfig?.enabled;
  const [page, setPage] = useState(0),
    [mobile, setMobile] = useState(false),
    [mini, collapse] = useState(false);
  const [now, setNow] = useState<Date | null>(null),
    [modal, open] = useState(""),
    [filter, tag] = useState("全部"),
    [kindFilter, setKindFilter] = useState("全部");
  const [article, read] = useState<Article>(articles[0]),
    [lesson, learn] = useState([0, 0]),
    [draft, setDraft] = useState<Note | null>(null);
  const [query, search] = useState(""),
    [q, ask] = useState(""),
    [waiting, wait] = useState(false),
    [context, attach] = useState<Article | null>(null),
    [name, rename] = useState("");
  const [rotation, rotate] = useState(0);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    rename(s.name);
  }, [s.name]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobile(false);
      if (!modal && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search("");
        open("search");
      }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [modal]);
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
  const today = dailyPlan(s, now);
  const { day, pace } = today;
  const reflectionPrompt = [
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
  ][today.course];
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
    setPage(i);
    setMobile(false);
    open("");
    window.scrollTo(0, 0);
    tag("全部");
    setKindFilter("全部");
    if (i === 6) rename(s.name);
  }
  function start(a: Article) {
    attach(null);
    read(a);
    open("read");
    if (!s.read.includes(a.title)) void save({ read: [...s.read, a.title] });
  }
  function record(src = "", n?: Note) {
    setDraft(
      n || { id: "", kind: "随想", body: "", source: src, time: Date.now() },
    );
    open("note");
  }
  function close() {
    if (
      modal === "note" &&
      draft &&
      draft.body.trim() !==
        (s.notes.find((n) => n.id === draft.id)?.body || "") &&
      !confirm("放弃未保存的文字？")
    )
      return;
    open("");
  }
  async function storeNote() {
    if (!draft?.body.trim()) return;
    const n = {
      ...draft,
      body: draft.body.trim(),
      id: draft.id || crypto.randomUUID(),
      time: Date.now(),
    };
    if (
      await save(
        { notes: [n, ...s.notes.filter((x) => x.id !== n.id)] },
        "已保存到思考",
      )
    )
      open("");
  }
  function star(a: Article) {
    const active = s.stars.includes(a.title);
    return (
      <button
        title={active ? "取消收藏" : "收藏"}
        aria-label={active ? "取消收藏" : "收藏"}
        className={"icon star " + (active ? "active" : "")}
        onClick={() =>
          save(
            {
              stars: active
                ? s.stars.filter((x) => x !== a.title)
                : [...s.stars, a.title],
            },
            active ? "已取消收藏" : "已加入感知 · 已收藏",
          )
        }
      >
        <Bookmark fill={active ? "currentColor" : "none"} />
      </button>
    );
  }
  function item(a: Article) {
    return (
      <div key={a.title} className="item">
        <button className="story" onClick={() => start(a)}>
          <span className={"art a" + a.img} />
          <span className="summary">
            <span className="meta">
              <b className={"label c" + a.img}>{a.tag}</b>
              <Clock3 />
              {a.body.length} 分钟{s.read.includes(a.title) && " · 已读"}
            </span>
            <strong>{a.title}</strong>
            <span className="desc">{a.desc}</span>
          </span>
        </button>
        {star(a)}
      </div>
    );
  }
  const prompt = [
    "帮我安排今天的学习",
    "怎样评估 Agent 的长期记忆？",
    "从心理学看酒店预订决策",
  ];
  async function send(t: string) {
    if (!t.trim() || waiting) return;
    wait(true);
    ask(t);
    go(5);
    try {
      const res = await privateFetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          q: t.trim(),
          modelVersion: modelConfig?.version,
          pace,
          topic: context?.title || "",
          material: context?.body.join("\n") || "",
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
        ask("");
        attach(null);
      }
    } catch {
      say("助手暂时没有回应，请检查模型设置后重试");
    } finally {
      wait(false);
    }
  }
  function chatBox(full = false) {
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
            <button className="icon" title="展开对话" onClick={() => go(5)}>
              <ArrowUpRight />
            </button>
          )}
        </div>
        <p>
          {context
            ? "正在伴读《" + context.title + "》"
            : online
              ? "想从哪个问题开始？"
              : [
                  "读一篇短文，留一个好问题。",
                  "今天想深入了解什么？",
                  "选一个问题，试着做一次小实验。",
                ][pace]}
        </p>
        <div className="suggest">
          {(context
            ? ["这篇文章有什么实践方法？", "帮我安排今天的学习"]
            : prompt
          ).map((t) => (
            <button key={t} disabled={waiting} onClick={() => send(t)}>
              {t}
              <ArrowUpRight size={15} />
            </button>
          ))}
        </div>
        {context && (
          <button className="link" onClick={() => attach(null)}>
            取消关联文章
          </button>
        )}
        <form
          className="ask"
          onSubmit={(e) => {
            e.preventDefault();
            send(q);
          }}
        >
          <input
            maxLength={2000}
            value={q}
            disabled={waiting}
            onChange={(e) => ask(e.target.value)}
            placeholder={waiting ? "正在思考…" : "与知行聊聊…"}
          />
          <button disabled={!q.trim() || waiting} aria-label="发送">
            <ArrowUp size={18} />
          </button>
        </form>
        {full && (
          <small>
            {online
              ? "发送时仅提交本次问题、精力档位与当前关联文章。"
              : "当前按关键词匹配内置练习。点击“接入模型”可切换到个人 API。"}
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
    record(today.source, today.reflection);
    if (!today.reflection) setDraft((d) => d && { ...d, kind: "复盘" });
  }
  function course(i: number) {
    const C = [Brain, Code2, Library, Mountain][i % 4];
    return (
      <button className="course" key={i} onClick={() => lessonOpen(i)}>
        <span className={"courseIcon c" + (i % 4)}>
          <C />
        </span>
        <div>
          <b>{courses[i][0]}</b>
          <small>
            {completed(i) === 3
              ? "已完成 · 再练一次"
              : courses[i][1 + next(i) * 2]}
          </small>
        </div>
        <span className="progress">{completed(i)}/3</span>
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
            className={x === active ? "chosen" : ""}
            onClick={() => fn(x)}
          >
            {x}
          </button>
        ))}
      </div>
    );
  }
  function note(n: Note) {
    return (
      <button key={n.id} className="entry" onClick={() => record("", n)}>
        <small>
          {n.kind}　{clock(n.time)}
        </small>
        <p>{n.body}</p>
        {n.source && <small>来自 · {n.source}</small>}
      </button>
    );
  }
  const shown = articles.filter(
    (a) =>
      filter === "全部" ||
      a.tag === filter ||
      (filter === "已收藏" && s.stars.includes(a.title)),
  );
  const notes = s.notes.filter(
    (n) => kindFilter === "全部" || n.kind === kindFilter,
  );
  const [ci, li] = lesson,
    c = courses[ci],
    key = ci + "-" + li;
  const arrangement = [
    [3, 2, 5, 0, 1, 4],
    [0, 1, 2, 3, 4, 5],
    [4, 1, 0, 2, 5, 3],
  ][pace];
  const ids = courses
    .map((_, i) => i)
    .sort(
      (a, b) =>
        Number(s.focus === courses[b][0]) - Number(s.focus === courses[a][0]) ||
        Number(completed(b) % 3 > 0) - Number(completed(a) % 3 > 0) ||
        completed(a) - completed(b),
    );
  const match = (txt: string) =>
    txt.toLowerCase().includes(query.trim().toLowerCase());
  const hits = [
    ...articles.filter((a) => match(JSON.stringify(a))).map(item),
    ...ids.filter((i) => match(courses[i].join(" "))).map(course),
    ...s.notes.filter((n) => match(n.body + n.source + n.kind)).map(note),
  ];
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
      <aside>
        <button onClick={() => go(0)} aria-label="知行首页">
          <Brand />
        </button>
        <nav>
          {pages.slice(0, 6).map((x, i) => {
            const I = icons[i];
            return (
              <button
                title={x}
                aria-label={x}
                key={x}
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
            title="设置"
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
      <main>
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
            aria-label="菜单"
            onClick={() => setMobile(true)}
          >
            <Menu />
          </button>
          <strong>{pages[page]}</strong>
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
          <button className="primary" onClick={() => record()}>
            <Plus size={17} />
            快速记录
          </button>
        </header>
        <div className="inner" key={page}>
          {page === 0 && (
            <>
              <section className="hero">
                <div className="date">
                  <CalendarDays size={15} />
                  {date}
                  <i />
                  农历{lunarDate}
                </div>
                <h1>
                  {greeting}，{s.name}
                  <span className="seal">日新</span>
                </h1>
                <div className="poem">
                  {verse} <small>—— {poet}</small>
                </div>
                <div className="paces">
                  {paces.map((x, i) => {
                    const I = paceIcons[i];
                    return (
                      <button
                        key={i}
                        aria-pressed={pace === i}
                        onClick={() => {
                          rotate(0);
                          save(
                            { day, pace: i },
                            [
                              "约 10 分钟 · 轻松练习",
                              "约 30 分钟 · 专注一个主题",
                              "约 60 分钟 · 动手验证",
                            ][i],
                          );
                        }}
                      >
                        <I size={16} />
                        {x}
                      </button>
                    );
                  })}
                </div>
              </section>
              <div className="columns">
                <div className="stack">
                  <section className="box daily" aria-label="今日练习">
                    <div className="row spread">
                      <h2>
                        <CalendarDays />
                        今日练习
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
                        {courses.map(([name], i) => (
                          <option key={name} value={i}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="daily-meta" aria-live="polite">
                      {today.weekend ? "周末" : hour >= 18 ? "今晚" : "今天"} ·
                      约 {today.minutes} 分钟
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
                          "挑一个细节试一试。今天做到这里就好。",
                          "练习 20 分钟，留 10 分钟用自己的话写下来。",
                          "练习 30 分钟，换个例子再试 20 分钟，最后用 10 分钟比较两次结果。",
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
                  <section className="box selected">
                    <div className="row spread">
                      <h2>
                        <Compass />
                        今日精选
                      </h2>
                      <button
                        className="link"
                        onClick={() => rotate(rotation ? 0 : 3)}
                      >
                        <RefreshCw size={14} />
                        换一组
                      </button>
                    </div>
                    {arrangement
                      .slice(rotation, rotation + 3)
                      .map((i) => item(articles[i]))}
                    <button className="more" onClick={() => go(1)}>
                      探索更多内容 <ArrowRight size={15} />
                    </button>
                  </section>
                  <section className="box">
                    {heading("最近思考", 3)}
                    {s.notes.length ? (
                      s.notes.slice(0, 2).map(note)
                    ) : (
                      <button className="entry" onClick={() => record()}>
                        <PenLine size={16} /> 记下此刻的想法…
                      </button>
                    )}
                  </section>
                </div>
                <div className="stack">
                  {chatBox()}
                  <section className="box">
                    {heading("继续学习", 2)}
                    {ids.slice(0, 3).map(course)}
                  </section>
                </div>
              </div>
            </>
          )}
          {page === 1 && (
            <section className="box">
              <h2>感知世界</h2>
              <p className="muted">专题短读 · 内置选编，非实时资讯</p>
              {tabs(tags, filter, tag)}
              {shown.map(item)}
              {!shown.length && (
                <p>点击文章旁的书签，把想再读的内容留在这里。</p>
              )}
            </section>
          )}
          {page === 2 && (
            <section className="box">
              <h2>学习路径</h2>
              <p className="muted">
                每个方向有三次练习。选一个主题，从上次停下的地方继续。
              </p>
              <div className="tracks">{ids.map(course)}</div>
            </section>
          )}
          {page === 3 && (
            <section className="box">
              <div className="row spread">
                <h2>我的思考</h2>
                <button className="link" onClick={() => record()}>
                  <PenLine size={16} />
                  写一笔
                </button>
              </div>
              {tabs(["全部", ...kinds], kindFilter, setKindFilter)}
              {notes.map(note)}
              {!notes.length && (
                <div className="empty">
                  <Feather />
                  <p>什么问题，值得过一周再想一次？</p>
                  <button className="primary" onClick={() => record()}>
                    记录想法
                  </button>
                </div>
              )}
            </section>
          )}
          {page === 4 && (
            <div className="stack">
              <section className="box">
                <h2>成长足迹</h2>
                <div className="stats">
                  {[
                    s.read.length,
                    s.done.length,
                    s.notes.length,
                    s.stars.length,
                  ].map((v, i) => (
                    <div key={i}>
                      <strong>{v}</strong>
                      {
                        [
                          "读过的文章",
                          "完成的练习",
                          "留下的思考",
                          "收藏的内容",
                        ][i]
                      }
                    </div>
                  ))}
                </div>
                <h3>本周回顾</h3>
                <p>
                  过去七天留下了{" "}
                  {
                    s.notes.filter((n) => now.getTime() - n.time < 604800000)
                      .length
                  }{" "}
                  条思考。哪一个想法已经进入你的工作或生活？
                </p>
                <button
                  className="primary"
                  onClick={() => {
                    record();
                    setDraft((d) => d && { ...d, kind: "复盘" });
                  }}
                >
                  写下复盘
                </button>
              </section>
              <section className="box">
                <h2>学习进度</h2>
                {ids.map(course)}
              </section>
            </div>
          )}
          {page === 5 && (
            <div className="stack">
              {chatBox(true)}
              {s.chat.length > 0 && (
                <section className="box">
                  <div className="row spread">
                    <h2>对话记录</h2>
                    <button
                      className="link"
                      onClick={() =>
                        confirm("清空本机对话记录？") && save({ chat: [] })
                      }
                    >
                      清空记录
                    </button>
                  </div>
                  {s.chat.map((m, i) => (
                    <div className="exchange" key={i}>
                      <strong>{m.question}</strong>
                      <p>{m.answer}</p>
                      <small>{m.by}</small>
                    </div>
                  ))}
                </section>
              )}
            </div>
          )}
          {page === 6 && (
            <div className="stack">
              <Account username={username} />
              {modelConfig && (
                <ModelSettings info={modelConfig} changed={setModelConfig} />
              )}
              <section className="box settings">
                <h2>个人设置</h2>
                <label>
                  你的称呼
                  <input
                    maxLength={12}
                    value={name}
                    onChange={(e) => rename(e.target.value)}
                  />
                </label>
                <button
                  disabled={!name.trim()}
                  className="primary"
                  onClick={() => save({ name: name.trim() }, "已更新称呼")}
                >
                  保存称呼
                </button>
                <h3>本机数据</h3>
                <p>
                  笔记、偏好、阅读进度和最近 80 次问答存储在本机 SQLite
                  数据库。导出文件包含私人内容，请妥善保管。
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
                read: "专题短读 · " + article.tag,
                note: draft?.id ? "编辑记录" : "快速记录",
                lesson: c[0],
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
                placeholder="搜索文章、学习路径与笔记"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {hits.length ? hits : <p>没有匹配的内容，换个关键词试试。</p>}
            </>
          )}
          {modal === "read" && (
            <article>
              <h2>
                {article.title}
                {star(article)}
              </h2>
              {article.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
              <blockquote>{article.ask}</blockquote>
              <div className="row actions">
                <button
                  className="primary"
                  onClick={() => record(article.title)}
                >
                  <PenLine size={16} />
                  写下思考
                </button>
                <button
                  className="plain"
                  onClick={() => {
                    attach(article);
                    go(5);
                  }}
                >
                  <Sparkles size={16} />
                  与知行讨论
                </button>
              </div>
              {s.notes.filter((n) => n.source === article.title).map(note)}
            </article>
          )}
          {modal === "note" && draft && (
            <>
              {tabs(kinds, draft.kind, (kind) => setDraft({ ...draft, kind }))}
              {draft.source && <p>来自 · {draft.source}</p>}
              {draft.kind === "复盘" && draft.source === today.source && (
                <p className="daily-guide">{reflectionPrompt}</p>
              )}
              <textarea
                autoFocus
                maxLength={12000}
                placeholder="此刻，想记下什么？"
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter")
                    storeNote();
                }}
              />
              <div className="row spread">
                <small>{draft.body.length} 字</small>
                {draft.id && (
                  <button
                    className="icon"
                    title="删除记录"
                    onClick={async () => {
                      if (
                        confirm("确定删除这条记录？") &&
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
                <button
                  className="primary"
                  disabled={!draft.body.trim()}
                  onClick={storeNote}
                >
                  保存记录
                </button>
              </div>
            </>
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
              <div className="row actions">
                <button
                  className="plain"
                  onClick={() => record(c[0] + " · " + c[1 + 2 * li])}
                >
                  <PenLine size={16} />
                  写笔记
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
                        "练习已完成",
                      )
                    )
                      open("");
                  }}
                >
                  <Check size={16} />
                  {s.done.includes(key) ? "已完成" : "完成练习"}
                </button>
              </div>
              {s.notes
                .filter((n) => n.source === c[0] + " · " + c[1 + 2 * li])
                .map(note)}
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
