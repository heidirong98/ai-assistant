import { reviewIndex } from "../lib/learning";
import { useState, useEffect } from "react";
import type { Plan, Profile } from "../lib/learning";
import { isStudyRecord } from "../lib/study";
import type { Note } from "../lib/state";
import { useDraftWarning } from "./use-draft-warning";

export type Turn = { question: string; answer: string; by: string };
export type Session = {
  text: string;
  plan?: Plan;
  profile?: Profile;
  previous?: Turn[];
  turn?: Turn;
  detached?: boolean;
  saved?: string;
  original?: string;
  activity?: { index: number; mode: "teach" | "simplify" | "quiz" };
  extra?: string;
  incomplete?: boolean;
  reading?: string;
  changed?: boolean;
  planning?: boolean;
  paused?: boolean;
};

export function loadTopic(note: Note, day?: string): Session {
  const index = note.study && day ? reviewIndex(note.study, day) : -1;
  if (note.study || isStudyRecord(note))
    return {
      text: "",
      plan: note.study,
      profile: note.study?.profile,
      activity: index >= 0 ? { index, mode: "quiz" } : undefined,
      turn: {
        question: note.study?.topic || note.source,
        answer: note.body,
        by: "私密笔记",
      },
      saved: "已存入私密思考",
    };
  const text = [note.title, note.body].filter(Boolean).join("\n");
  return { text, original: text };
}

export function useTutor(ready: boolean) {
  const [session, set] = useState<Session>();
  useEffect(() => {
    if (!ready) set(undefined);
  }, [ready]);
  const dirty =
    !!session &&
    !session.saved &&
    (session.changed ||
      (!!session.text.trim() && session.original !== session.text) ||
      !!session.profile?.goal);
  useDraftWarning(!!dirty);
  function leave() {
    return (
      !dirty || confirm("这次的文字或学习进度还没有保存。确定放弃并切换吗？")
    );
  }
  function open(note: Note, day?: string) {
    if (!leave()) return false;
    set(loadTopic(note, day));
    return true;
  }
  return { session, set, open, leave };
}
