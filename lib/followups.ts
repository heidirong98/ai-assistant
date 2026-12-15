import { validMemory, type MemoryDraft } from "./discussion";
import type { Note } from "./state";
import { validDay } from "./reflections.mjs";

export type FollowupDraft = { action: string; verify: string; days: number };
export type AgentStep = { label: string; detail: string };
export type AgentRun = {
  id: string;
  time: number;
  parent?: string;
  thoughtId?: string;
  thoughtTime?: number;
  calls: number;
  steps: AgentStep[];
  memory?: MemoryDraft;
  memoryClosed?: boolean;
  proposal?: FollowupDraft;
};

export function safeWebUrl(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    !value.startsWith("https://")
  )
    return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
export const supportsWeb = (baseUrl: string) =>
  ["https://api.deepseek.com", "https://api.deepseek.com/v1"].includes(baseUrl);
const text = (s: unknown, n: number) =>
  typeof s === "string" && !!s.trim() && s.length <= n;
export function validDraft(value: unknown): value is FollowupDraft {
  const d = value as FollowupDraft;
  return (
    !!d &&
    text(d.action, 320) &&
    text(d.verify, 320) &&
    Number.isInteger(d.days) &&
    d.days >= 1 &&
    d.days <= 30
  );
}
export function validRun(a: AgentRun) {
  const id = (v: unknown) => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);
  return (
    !!a &&
    id(a.id) &&
    (a.thoughtId === undefined || text(a.thoughtId, 12000)) &&
    (a.thoughtTime === undefined ||
      (!!a.thoughtId && Number.isSafeInteger(a.thoughtTime))) &&
    (a.parent === undefined || id(a.parent)) &&
    Number.isSafeInteger(a.time) &&
    Number.isFinite(new Date(a.time).getTime()) &&
    Number.isInteger(a.calls) &&
    a.calls >= 0 &&
    a.calls <= 5 &&
    Array.isArray(a.steps) &&
    a.steps.length <= 10 &&
    a.steps.every(
      (step) => step && text(step.label, 36) && text(step.detail, 240),
    ) &&
    (a.memoryClosed === undefined || typeof a.memoryClosed === "boolean") &&
    (a.memory === undefined || validMemory(a.memory)) &&
    (a.proposal === undefined || validDraft(a.proposal))
  );
}
export function followups(notes: Note[]) {
  const reviews = new Map<string, Note>();
  for (const note of notes) {
    if (
      note.kind === "复盘" &&
      note.followUpId?.startsWith("agent:") &&
      note.body.trim() &&
      note.time > (reviews.get(note.followUpId)?.time ?? 0)
    )
      reviews.set(note.followUpId, note);
  }
  return notes
    .flatMap((note) => {
      if (
        !note.id.startsWith("agent:") ||
        !note.checkOn ||
        !validDay(note.checkOn) ||
        note.public
      )
        return [];
      const review = reviews.get(note.id);
      return [
        {
          note,
          day: note.checkOn,
          review,
          done: !!(review || note.outcome?.trim()),
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(a.done) - Number(b.done) ||
        (a.done
          ? (b.review?.time ?? b.note.time) - (a.review?.time ?? a.note.time)
          : a.day.localeCompare(b.day)),
    );
}
