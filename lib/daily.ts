import { courses } from "./content";
import type { State } from "./state";

export type Plan = {
  day: string;
  course: number;
  lesson: number;
  review: boolean;
};
export function validPlan(p: Plan) {
  return (
    !!p &&
    typeof p.review === "boolean" &&
    typeof p.day === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(p.day) &&
    Number.isInteger(p.course) &&
    p.course >= 0 &&
    p.course < courses.length &&
    Number.isInteger(p.lesson) &&
    p.lesson >= 0 &&
    p.lesson < 3
  );
}
function pending(s: State, i: number) {
  return [0, 1, 2].find((j) => !s.done.includes(i + "-" + j));
}
export function pickCourse(s: State, day: string, course: number): Plan {
  const lesson = pending(s, course);
  return { day, course, lesson: lesson ?? 0, review: lesson === undefined };
}
export function dailyPlan(s: State, now: Date) {
  const day = now.toLocaleDateString("sv-SE");
  const weekend = now.getDay() === 0 || now.getDay() === 6;
  const pace = s.day === day ? s.pace : weekend ? 2 : 1;
  const minutes = [10, 30, 60][pace];
  // Rotate by local calendar date, independently of the hour and daylight savings.
  const offset = Math.floor(Date.parse(day) / 86400000) % courses.length;
  const rotation = courses.map((_, i) => (i + offset) % courses.length);
  const focus = courses.findIndex((c) => c[0] === s.focus);
  const preferred =
    focus >= 0 && pending(s, focus) !== undefined
      ? focus
      : (rotation.find((i) => pending(s, i) !== undefined) ?? offset);
  const plan =
    s.plan?.day === day && validPlan(s.plan)
      ? s.plan
      : pickCourse(s, day, preferred);
  const { course, lesson } = plan;
  const c = courses[course];
  const title = c[1 + 2 * lesson];
  const source = c[0] + " · " + title;
  const completed = s.done.includes(course + "-" + lesson);
  const review = plan.review;
  const reflection = s.notes.find(
    (n) =>
      n.kind === "复盘" &&
      n.source === source &&
      new Date(n.time).toLocaleDateString("sv-SE") === day,
  );
  return {
    plan,
    course,
    lesson,
    day,
    pace,
    minutes,
    weekend,
    completed,
    review,
    title,
    source,
    reflection,
  };
}
