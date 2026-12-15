import { validPlan as validStudy, type Plan as StudyPlan } from "./learning";
import { validPlan, type Plan } from "./daily";
import { defaultBio, defaultThemes } from "./content";
import { signals, validDay } from "./reflections.mjs";
import { safeWebUrl, validRun, type AgentRun } from "./followups";

export const SETTLE_MS = 12 * 60 * 60 * 1000;

export type Note = {
  memoryCorrected?: boolean;
  study?: StudyPlan;
  id: string;
  kind: string;
  body: string;
  time: number;
  source: string;
  followUpId?: string;
  checkOn?: string;
  signal?: (typeof signals)[number];
  title?: string;
  domain?: string;
  hypothesis?: string;
  outcome?: string;
  takeaway?: string;
  createdAt?: number;
  public?: boolean;
  publishedAt?: number;
};

export type CustomArticle = {
  id: string;
  title: string;
  tag: string;
  desc: string;
  body: string[];
  ask: string;
  time: number;
};

export function linkedReviews(notes: Note[]) {
  return new Map(
    notes
      .filter((n) => n.kind === "复盘" && n.followUpId && n.body.trim())
      .map((n) => [n.followUpId!, n]),
  );
}

export type PublicEntry = {
  id: string;
  kind: string;
  title: string;
  domain: string;
  takeaway: string;
  body: string;
  time: number;
};

export type PublicProfile = {
  name: string;
  bio: string;
  themes: string[];
  entries: PublicEntry[];
};

export type Message = {
  question: string;
  answer: string;
  by: string;
  sources?: {
    id: string;
    title: string;
    kind: string;
    ref: number;
    url?: string;
  }[];
  agent?: AgentRun;
};

export const exchangeText = (m: Message) =>
  JSON.stringify([m.question, m.answer]);

export type State = {
  rev: number;
  inboxCursor?: string;
  name: string;
  pace: number;
  day: string;
  stars: string[];
  read: string[];
  done: string[];
  notes: Note[];
  chat: Message[];
  focus: string;
  plan?: Plan;
  bio?: string;
  themes?: string[];
  library?: CustomArticle[];
};

export const initial: State = {
  rev: 0,
  name: "行者",
  pace: 1,
  day: "",
  stars: [],
  read: [],
  done: [],
  notes: [],
  chat: [],
  focus: "",
};

export function settled(
  note: Pick<Note, "time" | "createdAt">,
  now = Date.now(),
) {
  const born = note.createdAt ?? note.time;
  return Number.isFinite(born) && now - born >= SETTLE_MS;
}

export function publicProfile(s: State): PublicProfile {
  const entries: PublicEntry[] = s.notes
    .filter((n) => n.public === true && !!n.body.trim())
    .map((n) => {
      const firstLine = n.body.split("\n")[0].trim().slice(0, 46);
      return {
        id: n.id,
        kind: n.kind,
        title: n.title?.trim() || firstLine,
        domain: n.domain?.trim() || "静思札记",
        takeaway: n.takeaway?.trim() || "",
        body: n.body.trim(),
        time: n.publishedAt ?? n.time,
      };
    })
    .sort((a, b) => b.time - a.time);
  const themes =
    s.themes && s.themes.length
      ? s.themes.filter((t) => !!t.trim())
      : defaultThemes;
  return {
    name: s.name.trim() || "行者",
    bio: s.bio?.trim() || defaultBio,
    themes,
    entries,
  };
}

export function valid(v: unknown): v is State {
  if (!v || typeof v !== "object") return false;
  const s = v as State;
  const str = (a: unknown, n = 128) => typeof a === "string" && a.length <= n;
  const optStr = (a: unknown, n = 128) => a === undefined || str(a, n);
  const optNum = (a: unknown) =>
    a === undefined || (typeof a === "number" && Number.isFinite(a));
  return (
    Number.isSafeInteger(s.rev) &&
    s.rev >= 0 &&
    optStr(s.inboxCursor, 64) &&
    str(s.name, 12) &&
    !!s.name.trim() &&
    str(s.day) &&
    str(s.focus) &&
    optStr(s.bio, 240) &&
    (s.themes === undefined ||
      (Array.isArray(s.themes) &&
        s.themes.length <= 12 &&
        s.themes.every((x) => str(x, 40) && !!x.trim()))) &&
    (s.library === undefined ||
      (Array.isArray(s.library) &&
        s.library.length <= 200 &&
        s.library.every(
          (item) =>
            item &&
            str(item.id) &&
            !!item.id.trim() &&
            str(item.title, 120) &&
            !!item.title.trim() &&
            str(item.tag, 24) &&
            !!item.tag.trim() &&
            str(item.desc, 200) &&
            str(item.ask, 240) &&
            typeof item.time === "number" &&
            Number.isFinite(item.time) &&
            Array.isArray(item.body) &&
            item.body.length >= 1 &&
            item.body.length <= 40 &&
            item.body.every((p) => str(p, 3000) && !!p.trim()),
        ))) &&
    (s.plan === undefined || validPlan(s.plan)) &&
    [0, 1, 2].includes(s.pace) &&
    [s.stars, s.read, s.done].every(
      (a) => Array.isArray(a) && a.every((x) => str(x)),
    ) &&
    Array.isArray(s.notes) &&
    s.notes.every(
      (n) =>
        n &&
        str(n.id) &&
        (n.study === undefined ||
          (n.kind === "随想" && !n.public && validStudy(n.study))) &&
        (n.memoryCorrected === undefined ||
          typeof n.memoryCorrected === "boolean") &&
        str(n.body, 12000) &&
        str(n.source) &&
        optStr(n.followUpId) &&
        (n.checkOn === undefined ||
          (str(n.checkOn, 10) && validDay(n.checkOn))) &&
        (n.signal === undefined || signals.includes(n.signal)) &&
        str(n.kind, 24) &&
        typeof n.time === "number" &&
        Number.isFinite(n.time) &&
        optStr(n.title, 120) &&
        optStr(n.domain, 32) &&
        optStr(n.hypothesis, 4000) &&
        optStr(n.outcome, 4000) &&
        optStr(n.takeaway, 600) &&
        optNum(n.createdAt) &&
        optNum(n.publishedAt) &&
        (n.public === undefined || typeof n.public === "boolean"),
    ) &&
    Array.isArray(s.chat) &&
    s.chat.every(
      (m) =>
        m &&
        str(m.question, 2000) &&
        str(m.answer, 12000) &&
        str(m.by) &&
        (m.agent === undefined || validRun(m.agent)) &&
        (m.sources === undefined ||
          (Array.isArray(m.sources) &&
            m.sources.length <= 16 &&
            m.sources.every(
              (r) =>
                r &&
                str(r.id, 140) &&
                str(r.title) &&
                str(r.kind, 12) &&
                (r.url === undefined || safeWebUrl(r.url)) &&
                Number.isInteger(r.ref) &&
                r.ref >= 1 &&
                r.ref <= 16,
            ))),
    )
  );
}
