"use client";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  BookOpen,
  Compass,
  Feather,
  LockKeyhole,
  X,
} from "lucide-react";
import type { PublicEntry, PublicProfile } from "../lib/state";
import { defaultBio, defaultThemes } from "../lib/content";

const fallbackProfile: PublicProfile = {
  name: "行者",
  bio: defaultBio,
  themes: defaultThemes,
  entries: [],
};

const formatDay = (ms: number) =>
  new Date(ms).toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

export function Courtyard({
  brand,
  profile: initialProfile,
  onEnterStudy,
  isOwnerPreview = false,
}: {
  brand: ReactNode;
  profile?: PublicProfile;
  onEnterStudy: () => void;
  isOwnerPreview?: boolean;
}) {
  const [profile, setProfile] = useState<PublicProfile>(
    initialProfile || fallbackProfile,
  );
  const [loading, setLoading] = useState(!initialProfile);
  const [domain, setDomain] = useState("全部");
  const [reading, setReading] = useState<PublicEntry | null>(null);

  useEffect(() => {
    if (!reading) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setReading(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reading]);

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

  const domainTabs = [
    "全部",
    ...new Set(profile.entries.map((e) => e.domain).filter(Boolean)),
  ];
  const shown = profile.entries.filter(
    (e) => domain === "全部" || e.domain === domain,
  );

  return (
    <div className="courtyard">
      <header className="courtyard-head">
        <div className="courtyard-brand">
          {brand}
          <span className="courtyard-sub">前庭 · 定见与诗文</span>
        </div>
        <button className="plain" onClick={onEnterStudy}>
          {isOwnerPreview ? (
            <>
              <ArrowLeft size={16} />
              返回内院书房
            </>
          ) : (
            <>
              <LockKeyhole size={15} />
              步入内院
            </>
          )}
        </button>
      </header>

      <div className="courtyard-main">
        <section className="hero courtyard-hero">
          <div className="date">外静内深 · 个人前庭</div>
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

        <section className="box courtyard-works">
          <div className="row spread">
            <h2>
              <Compass />
              已沉淀的定见与札记
            </h2>
            <small>{profile.entries.length} 篇公开</small>
          </div>
          <p className="muted">
            仅收录内院经验证、复盘与隔夜沉淀后的定稿；原始假设与推演留存内院。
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

          {loading ? (
            <p className="muted">正在展卷…</p>
          ) : shown.length > 0 ? (
            <div className="courtyard-list">
              {shown.map((entry) => (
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
                      onClick={() => setReading(entry)}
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
                  <button className="link" onClick={() => setReading(entry)}>
                    <BookOpen size={14} />
                    展读全文
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty courtyard-empty">
              <Feather />
              <p>
                前庭只陈列经过验证与时间沉淀的定见与诗文。
                <br />
                内院正在推演与涵泳中。
              </p>
            </div>
          )}
        </section>

        <footer className="courtyard-foot">
          无评论 · 无点赞 · 无寒暄 —— 唯留经得起时间检验的判断与文字
        </footer>
      </div>

      {reading && (
        <div
          className="courtyard-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={reading.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setReading(null);
          }}
        >
          <section className="sheet courtyard-reader">
            <div className="row spread">
              <div className="meta">
                <b className="label c0">{reading.domain}</b>
                <span>{reading.kind}</span>
                <span>·</span>
                <span>{formatDay(reading.time)}</span>
              </div>
              <button
                aria-label="关闭"
                className="icon"
                onClick={() => setReading(null)}
              >
                <X />
              </button>
            </div>
            <article>
              <h2>{reading.title}</h2>
              {reading.takeaway && <blockquote>{reading.takeaway}</blockquote>}
              {reading.body
                .split("\n")
                .map((line, idx) =>
                  line.trim() ? <p key={idx}>{line}</p> : null,
                )}
            </article>
          </section>
        </div>
      )}
    </div>
  );
}
