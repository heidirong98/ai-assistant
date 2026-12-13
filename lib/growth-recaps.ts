import type { DatabaseSync } from "node:sqlite";
import type { GrowthDay, Practice } from "./growth-prompt";
import type { State } from "./state";
import { dayMs } from "./growth-schedule";
import { beijingDay } from "./reflections.mjs";

type Period = { kind: "week" | "month"; from: string; to: string };
type Observation = Pick<
  GrowthDay,
  "day" | "understanding" | "action" | "verify"
> & {
  feedback?: string;
};

export type GrowthRecap = Period & {
  count: number;
  change: string;
  concern: string;
  direction: string;
  evidence: Observation[];
};

export type RecapWindow = Period & {
  days: Observation[];
  dependencies: string[];
};
export type RecapSource = Pick<Practice, "note" | "kind" | "day">;

// Work on Beijing calendar labels. UTC is used only for arithmetic on dates,
// so a server's timezone and daylight saving cannot shift the boundaries.
function completedPeriods(day: string): Period[] {
  const date = new Date(day);
  const monday = date.getTime() - ((date.getUTCDay() + 6) % 7) * dayMs;
  const first = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
  const fmt = (time: number) => new Date(time).toISOString().slice(0, 10);
  return [
    { kind: "week", from: fmt(monday - 7 * dayMs), to: fmt(monday - dayMs) },
    {
      kind: "month",
      from: fmt(first - dayMs).slice(0, 7) + "-01",
      to: fmt(first - dayMs),
    },
  ];
}

// Previous summaries are hypotheses, not extra sources for today's citations.
export function recapContext(recaps: GrowthRecap[]) {
  return (["week", "month"] as const).flatMap((kind) => {
    const item = recaps.find((r) => r.kind === kind);
    if (!item) return [];
    const { from, to, change, concern, direction } = item;
    return [{ kind, from, to, change, concern, direction }];
  });
}

export function parseRecap(
  window: RecapWindow,
  raw: unknown,
): GrowthRecap | undefined {
  if (!raw || typeof raw !== "object") return;
  const { days, change, concern, direction } = raw as Record<string, unknown>;
  const phrase = (v: unknown): v is string =>
    typeof v === "string" && !!v.trim() && v.length <= 320;
  if (
    !phrase(change) ||
    !phrase(concern) ||
    !phrase(direction) ||
    !Array.isArray(days) ||
    days.length < Math.min(window.days.length, 2) ||
    days.length > 4 ||
    new Set(days).size !== days.length
  )
    return;
  // Resolve dates to our own action, judgment and actual feedback. Never
  // accept quotes or inferred completion claims as evidence from a model.
  const evidence = window.days.filter((d) => days.includes(d.day));
  if (
    evidence.length !== days.length ||
    (window.days.some((d) => d.feedback) && !evidence.some((d) => d.feedback))
  )
    return;
  const { kind, from, to } = window;
  return {
    kind,
    from,
    to,
    count: window.days.length,
    change: change.trim(),
    concern: concern.trim(),
    direction: direction.trim(),
    evidence,
  };
}

export function recapStore(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS growth_recaps(
    goal TEXT NOT NULL, kind TEXT NOT NULL, start TEXT NOT NULL,
    body TEXT NOT NULL, dependencies TEXT NOT NULL,
    PRIMARY KEY(goal,kind,start)
  )`);
  function recent(goal: string, limit = 1) {
    return (["week", "month"] as const).flatMap((kind) =>
      db
        .prepare(
          "SELECT body FROM growth_recaps WHERE goal=? AND kind=? ORDER BY start DESC LIMIT ?",
        )
        .all(goal, kind, limit)
        .map((row) => JSON.parse(String(row.body)) as GrowthRecap),
    );
  }
  function pending(
    day: string,
    goal: string,
    history: (GrowthDay & { reviewed?: RecapSource[] })[],
    state: State,
  ) {
    const replies = new Map<string, State["notes"]>();
    const byNote = new Map(
      state.notes.map((note) => ["note:" + note.id, note]),
    );
    for (const note of state.notes) {
      if (!note.followUpId?.startsWith("growth:")) continue;
      const list = replies.get(note.followUpId) ?? [];
      list.push(note);
      replies.set(note.followUpId, list);
    }
    return completedPeriods(day).flatMap((period): RecapWindow[] => {
      const { kind, from, to } = period;
      if (
        db
          .prepare(
            "SELECT 1 FROM growth_recaps WHERE goal=? AND kind=? AND start=?",
          )
          .get(goal, kind, from)
      )
        return [];
      const dependencies: string[] = [];
      const days = history
        .filter((d) => d.goal === goal && d.day >= from && d.day <= to)
        .reverse()
        .map((entry) => {
          dependencies.push(entry.id);
          const notes = (replies.get(entry.id) ?? [])
            .filter((n) => beijingDay(new Date(n.time)) <= to)
            .sort((a, b) => b.time - a.time)
            .slice(0, 2);
          const feedback = notes.map((n) => {
            dependencies.push("note:" + n.id);
            return (
              (n.kind === "复盘" ? "实践结果 · " : "本人纠正 · ") +
              n.body.slice(0, 120)
            );
          });
          // A result may belong to a different experiment. Keep its original
          // context separate from completion of the action on this date.
          for (const source of entry.reviewed ?? []) {
            const n = byNote.get(source.note);
            if (
              !n ||
              n.followUpId === entry.id ||
              beijingDay(new Date(n.time)) > to
            )
              continue;
            const text = n.followUpId ? n.body : n.outcome;
            if (!text?.trim()) continue;
            dependencies.push(source.note);
            feedback.push(
              `另有${source.day}的${source.kind} · ${text.slice(0, 120)}`,
            );
          }
          return {
            day: entry.day,
            understanding: entry.understanding.slice(0, 110),
            action: entry.action.slice(0, 100),
            verify: entry.verify.slice(0, 80),
            feedback: feedback.join(" / ") || undefined,
          };
        });
      return days.length ? [{ ...period, days, dependencies }] : [];
    });
  }
  function save(goal: string, recap: GrowthRecap, dependencies: string[]) {
    db.prepare(
      "INSERT OR IGNORE INTO growth_recaps(goal,kind,start,body,dependencies) VALUES(?,?,?,?,?)",
    ).run(
      goal,
      recap.kind,
      recap.from,
      JSON.stringify(recap),
      JSON.stringify(dependencies),
    );
  }
  function prune(present: Set<string>) {
    db.prepare(
      `DELETE FROM growth_recaps WHERE EXISTS (
      SELECT 1 FROM json_each(growth_recaps.dependencies) d
      WHERE d.value NOT IN (SELECT value FROM json_each(?) UNION ALL
        SELECT json_extract(body,'$.id') FROM growth_days)
    )`,
    ).run(JSON.stringify([...present]));
  }
  return { recent, pending, save, prune };
}
