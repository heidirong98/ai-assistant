import { beijingDay, validDay } from "./reflections.mjs";
import type { Note } from "./state";

export const levels = ["按问题判断", "刚接触", "懂一点", "已在使用"] as const;
export const minutes = [10, 30, 60];
export type Profile = { goal: string; level: string; minutes: number };
export type Grade = "unseen" | "retry" | "partial" | "applied";
export const labels: Record<Grade, string> = {
  unseen: "还没自测",
  retry: "换个讲法",
  partial: "再练一次",
  applied: "能独立应用",
};
export type Target = { title: string; aim: string };
export type Step = Target & {
  quiz: string;
  grade: Grade;
  evidence: string;
  due: string;
  passes: number;
  retaught: boolean;
};
export type Plan = {
  id: string;
  topic: string;
  profile: Profile;
  steps: Step[];
  current: number;
};
export const actions = [
  "ask",
  "plan",
  "follow",
  "teach",
  "simplify",
  "grade",
] as const;
export type Action = (typeof actions)[number];
export type Lesson = {
  answer: string;
  path?: Target[];
  quiz?: string;
  assessment?: { grade: Exclude<Grade, "unseen">; evidence: string };
  incomplete?: boolean;
  pause?: boolean;
};

function text(value: unknown, max: number, optional = false) {
  return (
    typeof value === "string" &&
    value.length <= max &&
    (optional || !!value.trim())
  );
}
export function validTarget(t: Target) {
  return !!t && text(t.title, 80) && text(t.aim, 160);
}
export function validProfile(p: Profile) {
  return (
    !!p &&
    text(p.goal, 500, true) &&
    levels.some((l) => l === p.level) &&
    minutes.includes(p.minutes)
  );
}
export function validPlan(value: unknown): value is Plan {
  const p = value as Plan;
  return (
    !!p &&
    typeof p.id === "string" &&
    /^[a-f0-9-]{32,64}$/.test(p.id) &&
    text(p.topic, 2000) &&
    validProfile(p.profile) &&
    Array.isArray(p.steps) &&
    p.steps.length >= 2 &&
    p.steps.length <= 5 &&
    Number.isInteger(p.current) &&
    p.current >= 0 &&
    p.current < p.steps.length &&
    p.steps.every(
      (s) =>
        validTarget(s) &&
        text(s.quiz, 500, true) &&
        text(s.evidence, 240, true) &&
        typeof s.retaught === "boolean" &&
        Number.isInteger(s.passes) &&
        s.passes >= 0 &&
        s.passes <= 3 &&
        (s.grade === "unseen"
          ? s.due === "" && !s.evidence && !s.passes
          : ["retry", "partial", "applied"].includes(s.grade) &&
            !!s.evidence &&
            !!s.quiz &&
            typeof s.due === "string" &&
            validDay(s.due) &&
            (s.grade === "applied" ? s.passes > 0 : s.passes === 0)),
    ) &&
    !!p.steps[p.current].quiz
  );
}

export function begin(
  topic: string,
  profile: Profile,
  lesson: Lesson,
): Plan | undefined {
  if (!lesson.path || !lesson.quiz || lesson.incomplete) return;
  const steps = lesson.path.map(({ title, aim }, i): Step => ({
    title,
    aim,
    quiz: i === 0 ? lesson.quiz! : "",
    grade: "unseen",
    evidence: "",
    due: "",
    passes: 0,
    retaught: false,
  }));
  return { id: crypto.randomUUID(), topic, profile, steps, current: 0 };
}

// Only a submitted answer with an evidence-backed assessment can advance mastery.
// Dates are Beijing calendar days, independent of the browser's local offset.
export function updatePlan(
  plan: Plan,
  index: number,
  action: Action,
  lesson: Lesson,
  day: string,
): Plan {
  if (!lesson.quiz || lesson.incomplete) return plan;
  const steps = plan.steps.slice();
  const step = { ...steps[index], quiz: lesson.quiz };
  if (action === "simplify" || action === "teach") step.retaught = true;
  if (action === "grade" && lesson.assessment) {
    step.retaught = false;
    const { grade, evidence } = lesson.assessment;
    step.grade = grade;
    step.evidence = evidence;
    step.passes =
      grade === "applied"
        ? Math.min(3, step.passes + (step.due > day && step.passes > 0 ? 0 : 1))
        : 0;
    const delay = grade === "partial" ? 2 : [1, 4, 7, 14][step.passes];
    step.due = new Date(Date.parse(day) + delay * 86400000)
      .toISOString()
      .slice(0, 10);
  }
  steps[index] = step;
  return { ...plan, steps, current: index };
}

export function reviewIndex(plan: Plan, day: string) {
  return plan.steps.reduce(
    (best, s, i) =>
      s.due && s.due <= day && (best < 0 || s.due < plan.steps[best].due)
        ? i
        : best,
    -1,
  );
}

export function recommend(plan: Plan, day: string) {
  const due = reviewIndex(plan, day);
  if (due >= 0) return { index: due, mode: "review" } as const;
  const step = plan.steps[plan.current];
  if (step.grade === "retry" && !step.retaught)
    return { index: plan.current, mode: "simplify" } as const;
  if (step.grade !== "applied")
    return { index: plan.current, mode: "quiz" } as const;
  const index = plan.steps.findIndex((s) => s.grade !== "applied");
  return index < 0
    ? ({ index: plan.current, mode: "rest" } as const)
    : ({ index, mode: plan.steps[index].quiz ? "quiz" : "teach" } as const);
}

export type Checkpoint = Note & { study: Plan };
export function checkpoints(notes: Note[], day = beijingDay()) {
  const latest = new Map<string, Checkpoint>();
  for (const note of notes) {
    if (note.public || !note.study) continue;
    const old = latest.get(note.study.id);
    if (
      !old ||
      note.time > old.time ||
      (note.time === old.time && note.id > old.id)
    )
      latest.set(note.study.id, note as Checkpoint);
  }
  const due = (n: Checkpoint) =>
    n.study.steps[reviewIndex(n.study, day)]?.due ?? "9999";
  return Array.from(latest.values()).sort(
    (a, b) => due(a).localeCompare(due(b)) || b.time - a.time,
  );
}
