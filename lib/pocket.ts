import { validPlan } from "./learning";
import type { Note } from "./state";
export { coaching } from "./coach";

export const kinds = ["随想", "问题", "观点", "诗文", "节奏", "复盘"] as const;
export type Capture = Pick<
  Note,
  "id" | "time" | "body" | "kind" | "source" | "followUpId" | "study"
>;

export function captureFrom(value: unknown, now = Date.now()): Note | null {
  if (!value || typeof value !== "object") return null;
  const { id, kind, body, time, source, followUpId, study } = value as Capture;
  if (
    (study !== undefined &&
      (!validPlan(study) || kind !== "随想" || followUpId !== undefined)) ||
    typeof id !== "string" ||
    !/^[0-9a-f-]{32,64}$/.test(id) ||
    typeof body !== "string" ||
    !body.trim() ||
    body.length > 12000 ||
    !Number.isSafeInteger(time) ||
    time < 1 ||
    time > now + 300000 ||
    typeof source !== "string" ||
    source.length > 128 ||
    !kinds.some((k) => k === kind) ||
    (followUpId !== undefined &&
      (typeof followUpId !== "string" ||
        !followUpId ||
        followUpId.length > 128))
  )
    return null;
  return {
    id,
    kind,
    body: body.trim(),
    source,
    time,
    createdAt: time,
    followUpId,
    ...(study ? { study } : {}),
    public: false,
  };
}
