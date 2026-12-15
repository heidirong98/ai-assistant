import { memoryKinds, memorySource } from "./discussion";
import type { GrowthView } from "./growth";
import type { State, Note, Message } from "./state";

export const categories = [
  ...memoryKinds,
  "我的优势",
  "本人纠正",
  "其他",
] as const;
export type Category = (typeof categories)[number];
export function splitMemory(body: string) {
  const kind =
    categories.find((k) => body.startsWith("【" + k + "】")) ?? "其他";
  return {
    kind,
    text: body.startsWith("【" + kind + "】")
      ? body.slice(kind.length + 2).trim()
      : body.trim(),
  };
}

function suggestion(m: Message) {
  if (!m.agent || m.agent.memoryClosed) return;
  if (m.agent.memory) return m.agent.memory;
  const old =
    m.agent.thoughtId && m.answer.match(/建议记住[：:]([^\n]+)/)?.[1]?.trim();
  if (old) return splitMemory(old.slice(0, 600));
}

export function memoryView(s: State, growth: GrowthView) {
  const turns = new Map(
    s.chat.filter((m) => m.agent).map((m) => [m.agent!.id, m]),
  );
  const notes = s.notes.filter((n) => n.source === memorySource && !n.public);
  const saved = notes
    .map((n) => {
      const m = turns.get(n.id);
      return {
        id: n.id,
        time: n.time,
        ...splitMemory(n.body),
        question: m?.question,
        corrected: !!n.memoryCorrected,
        origin: n.followUpId,
      };
    })
    .sort((a, b) => b.time - a.time);
  const pending = s.chat.flatMap((m) => {
    const draft = suggestion(m);
    if (
      !draft ||
      !m.agent ||
      s.notes.some((n) => n.id === m.agent!.id) ||
      saved.some((n) => n.text === draft.text)
    )
      return [];
    return [
      { ...draft, id: m.agent.id, time: m.agent.time, question: m.question },
    ];
  });
  const days = growth.enabled
    ? [
        ...(growth.today ? [growth.today] : []),
        ...growth.history.filter((d) => d.goal === growth.goal),
      ]
    : [];
  const judgments = days.map((d) => ({
    id: d.id,
    day: d.day,
    time: d.updatedAt,
    text: d.understanding,
    reason: d.reason,
    evidence: d.evidence.map((e) => ({ title: e.title, excerpt: e.excerpt })),
    result: s.notes
      .filter(
        (n) => !n.public && n.followUpId === d.id && n.source !== memorySource,
      )
      .map((n) => ({ kind: n.kind, text: n.body })),
  }));
  const practice = s.notes
    .flatMap((n) =>
      n.public || !n.study
        ? []
        : n.study.steps.flatMap((step) =>
            step.grade === "unseen"
              ? []
              : [
                  {
                    time: n.time,
                    title: step.title,
                    grade: step.grade,
                    evidence: step.evidence,
                  },
                ],
          ),
    )
    .sort((a, b) => b.time - a.time);
  return {
    saved,
    pending,
    judgments,
    practice,
    goal: growth.enabled ? growth.goal : "",
    rev: s.rev,
    cursor: s.inboxCursor,
  };
}

export type MemoryView = ReturnType<typeof memoryView>;
export type MemoryAction =
  "add" | "edit" | "accept" | "dismiss" | "forget" | "correct";
export type MemoryChange = {
  action: MemoryAction;
  id: string;
  kind?: Category;
  text?: string;
  rev: number;
  cursor?: string;
  judgmentTime?: number;
};

export function updateMemory(
  s: State,
  growth: GrowthView,
  data: MemoryChange,
  now = Date.now(),
) {
  if (!data || typeof data.id !== "string") return 400;
  const { action, id, kind, text } = data;
  if (data.rev !== s.rev || data.cursor !== s.inboxCursor) return 409;
  const view = memoryView(s, growth);
  const note =
    action === "correct"
      ? s.notes.find(
          (n) => n.source === memorySource && !n.public && n.followUpId === id,
        )
      : s.notes.find((n) => n.id === id);
  const turn = s.chat.find((m) => m.agent?.id === id)?.agent;
  if (action === "edit" || action === "forget") {
    if (!note || note.source !== memorySource || note.public) return 409;
  } else if (action === "accept" || action === "dismiss") {
    if (!turn || !view.pending.some((d) => d.id === id)) return 409;
  } else if (action === "correct") {
    if (
      !view.judgments.some((d) => d.id === id && d.time === data.judgmentTime)
    )
      return 409;
  } else if (action !== "add" || id !== "") return 400;
  let body = "";
  if (action !== "dismiss" && action !== "forget") {
    if (
      !kind ||
      !categories.includes(kind) ||
      typeof text !== "string" ||
      !text.trim()
    )
      return 400;
    body = (kind === "其他" ? "" : "【" + kind + "】") + text.trim();
    if (
      body.length > 600 ||
      view.saved.some((n) => n.id !== note?.id && n.text === text.trim())
    )
      return 400;
  }
  // Before turn IDs were used as note IDs, confirmations only matched by text.
  if (note && (action === "forget" || action === "edit")) {
    const old = splitMemory(note.body).text;
    for (const m of s.chat)
      if (m.agent && suggestion(m)?.text === old) {
        delete m.agent.memory;
        m.agent.memoryClosed = true;
      }
  }
  if (action === "forget" || action === "dismiss") {
    if (turn) {
      delete turn.memory;
      turn.memoryClosed = true;
    }
    if (action === "forget") s.notes = s.notes.filter((n) => n.id !== id);
    return 200;
  }
  if ((action === "edit" || action === "correct") && note) {
    note.body = body;
    note.createdAt ??= note.time;
    note.time = now;
    note.memoryCorrected = true;
    s.notes = [note, ...s.notes.filter((n) => n.id !== note.id)];
  } else {
    const item: Note = {
      id: action === "accept" ? id : crypto.randomUUID(),
      kind: "随想",
      time: now,
      createdAt: now,
      body,
      source: memorySource,
      public: false,
      ...(kind === "本人纠正" ? { memoryCorrected: true } : {}),
      ...(action === "correct"
        ? { followUpId: id, memoryCorrected: true }
        : {}),
    };
    if (action === "accept" && turn) {
      delete turn.memory;
      turn.memoryClosed = true;
    }
    s.notes.unshift(item);
  }
  return 200;
}
