import { beijingDay } from "./reflections.mjs";

export const dayMs = 86_400_000;
export const morningFor = (day: string) => Date.parse(day + "T07:00:00+08:00");

export function nextMorning(now: number) {
  const morning = morningFor(beijingDay(new Date(now)));
  return morning > now ? morning : morning + dayMs;
}
