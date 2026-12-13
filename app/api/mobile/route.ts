import { after } from "next/server";
import { privateApi } from "../../../lib/server";
import { store } from "../../../lib/store";
import { feedbackText } from "../../../lib/growth";
import { updateGrowth } from "../../../lib/growth-worker";
import { captureFrom } from "../../../lib/pocket";
import { articles, courses } from "../../../lib/content";
import { pickCourse } from "../../../lib/daily";
import { coaching } from "../../../lib/coach";

const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

export function GET(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  // No model settings, private chats or credentials in the phone feed.
  const { chat: _, ...state } = store().read();
  return reply({ state, paired: store().inbox.paired() });
}

export async function POST(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  const data = await r.json().catch(() => null);
  const db = store();
  const invalid = () => reply({ error: "请检查提交的内容。" }, 400);
  switch (data?.action) {
    case "capture": {
      const note = captureFrom(data.note);
      if (!note) return invalid();
      const result = db.inbox.append(note);
      if (result === "created" && feedbackText(note)) after(updateGrowth);
      return reply({ result }, result === "conflict" ? 409 : 200);
    }
    case "pair":
      return reply({ token: db.inbox.pair() });
    case "revoke":
      db.inbox.revoke();
      return reply({ ok: true });
  }
  // Change a single field on a fresh server snapshot. Never PUT a stale mobile snapshot.
  const s = db.read();
  if (data?.action === "hypothesis") {
    if (
      typeof data.id !== "string" ||
      typeof data.value !== "string" ||
      !data.value.trim() ||
      data.value.length > 4000 ||
      !Number.isSafeInteger(data.rev)
    )
      return invalid();
    const item = coaching(s.notes).find((item) => item.note.id === data.id);
    if (!item || data.rev !== s.rev)
      return reply({ error: "请先刷新书房。" }, 409);
    item.note.hypothesis = data.value.trim();
  } else if (data?.action === "read" || data?.action === "star") {
    const { title } = data;
    if (
      typeof title !== "string" ||
      ![...articles, ...(s.library ?? [])].some((a) => a.title === title) ||
      typeof data.value !== "boolean"
    )
      return invalid();
    const key = data.action === "star" ? "stars" : "read";
    if (s[key].includes(title) === data.value) return reply({ ok: true });
    s[key] = data.value
      ? [title, ...s[key]]
      : s[key].filter((t) => t !== title);
  } else if (
    data?.action === "course" ||
    data?.action === "done" ||
    data?.action === "pace"
  ) {
    const { day, course, lesson, pace } = data;
    if (typeof day !== "string" || !/^\d{4}-\d\d-\d\d$/.test(day))
      return invalid();
    if (data.action === "pace") {
      if (![0, 1, 2].includes(pace)) return invalid();
      s.day = day;
      s.pace = pace;
    } else {
      if (!Number.isInteger(course) || !courses[course]) return invalid();
      if (data.action === "course") s.plan = pickCourse(s, day, course);
      else {
        if (![0, 1, 2].includes(lesson)) return invalid();
        const id = course + "-" + lesson;
        if (s.done.includes(id)) return reply({ ok: true });
        s.plan = { day, course, lesson, review: false };
        s.done.push(id);
        s.focus = courses[course][0];
      }
    }
  } else return invalid();
  return db.write(s)
    ? reply({ ok: true })
    : reply({ error: "内容已有更新，请刷新再试。" }, 409);
}
