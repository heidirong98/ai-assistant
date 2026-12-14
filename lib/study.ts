import type { Note } from "./state";

export const learningIntent =
  /想(?:要)?(?:了解|弄懂|搞懂|学会|学习|知道|理解|学一学)|什么是|是什么|怎么理解|怎么学|如何学习|讲(?:讲|解|一下)|解释一下|教教我|底层原理|工作原理/i;

export const lessonSource = "学习问答 · ";
export const insightSource = "我的理解 · ";
export function isStudyRecord(note: Note) {
  return (
    note.kind === "随想" &&
    (note.source.startsWith(lessonSource) ||
      note.source.startsWith(insightSource))
  );
}

export function studyQuestion(note: Note) {
  if (
    note.study ||
    isStudyRecord(note) ||
    note.checkOn ||
    note.signal ||
    note.hypothesis?.trim() ||
    note.followUpId ||
    !["随想", "问题"].includes(note.kind)
  )
    return;
  const text = [note.title?.trim(), note.body.trim()]
    .filter(Boolean)
    .join("\n");
  if (learningIntent.test(text) || note.kind === "问题") return text;
}
