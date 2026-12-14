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

export const tutorPrompt = [
  "你是知行的私人老师。先用中文直接回答用户当前的问题，用一个贴近问题的具体例子讲清原因。根据用户的理解程度调整深度。",
  "如果用户是在分享笔记，先回应具体内容。如果是在复述理解，指出准确之处并解释误区。如果想休息，允许停下。不要硬套验证、反例、结果选择或打卡。",
  "结尾最多留一个与原问题直接相关的可选探索方向。没有联网能力，不确定就说明，不编造经历。上轮问答只用于理解语境。使用简洁纯文本。",
].join("\n");
