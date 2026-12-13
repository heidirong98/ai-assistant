"use client";
import { Cover } from "./cover";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  BookOpen,
  Brain,
  ChevronRight,
  Clock3,
  Code2,
  Compass,
  Feather,
  Layers,
  Library,
  LockKeyhole,
  Mountain,
  Sparkles,
  X,
} from "lucide-react";
import type { PublicEntry, PublicProfile } from "../lib/state";
import {
  articles,
  courses,
  defaultBio,
  defaultThemes,
  verses,
  type Article,
} from "../lib/content";

const fallbackProfile: PublicProfile = {
  name: "行者",
  bio: defaultBio,
  themes: defaultThemes,
  entries: [],
};

const professionalCourses = new Set([
  "AI Agent 工程",
  "酒店商业",
  "认知心理学",
  "社会经济学",
]);

const formatDay = (ms: number) =>
  new Date(ms).toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

export function Courtyard({
  brand,
  profile: initialProfile,
  authMode = "login",
  onEnterStudy,
  isOwnerPreview = false,
}: {
  brand: ReactNode;
  profile?: PublicProfile;
  authMode?: "setup" | "login" | "locked";
  onEnterStudy: () => void;
  isOwnerPreview?: boolean;
}) {
  const [profile, setProfile] = useState<PublicProfile>(
    initialProfile || fallbackProfile,
  );
  const [loading, setLoading] = useState(!initialProfile);
  const [domain, setDomain] = useState("全部");
  const [articleTag, setArticleTag] = useState("全部");
  const [readingEntry, setReadingEntry] = useState<PublicEntry | null>(null);
  const [readingArticle, setReadingArticle] = useState<Article | null>(null);
  const [previewCourse, setPreviewCourse] = useState<number | null>(null);
  const [previewLesson, setPreviewLesson] = useState(0);
  const [versePair, setVersePair] = useState<string[]>(verses[0]);

  useEffect(() => {
    setVersePair(verses[new Date().getDay()]);
  }, []);

  useEffect(() => {
    if (initialProfile) {
      setProfile(initialProfile);
      setLoading(false);
      return;
    }
    let active = true;
    fetch("/api/public", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : fallbackProfile))
      .then((data: PublicProfile) => {
        if (active) {
          setProfile(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialProfile]);

  useEffect(() => {
    if (!readingEntry && !readingArticle && previewCourse === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setReadingEntry(null);
        setReadingArticle(null);
        setPreviewCourse(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readingEntry, readingArticle, previewCourse]);

  const domainTabs = [
    "全部",
    ...new Set(profile.entries.map((e) => e.domain).filter(Boolean)),
  ];
  const shownEntries = profile.entries.filter(
    (e) => domain === "全部" || e.domain === domain,
  );
  const articleTags = ["全部", ...new Set(articles.map((a) => a.tag))];
  const shownArticles = articles.filter(
    (a) => articleTag === "全部" || a.tag === articleTag,
  );

  const proCourseIds = courses
    .map((_, i) => i)
    .filter((i) => professionalCourses.has(courses[i][0]));
  const humCourseIds = courses
    .map((_, i) => i)
    .filter((i) => !professionalCourses.has(courses[i][0]));

  const enterLabel = isOwnerPreview
    ? "返回内院书房"
    : authMode === "setup"
      ? "初始化私人内院"
      : "步入私密内院";

  function renderCourseRow(i: number) {
    const C = [Brain, Code2, Library, Mountain][i % 4];
    return (
      <button
        className="course"
        key={i}
        onClick={() => {
          setPreviewCourse(i);
          setPreviewLesson(0);
        }}
      >
        <span className={"courseIcon c" + (i % 4)}>
          <C />
        </span>
        <div>
          <b>{courses[i][0]}</b>
          <small>
            {courses[i][1]} · {courses[i][3]} · {courses[i][5]}
          </small>
        </div>
        <span className="progress">公开试读</span>
        <ChevronRight size={15} />
      </button>
    );
  }

  return (
    <div className="courtyard">
      <header className="courtyard-head">
        <div className="courtyard-brand">
          {brand}
          <span className="courtyard-sub">公开前庭 · 免登录阅览</span>
        </div>
        <button
          className={isOwnerPreview ? "plain" : "primary"}
          onClick={onEnterStudy}
        >
          {isOwnerPreview ? (
            <>
              <ArrowLeft size={16} />
              {enterLabel}
            </>
          ) : (
            <>
              <LockKeyhole size={15} />
              {enterLabel}
            </>
          )}
        </button>
      </header>

      <div className="courtyard-main">
        <section className="hero courtyard-hero">
          <div className="date">
            外静内深 · 少言求实　
            <i />　{versePair[0]}（{versePair[1]}）
          </div>
          <h1>
            {profile.name}
            <span className="seal">求实</span>
          </h1>
          <p className="courtyard-bio">{profile.bio}</p>
          <div className="theme-list" aria-label="长期探索母题">
            {profile.themes.map((t) => (
              <span key={t} className="theme-chip">
                {t}
              </span>
            ))}
          </div>
        </section>

        <div className="courtyard-columns">
          <div className="stack">
            <section className="box courtyard-works">
              <div className="row spread">
                <h2>
                  <Feather />
                  主人的定见与诗文
                </h2>
                <small>
                  {loading
                    ? "展卷中…"
                    : profile.entries.length
                      ? `${profile.entries.length} 篇已定稿`
                      : "沉淀中"}
                </small>
              </div>
              <p className="muted">
                内院中的问题经实验验证与隔夜沉淀后，择优陈列于此；原始假设与失败复盘留存内院。
              </p>

              {domainTabs.length > 2 && (
                <div className="tabs">
                  {domainTabs.map((t) => (
                    <button
                      key={t}
                      className={t === domain ? "chosen" : ""}
                      onClick={() => setDomain(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}

              {shownEntries.length > 0 ? (
                <div className="courtyard-list">
                  {shownEntries.map((entry) => (
                    <article key={entry.id} className="courtyard-item">
                      <div className="meta">
                        <b className="label c0">{entry.domain}</b>
                        <span>{entry.kind}</span>
                        <span>·</span>
                        <span>{formatDay(entry.time)}</span>
                      </div>
                      <h3>
                        <button
                          className="courtyard-title"
                          onClick={() => setReadingEntry(entry)}
                        >
                          {entry.title}
                        </button>
                      </h3>
                      {entry.takeaway && (
                        <blockquote className="courtyard-takeaway">
                          {entry.takeaway}
                        </blockquote>
                      )}
                      <p className="courtyard-excerpt">
                        {entry.body.length > 180
                          ? entry.body.slice(0, 180) + "…"
                          : entry.body}
                      </p>
                      <button
                        className="link"
                        onClick={() => setReadingEntry(entry)}
                      >
                        <BookOpen size={14} />
                        展读全文
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="courtyard-note-hint">
                  <span>
                    尚无公开发布的定见。主人可在步入内院后，将验证成熟的想法或诗文勾选“陈列至公开前庭”。
                  </span>
                  {!isOwnerPreview && (
                    <button className="link" onClick={onEnterStudy}>
                      去内院写第一篇 →
                    </button>
                  )}
                </div>
              )}
            </section>

            <section className="box">
              <div className="row spread">
                <h2>
                  <Compass />
                  跨界专题选读（公开阅览）
                </h2>
                <small>{articles.length} 篇专题</small>
              </div>
              <p className="muted">
                覆盖 AI
                工程、商业决策、社会经济学、心理学与古典人文。访客可直接展读全文与思考题。
              </p>
              <div className="tabs">
                {articleTags.map((t) => (
                  <button
                    key={t}
                    className={t === articleTag ? "chosen" : ""}
                    onClick={() => setArticleTag(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {shownArticles.map((a) => (
                <div key={a.title} className="item">
                  <button
                    className="story"
                    onClick={() => setReadingArticle(a)}
                  >
                    <Cover article={a} />
                    <span className="summary">
                      <span className="meta">
                        <b className={"label c" + a.img}>{a.tag}</b>
                        <Clock3 />
                        {a.body.length} 分钟
                      </span>
                      <strong>{a.title}</strong>
                      <span className="desc">{a.desc}</span>
                    </span>
                  </button>
                </div>
              ))}
            </section>
          </div>

          <div className="stack">
            <section className="box assistant">
              <h2>
                <span className="orb">
                  <Sparkles size={20} />
                </span>
                前庭与内院边界
              </h2>
              <p>
                公开前庭供随时阅览专题、定见与跨界方法论；涉及个人成长轨迹与私密推演的能力需步入内院开启：
              </p>
              <ul className="courtyard-capabilities">
                <li>
                  <Layers size={15} />
                  <span>
                    <strong>判断力闭环</strong>
                    ：私密记录真问题、先验假设与失败复盘
                  </span>
                </li>
                <li>
                  <Sparkles size={15} />
                  <span>
                    <strong>跨职能参谋</strong>：技术 × 产品 ×
                    商业三重透镜推演与个人模型接入
                  </span>
                </li>
                <li>
                  <Library size={15} />
                  <span>
                    <strong>私人藏书与节奏觉察</strong>
                    ：自添史料案例、慢半拍沟通复盘
                  </span>
                </li>
              </ul>
              <button
                className="primary courtyard-enter-btn"
                onClick={onEnterStudy}
              >
                <LockKeyhole size={15} />
                {enterLabel}
              </button>
            </section>

            <section className="box">
              <h2>专业锤炼谱系</h2>
              <p className="muted">
                技术 × 产品 × 商业判断力练习（点击可试读题目）
              </p>
              {proCourseIds.map(renderCourseRow)}
            </section>

            <section className="box">
              <h2>精神涵泳谱系</h2>
              <p className="muted">读史、诗词、写作、书法与多语浸润</p>
              {humCourseIds.map(renderCourseRow)}
            </section>
          </div>
        </div>

        <footer className="courtyard-foot">
          无评论 · 无点赞 · 无寒暄 —— 唯留经得起时间检验的判断与文字
        </footer>
      </div>

      {readingEntry && (
        <div
          className="courtyard-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={readingEntry.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setReadingEntry(null);
          }}
        >
          <section className="sheet courtyard-reader">
            <div className="row spread">
              <div className="meta">
                <b className="label c0">{readingEntry.domain}</b>
                <span>{readingEntry.kind}</span>
                <span>·</span>
                <span>{formatDay(readingEntry.time)}</span>
              </div>
              <button
                aria-label="关闭"
                className="icon"
                onClick={() => setReadingEntry(null)}
              >
                <X />
              </button>
            </div>
            <article>
              <h2>{readingEntry.title}</h2>
              {readingEntry.takeaway && (
                <blockquote>{readingEntry.takeaway}</blockquote>
              )}
              {readingEntry.body
                .split("\n")
                .map((line, idx) =>
                  line.trim() ? <p key={idx}>{line}</p> : null,
                )}
            </article>
          </section>
        </div>
      )}

      {readingArticle && (
        <div
          className="courtyard-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={readingArticle.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setReadingArticle(null);
          }}
        >
          <section className="sheet courtyard-reader">
            <div className="row spread">
              <span className="meta">
                <b className={"label c" + readingArticle.img}>
                  {readingArticle.tag}
                </b>
                <span>公开专题短读</span>
              </span>
              <button
                aria-label="关闭"
                className="icon"
                onClick={() => setReadingArticle(null)}
              >
                <X />
              </button>
            </div>
            <article>
              <h2>{readingArticle.title}</h2>
              {readingArticle.body.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
              <blockquote>思考题：{readingArticle.ask}</blockquote>
              <div className="row actions">
                <button
                  className="primary"
                  onClick={() => {
                    setReadingArticle(null);
                    onEnterStudy();
                  }}
                >
                  <LockKeyhole size={15} />
                  步入内院，写下你的验证思路与思考
                </button>
              </div>
            </article>
          </section>
        </div>
      )}

      {previewCourse !== null && (
        <div
          className="courtyard-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={courses[previewCourse][0]}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewCourse(null);
          }}
        >
          <section className="sheet courtyard-reader">
            <div className="row spread">
              <strong>{courses[previewCourse][0]} · 公开试读</strong>
              <button
                aria-label="关闭"
                className="icon"
                onClick={() => setPreviewCourse(null)}
              >
                <X />
              </button>
            </div>
            <article>
              <div className="tabs">
                {[0, 1, 2].map((n) => (
                  <button
                    key={n}
                    className={n === previewLesson ? "chosen" : ""}
                    onClick={() => setPreviewLesson(n)}
                  >
                    练习 {n + 1}
                  </button>
                ))}
              </div>
              <h2>{courses[previewCourse][1 + 2 * previewLesson]}</h2>
              <p>{courses[previewCourse][2 + 2 * previewLesson]}</p>
              <div className="row actions">
                <button
                  className="primary"
                  onClick={() => {
                    setPreviewCourse(null);
                    onEnterStudy();
                  }}
                >
                  <LockKeyhole size={15} />
                  步入内院记录进度与复盘
                </button>
              </div>
            </article>
          </section>
        </div>
      )}
    </div>
  );
}
