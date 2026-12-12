import { validPlan, type Plan } from "./daily";
export type Note = {
  id: string;
  kind: string;
  body: string;
  time: number;
  source: string;
};
export type Message = { question: string; answer: string; by: string };
export type State = {
  rev: number;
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
export function valid(v: unknown): v is State {
  if (!v || typeof v !== "object") return false;
  const s = v as State;
  const str = (a: unknown, n = 128) => typeof a === "string" && a.length <= n;
  return (
    Number.isSafeInteger(s.rev) &&
    s.rev >= 0 &&
    str(s.name, 12) &&
    !!s.name.trim() &&
    str(s.day) &&
    str(s.focus) &&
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
        str(n.body, 12000) &&
        str(n.source) &&
        str(n.kind) &&
        Number.isFinite(n.time),
    ) &&
    Array.isArray(s.chat) &&
    s.chat.every(
      (m) => m && str(m.question, 2000) && str(m.answer, 12000) && str(m.by),
    )
  );
}
