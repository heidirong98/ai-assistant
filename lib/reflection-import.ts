import { createHash } from "node:crypto";
import { identity, signals, validDay, beijingDay } from "./reflections.mjs";
import type { Note } from "./state";

export function reflectionNote(value: unknown, now = Date.now()): Note | null {
  if (!value || typeof value !== "object") return null;
  const { day, body, signal } = value as Record<string, unknown>;
  const tag = signals.find((s) => s === signal);
  const today = beijingDay(new Date(now));
  if (
    typeof day !== "string" ||
    (day && (!validDay(day) || day > today)) ||
    !tag ||
    typeof body !== "string" ||
    body.length > 600 ||
    !body.trim() ||
    /[\r\n\0]/.test(body)
  )
    return null;
  const row = { day, body: body.trim(), signal: tag };
  const id = createHash("sha256").update(identity(row)).digest("hex");
  return {
    id,
    kind: tag === "做得好" ? "随想" : "问题",
    signal: tag,
    body: row.body,
    source: day ? "每日回顾 · " + day : "自选摘要",
    time: day && day !== today ? Date.parse(day + "T12:00:00+08:00") : now,
    createdAt: now,
    public: false,
  };
}
