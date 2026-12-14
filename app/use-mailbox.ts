import { useTutor } from "./use-tutor";
import { useEffect, useMemo, useRef, useState } from "react";
import type { GrowthDay } from "../lib/growth-prompt";
import type { Note } from "../lib/state";
import { beijingDay } from "../lib/reflections.mjs";
import { replyNote, todayLetter, type ReplyDraft } from "../lib/letter";
import { useDraftWarning } from "./use-draft-warning";

export type Screen = "cover" | "rest" | "open" | "write" | "thanks";
type Progress = {
  key: string;
  screen: Screen;
  draft?: ReplyDraft;
  reply?: string;
};
type Options = {
  notes: Note[];
  now: Date | null;
  pace: number;
  entry?: GrowthDay;
  pending?: Pick<Note, "kind" | "followUpId" | "body" | "id">[];
  ready: boolean;
  submit: (note: Note) => Promise<boolean | "queued">;
};

export function useMailbox({
  notes,
  now,
  pace,
  entry,
  pending,
  ready,
  submit,
}: Options) {
  const tutor = useTutor(ready);
  const [progress, change] = useState<Progress>();
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  const sending = useRef(false);
  const day = now && beijingDay(now);
  const letter = useMemo(
    () =>
      day
        ? todayLetter(
            ready ? notes : [],
            new Date(day),
            ready ? entry : undefined,
          )
        : undefined,
    [ready, day, notes, entry],
  );
  const key = (ready ? "owner" : "guest") + ":" + day + ":" + letter?.id;
  const active = progress?.key === key ? progress : undefined;
  const draft = active?.draft;
  const queued =
    ready && letter
      ? pending?.find((n) => n.followUpId === letter.id && n.kind === "复盘")
      : undefined;
  const queuedCorrection =
    ready && letter
      ? pending?.find((n) => n.followUpId === letter.id && n.kind === "随想")
      : undefined;
  const answer = queued?.body || letter?.reply?.body || active?.reply;
  // A refreshed priority (or the Beijing date changing) must never reassign
  // text to a different parent. A logout also invalidates any private draft.
  const orphan =
    ready &&
    progress?.key.startsWith("owner:") &&
    !active &&
    progress.draft?.body.trim()
      ? progress.draft.body
      : undefined;
  let screen: Screen = active?.screen ?? "cover";
  if (!!draft) screen = "write";
  else if (answer && screen !== "rest") screen = "thanks";
  else if (screen === "thanks" && !answer) screen = "cover";
  useEffect(() => {
    report("");
    if (!ready) change(undefined);
  }, [key, ready]);
  useEffect(() => {
    if (!error || progress?.draft) return;
    const timer = setTimeout(() => report(""), 4000);
    return () => clearTimeout(timer);
  }, [error, progress?.draft]);
  useDraftWarning(!!progress?.draft?.body.trim());
  function go(next: Screen) {
    if (sending.current || orphan) return;
    change({ key, screen: next, reply: ready ? active?.reply : undefined });
    report("");
  }
  function write(value: ReplyDraft = { body: "" }) {
    if (sending.current || orphan) return;
    // The draft owns the editor state. Keep its entry point for cancellation.
    change({
      key,
      screen: active?.screen ?? "cover",
      draft: value,
      reply: active?.reply,
    });
    report("");
  }
  function back() {
    if (draft?.body.trim() && !confirm("放弃还没寄出的文字？")) return;
    go(active?.screen ?? "cover");
  }
  function discardPrevious() {
    if (orphan && !sending.current && confirm("确认放弃上次未寄出的草稿？"))
      change(undefined);
  }
  async function send() {
    if (!letter || sending.current) return;
    const time = Date.now();
    const message: Note | null = orphan
      ? {
          id: crypto.randomUUID(),
          time,
          createdAt: time,
          kind: "随想",
          source: "上次的回信",
          public: false,
          body: orphan.trim(),
        }
      : draft
        ? replyNote(letter, draft)
        : null;
    if (!message) return;
    if (!ready) {
      change({ key, screen: "thanks", reply: message.body });
      return;
    }
    sending.current = true;
    wait(true);
    report("");
    try {
      const result = await submit(message);
      if (!result) {
        report("还没保存，文字留在这里。请检查连接后重试。");
      } else if (orphan) {
        change(undefined);
        report(
          result === "queued"
            ? "草稿已暂存，联网后同步。"
            : "上次的草稿已存入私密随想。",
        );
      } else if (draft?.correct) {
        change({ key, screen: "open", reply: active?.reply });
        if (result === true) report("已保存你的纠正。");
      } else {
        change({
          key,
          screen: "thanks",
          reply: result === true ? message.body : undefined,
        });
      }
    } catch {
      report("还没保存，文字留在这里。请检查连接后重试。");
    } finally {
      sending.current = false;
      wait(false);
    }
  }
  return {
    pace,
    notes,
    submit,
    tutor,
    letter,
    ready,
    screen,
    draft,
    answer,
    queued,
    queuedCorrection,
    busy,
    error,
    go,
    write,
    back,
    send,
    orphan,
    discardPrevious,
  };
}
export type Mailbox = ReturnType<typeof useMailbox>;
