import { learningIntent, studyQuestion } from "./study";
import { dailyFocus, practiceFor, suggestion } from "./coach";
import { followups } from "./followups";
import type { GrowthDay } from "./growth-prompt";
import type { Note } from "./state";
import { beijingDay, validDay } from "./reflections.mjs";

type Choice = { label: string; prompt: string };
type Story = {
  title: string;
  verify: string;
  question: string;
  choices: Choice[];
};
export type Letter = Story & {
  id: string;
  kind: "story" | "daily" | "followup" | "note";
  source: string;
  day: string;
  context?: string;
  tease?: string;
  study?: string;
  reply?: Note;
};
export type ReplyDraft = {
  choice?: number;
  correct?: boolean;
  body: string;
  question?: string;
  source?: string;
};

// Public miniatures. A choice describes the reader's observation, never a
// model-generated conclusion. The follow-up prompt is not part of their note.
const meeting: Story = {
  title: "会上都说「没问题」，谁来做呢？",
  verify: "散会前问一句「谁来做，哪天能看第一版？」",
  question: "你听到的回答更像哪句？",
  choices: [
    {
      label: "「我来，周五给你。」",
      prompt: "有人接手，时间也有了。什么能让你放心等到周五？",
    },
    {
      label: "「我来，时间还没定。」",
      prompt: "有人接手了。再问一句「最早哪天能一起看一版？」",
    },
    {
      label: "「我以为是你来做。」",
      prompt: "两个人都在等。试试「第一版你来写，还是我来写？」",
    },
  ],
};
const stories: Story[] = [
  {
    title: "给今天偷回一分钟",
    verify: "合上屏幕，找出身边一个你以前没留意的东西。",
    question: "你先发现了什么？",
    choices: [
      { label: "一束光", prompt: "它把什么东西照得比平时好看？" },
      { label: "远处的声音", prompt: "如果给这段声音起个名字，你会叫它什么？" },
      {
        label: "我一直紧绷着的肩膀",
        prompt: "把肩膀往下放一点，现在感觉如何？",
      },
    ],
  },
  {
    title: "让一个想法坐到你的对面",
    verify: "挑一个你特别笃定的结论，替反方找一条证据。",
    question: "替对方说完，感觉如何？",
    choices: [
      { label: "真有一个反例", prompt: "它推翻了结论，还是只限定了适用范围？" },
      {
        label: "有个条件被我漏掉了",
        prompt: "把它补进「只有在……时」这一句里呢？",
      },
      {
        label: "还没找到",
        prompt: "谁最可能不同意你？他手里有什么你没见过的材料？",
      },
    ],
  },
  {
    title: "试一次，少催一句",
    verify:
      "要问进度前，先看看约定的时间到了吗。没到的话，留一句「卡住了随时叫我」。",
    question: "后来呢？",
    choices: [
      { label: "对方主动来找我了", prompt: "哪一个约定让你能放心等？" },
      { label: "果然有个卡点", prompt: "你能帮忙挪开的第一块石头是什么？" },
      { label: "忍不住还是问了", prompt: "当时最担心哪一步会被耽误？" },
    ],
  },
  meeting,
  {
    title: "找一个藏在数字后面的人",
    verify: "挑一个最近变动的指标，找一次真实使用，看看那个人具体做了什么。",
    question: "数字和行为对上了吗？",
    choices: [
      { label: "对上了", prompt: "哪一步变化最能说明问题？" },
      { label: "看起来是两回事", prompt: "数字还可能被什么动作推高？" },
      { label: "还缺个对照", prompt: "找同一个人上一次的做法，能比较吗？" },
    ],
  },
  {
    title: "捡一句想带走的话",
    verify: "读一小段文字，合上原文，用自己的话说出最打动你的那一点。",
    question: "你带走了什么？",
    choices: [
      { label: "一个画面", prompt: "换成你熟悉的地方，这个画面是什么样？" },
      { label: "一个不同意的观点", prompt: "你会用哪件亲身经历回应它？" },
      { label: "一个好问题", prompt: "这个问题让你想起最近哪次选择？" },
    ],
  },
  {
    title: "把一件难事缩到能动手",
    verify: "挑一件拖了很久的事，只做开头两分钟。两分钟后，想停就停。",
    question: "两分钟里发生了什么？",
    choices: [
      {
        label: "居然想接着做",
        prompt: "刚才让你迈出第一步的动作，下次还能用吗？",
      },
      {
        label: "我发现自己卡在哪了",
        prompt: "如果只求助一件事，你会请谁帮什么忙？",
      },
      { label: "今天就到这里", prompt: "哪一小步已经比刚才轻松了一点？" },
    ],
  },
];

function story(day: string): Letter {
  const scene =
    stories[
      ((Math.floor(Date.parse(day) / 86400000) % stories.length) +
        stories.length) %
        stories.length
    ];
  return {
    ...scene,
    id: "letter:" + day,
    day,
    kind: "story",
    source: "小橘来信 · " + scene.title,
  };
}

function choices(verify: string) {
  return [
    { label: "和预想一样", prompt: "哪个细节和你预想的对上了？" },
    { label: "有点意外", prompt: "原先以为会怎样？实际是哪一步拐了弯？" },
    {
      label: "还看不出来",
      prompt:
        "对照「" +
        verify.slice(0, 64) +
        (verify.length > 64 ? "…" : "") +
        "」，还缺哪条线索？",
    },
  ];
}

export function dailyLetter(entry: GrowthDay): Letter {
  return {
    id: entry.id,
    day: entry.day,
    kind: "daily",
    source: "每日行动 · " + entry.day,
    title: entry.action,
    verify: entry.verify,
    context: entry.understanding,
    question: "试过以后，和预想一样吗？",
    choices: choices(entry.verify),
  };
}
function fromNote(note: Note, day: string): Letter {
  const agent = !!note.checkOn;
  const practice = suggestion(note, practiceFor(note));
  const words = [note.title, note.body, note.hypothesis].join(" ");
  const handoff =
    !agent &&
    /会上|会议|开会|散会|例会|会前/.test(words) &&
    /分工|负责人|谁来做|谁负责/.test(words);
  const study = !handoff ? studyQuestion(note) : undefined;
  if (study)
    return {
      id: note.id,
      day,
      kind: "note",
      source: "我的问题",
      title: study,
      study,
      verify: "",
      question: "",
      choices: [],
    };
  const verify =
    note.hypothesis?.trim() ||
    (agent ? "对照原先的约定，看看实际发生了什么。" : practice.action);
  return {
    id: note.id,
    day,
    kind: agent ? "followup" : "note",
    source: agent ? "助手跟进" : "回看 · " + practice.practice.label,
    title: note.title?.trim() || note.body,
    tease: handoff ? "来自你的手记 · 散会前，试试这句话。" : undefined,
    verify: handoff ? meeting.verify : verify,
    context: handoff ? note.hypothesis : note.title ? note.body : undefined,
    question: handoff ? meeting.question : "试过之后，结果呢？",
    choices: handoff ? meeting.choices : choices(verify),
  };
}

export function todayLetter(
  notes: Note[],
  now: Date,
  entry?: GrowthDay,
): Letter {
  const day = beijingDay(now);
  const personal = notes.filter((n) => !n.public);
  const replies = personal
    .filter(
      (n) =>
        n.kind === "复盘" &&
        n.followUpId &&
        n.body.trim() &&
        beijingDay(new Date(n.createdAt ?? n.time)) === day,
    )
    .sort((a, b) => (b.createdAt ?? b.time) - (a.createdAt ?? a.time));
  if (entry?.day === day) {
    return {
      ...dailyLetter(entry),
      reply: replies.find((n) => n.followUpId === entry.id),
    };
  }
  // A finished detour stays visible for the rest of this Beijing day.
  const originals = new Map(personal.map((n) => [n.id, n]));
  for (const reply of replies) {
    if (reply.followUpId === "letter:" + day) return { ...story(day), reply };
    const original = originals.get(reply.followUpId!);
    if (original) return { ...fromNote(original, day), reply };
  }
  const due = followups(personal).find((item) => !item.done && item.day <= day);
  const focus = due?.note ?? dailyFocus(personal, now).active?.note;
  return focus ? fromNote(focus, day) : story(day);
}

export function replyNote(letter: Letter, draft: ReplyDraft): Note | null {
  if (draft.correct && letter.kind !== "daily") return null;
  const choice =
    draft.correct || draft.choice === undefined
      ? undefined
      : letter.choices[draft.choice];
  const body = [choice?.label, draft.body.trim()].filter(Boolean).join("\n");
  if (!body || body.length > 12000) return null;
  const time = Date.now();
  return {
    id: crypto.randomUUID(),
    body,
    time,
    createdAt: time,
    kind: draft.correct ? "随想" : "复盘",
    followUpId: letter.id,
    source: draft.correct
      ? "判断纠正 · " + letter.day
      : draft.source || letter.source,
    public: false,
  };
}

export function guessKind(body: string) {
  const text = body.trim();
  if (learningIntent.test(text)) return "问题";
  if (/[?？]$|^(为什么|如何|怎样|怎么|能否|是否)/.test(text)) return "问题";
  if (/想催|催进度|着急|紧张|慢半拍|急着/.test(text)) return "节奏";
  if (/^(我认为|我的判断|我觉得|我相信|我的观点)/.test(text)) return "观点";
  return "随想";
}

export function trail(
  notes: Note[],
  now: Date,
  days: number,
  entries: GrowthDay[] = [],
) {
  const today = beijingDay(now);
  const start = new Date(Date.parse(today) - (days - 1) * 86400000)
    .toISOString()
    .slice(0, 10);
  const personal = notes.filter((n) => !n.public);
  const original = new Map(personal.map((n) => [n.id, n]));
  const actions = new Map(entries.map((e) => [e.id, e]));
  const items: {
    id: string;
    day: string;
    time: number;
    before: string;
    after: string;
    label: string;
    sourceOnly: boolean;
  }[] = [];
  for (const n of personal) {
    const day = beijingDay(new Date(n.time));
    if (day < start || day > today) continue;
    const parent = n.followUpId ? original.get(n.followUpId) : undefined;
    const daily = n.followUpId ? actions.get(n.followUpId) : undefined;
    const resolved = n.takeaway?.trim() || n.outcome?.trim();
    if (resolved) {
      items.push({
        id: n.id,
        day,
        time: n.time,
        before: n.hypothesis?.trim() || n.body,
        after: resolved,
        sourceOnly: false,
        label: n.takeaway?.trim() ? "定见" : "复盘",
      });
    } else if (
      n.followUpId &&
      (n.kind === "复盘" ||
        (n.kind === "随想" && n.followUpId.startsWith("growth:")))
    ) {
      const date = n.followUpId.slice(7);
      const exercise =
        n.followUpId.startsWith("letter:") && validDay(date)
          ? story(date)
          : undefined;
      const originalText =
        parent?.hypothesis?.trim() ||
        parent?.body ||
        daily?.action ||
        (exercise && exercise.source === n.source
          ? exercise.verify
          : undefined);
      const before =
        originalText ||
        (exercise || n.followUpId.startsWith("growth:") ? n.source : "");
      if (before)
        items.push({
          id: n.id,
          day,
          time: n.time,
          before,
          after: n.body,
          sourceOnly: !originalText,
          label: n.kind === "复盘" ? "复盘" : "纠正",
        });
    }
  }
  return items.sort((a, b) => b.time - a.time);
}
