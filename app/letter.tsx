"use client";
import { checkpoints, reviewIndex } from "../lib/learning";
import { Tutor } from "./tutor";
import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Feather,
  LockKeyhole,
  MailOpen,
  Moon,
  PawPrint,
  Send,
  Sparkles,
  Star,
  Undo2,
} from "lucide-react";
import type { Growth } from "./use-growth";
import type { Mailbox, Screen } from "./use-mailbox";
import type { Letter } from "../lib/letter";
import arrival from "../public/letters/arrival.webp";
import lotus from "../public/letters/lotus.webp";
import snow from "../public/letters/snow.webp";
import paddle from "../public/letters/paddle.webp";
import lantern from "../public/letters/lantern.webp";
import rest from "../public/letters/rest.webp";
import ui from "./letter.module.css";

export function PreviousDraft({ box }: { box: Mailbox }) {
  return (
    <div className={ui.editor}>
      <strong>还有一封回信没寄出</strong>
      <p>今天的信更新了。之前写的内容可以单独存下来。</p>
      <textarea
        aria-label="上次的回信"
        value={box.orphan}
        readOnly
        rows={4}
        onFocus={(event) => event.target.select()}
      />
      {box.error && <p role="alert">{box.error}</p>}
      <div className={ui.buttons}>
        <button disabled={box.busy} onClick={box.discardPrevious}>
          放弃草稿
        </button>
        <button
          disabled={box.busy}
          className={ui.primary}
          onClick={() => void box.send()}
        >
          存为私密随想
        </button>
      </div>
    </div>
  );
}

export function LetterEditor({
  box,
  offline,
}: {
  box: Mailbox;
  offline?: boolean;
}) {
  const { draft, letter, write, busy, error } = box;
  const form = useRef<HTMLFormElement>(null);
  const saveHint = useId();
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const node = form.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight - 90)
        node.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  if (!draft || !letter) return null;
  const choice =
    draft.choice === undefined ? undefined : letter.choices[draft.choice];
  const label = draft.correct ? "纠正判断" : choice ? "补充细节" : "写下结果";
  return (
    <form
      ref={form}
      className={ui.editor}
      aria-label="回信"
      onSubmit={(e) => {
        e.preventDefault();
        void box.send();
      }}
    >
      <div className={ui.prompt}>
        <b>{choice?.label || label}</b>
        <p>
          <ShortText
            value={
              draft.correct
                ? letter.context || "哪里需要更正？"
                : choice?.prompt || draft.question || letter.verify
            }
            limit={64}
          />
        </p>
      </div>
      <textarea
        rows={3}
        aria-label={label}
        aria-describedby={saveHint}
        value={draft.body}
        maxLength={12000 - (choice ? choice.label.length + 1 : 0)}
        placeholder={
          choice
            ? "还想补充一句吗？可以留空"
            : draft.correct
              ? "哪里理解错了？"
              : "实际发生了什么？"
        }
        autoFocus={!choice}
        disabled={busy}
        onChange={(e) => write({ ...draft, body: e.target.value })}
        onKeyDown={(e) => {
          if (
            !e.nativeEvent.isComposing &&
            (e.metaKey || e.ctrlKey) &&
            e.key === "Enter"
          ) {
            e.preventDefault();
            void box.send();
          }
        }}
      />
      <div id={saveHint} className={ui.meta}>
        <LockKeyhole size={13} />
        {box.ready
          ? letter.kind === "daily"
            ? offline
              ? "先存本机，联网同步后用于自动成长复核"
              : "私密保存，自动成长会参考这次反馈"
            : offline
              ? "暂存到本机，联网后同步"
              : "仅自己可见，存入思考"
          : "体验模式，不保存到书房"}
      </div>
      {error && (
        <p role="alert" className={ui.error}>
          {error}
        </p>
      )}
      <div className={ui.buttons}>
        <button type="button" disabled={busy} onClick={box.back}>
          <Undo2 size={15} />
          {choice ? "换个回答" : "取消"}
        </button>
        <button
          type="submit"
          className={ui.primary}
          disabled={busy || (!choice && !draft.body.trim())}
        >
          {busy
            ? "正在寄出…"
            : !box.ready
              ? "看看回礼"
              : offline
                ? draft.correct
                  ? "暂存纠正"
                  : "暂存回信"
                : draft.correct
                  ? "保存纠正"
                  : "寄出回信"}
          <ArrowRight size={16} />
        </button>
      </div>
    </form>
  );
}

const covers = [
  { image: snow, alt: "雪后初晴，小橘和一只白鸟带来了信" },
  { image: arrival, alt: "小橘坐着小船，举起盖着猫爪印的信" },
  { image: lotus, alt: "小橘戴着一顶荷叶帽，眨着眼递上来信" },
];
const scenes = {
  rest: { image: rest, alt: "暮色中，小橘在船头打盹" },
  open: { image: paddle, alt: "小橘划动船桨，锦鲤从水面跃起" },
  thanks: { image: lantern, alt: "小橘举起一盏星灯，河岸燃起烟花" },
};

function Panorama({
  day,
  screen,
  open,
  stars,
  light,
  lanterns,
  release,
  disabled,
}: {
  day?: string;
  screen: Screen;
  open: () => void;
  stars: number;
  light: (n: number) => void;
  lanterns: number;
  release: () => void;
  disabled: boolean;
}) {
  const current = screen === "write" ? "open" : screen;
  const [missing, mark] = useState("");
  useEffect(() => {
    if (!missing) return;
    const retry = () => mark("");
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [missing]);
  if (!day) return <div className={ui.panorama} />;
  const { image, alt } =
    current === "cover"
      ? covers[Math.floor(Date.parse(day) / 86400000) % covers.length]
      : scenes[current];
  const scene = (
    <>
      {missing === image.src ? (
        <span className={ui.silhouette} role="img" aria-label={alt}>
          <PawPrint size={44} />
        </span>
      ) : (
        <img
          key={current}
          src={image.src}
          width={image.width}
          height={image.height}
          alt={alt}
          fetchPriority="high"
          onError={() => mark(image.src)}
        />
      )}
      {current === "cover" && <span className={ui.beacon} aria-hidden="true" />}
      <span className={ui.motes} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </span>
    </>
  );
  if (current === "cover")
    return (
      <button
        className={ui.panorama}
        disabled={disabled}
        aria-label="拆开小橘的信"
        onClick={open}
      >
        {scene}
      </button>
    );
  if (current === "thanks")
    return (
      <button
        className={ui.panorama}
        aria-label={lanterns ? "再放一盏" : "放一盏灯"}
        onClick={release}
      >
        {scene}
        <span className={ui.burst} key={"spark" + lanterns} aria-hidden="true">
          {Array.from({ length: 8 }, (_, i) => (
            <i key={i} style={{ rotate: i * 45 + "deg" }} />
          ))}
        </span>
        {lanterns > 0 && (
          <span className={ui.sky} key={lanterns} aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        )}
        <span className={ui.launch}>
          <Send size={15} />
          {lanterns ? "再放一盏" : "放一盏灯"}
        </span>
      </button>
    );
  return (
    <div className={ui.panorama}>
      {scene}
      {current === "rest" &&
        [1, 2, 4].map((bit, i) => (
          <button
            key={bit}
            className={ui.firefly}
            aria-label={"接住第" + (i + 1) + "颗星"}
            disabled={!!(stars & bit)}
            onClick={() => light(stars | bit)}
          >
            <Star size={22} fill="currentColor" />
          </button>
        ))}
    </div>
  );
}

export function ShortText({
  value,
  limit = 72,
  heading = false,
}: {
  value: string;
  limit?: number;
  heading?: boolean;
}) {
  const [expanded, set] = useState(false);
  const text = value.trim();
  if (text.length <= limit && text.split("\n").length <= 3) {
    if (heading && text.length >= 12 && text.length <= 36) {
      const parts = text.split(/(?<=[，。！？])/);
      if (
        parts.length === 2 &&
        parts.every((part) => part.length >= 4 && part.length <= 11)
      )
        return (
          <>
            <span className={ui.phrase}>{parts[0]}</span>
            <wbr />
            <span className={ui.phrase}>{parts[1]}</span>
          </>
        );
    }
    // Keep short ordinal expressions (e.g. 第三次) together across engines.
    if (heading && text.includes("第")) {
      return (
        <>
          {text
            .split(
              /(第[一二三四五六七八九十百千两\d]{1,5}[版次步条轮份项期天页周组个章])/u,
            )
            .map((part, index) =>
              index % 2 ? (
                <span key={index} className={ui.phrase}>
                  {part}
                </span>
              ) : (
                part
              ),
            )}
        </>
      );
    }
    return <>{text}</>;
  }
  const preview = Array.from(text.replace(/\s+/g, " "))
    .slice(0, limit)
    .join("");
  return (
    <>
      {expanded ? (
        <span className={ui.full} tabIndex={0}>
          {text}
        </span>
      ) : (
        preview + "…"
      )}{" "}
      <button
        type="button"
        className={ui.more}
        aria-expanded={expanded}
        onClick={() => set(!expanded)}
      >
        {expanded ? "收起" : "展开全文"}
      </button>
    </>
  );
}

export function letterQuestion(l: Letter, answer?: string) {
  if (l.study) return l.study;
  return (
    "我想验证这件事：" +
    l.title.slice(0, 500) +
    "\n观察标准：" +
    l.verify.slice(0, 500) +
    (answer ? "\n我观察到：" + answer.slice(0, 500) : "") +
    "\n还有什么可能的解释？"
  );
}

const wishes = [
  "把今天的辛苦，交给晚风带走吧。",
  "小橘说，明天的鱼，明天再钓。",
  "愿你今晚有个软乎乎的好梦。",
  "船到桥头，正好看月亮。",
];

function growthStatus(growth: Growth) {
  const { view, pending, error } = growth;
  if (error || view?.error) return error || view?.error;
  if (pending)
    return view?.today
      ? "正在结合反馈复核…"
      : "今日行动还在准备中，先读一封小信。";
  if (view?.status === "scheduled")
    return "今天的行动会在北京时间早上 7 点送到。";
  if (view?.status === "tomorrow") return "已收到反馈，明早一起回顾。";
  if (view?.today?.applied && view.enabled)
    return "知行已参考你的" + view.today.applied + "，可查看依据。";
}

type Props = {
  box: Mailbox;
  loading?: boolean;
  offline?: boolean;
  ask: (letter: Letter) => void;
  details: (trail?: boolean) => void;
  growth: Growth;
  login?: () => void;
};
export function Postcard({
  box,
  loading,
  offline,
  ask,
  details,
  growth,
  login,
}: Props) {
  const { letter, ready, go, write, screen, answer } = box;
  const latest =
    ready && letter ? checkpoints(box.notes, letter.day)[0] : undefined;
  const status = box.queuedCorrection
    ? "纠正已暂存到本机，联网后同步"
    : box.queued
      ? undefined
      : ready
        ? growthStatus(growth) || box.error
        : undefined;
  const [stars, light] = useState(0);
  const [lanterns, release] = useState(0);
  const pause = () => {
    light(0);
    go("rest");
  };
  useEffect(() => {
    release(0);
    light(0);
  }, [letter?.id, letter?.day]);
  const anchor = useRef<HTMLDivElement>(null);
  const previous = useRef(screen);
  useEffect(() => {
    const switched = previous.current !== screen;
    previous.current = screen;
    if (!switched || !anchor.current) return;
    const field = anchor.current.querySelector("textarea");
    if (!field || document.activeElement !== field)
      anchor.current.focus({ preventScroll: true });
    const bounds = anchor.current.getBoundingClientRect();
    if (
      screen !== "write" &&
      (bounds.top < 0 ||
        (screen === "open" && bounds.bottom > window.innerHeight - 60))
    ) {
      const scene = anchor.current.parentElement;
      if (
        scene &&
        scene.getBoundingClientRect().height < window.innerHeight - 90
      )
        scene.scrollIntoView({ block: "start" });
      else anchor.current.scrollIntoView({ block: "start" });
    }
  }, [screen]);
  useEffect(() => {
    if (screen !== "rest") return;
    const target =
      anchor.current?.parentElement?.querySelector<HTMLButtonElement>(
        "button:not(:disabled)",
      );
    target?.focus({ preventScroll: true });
  }, [screen, stars]);
  const asleep = screen === "rest";
  const done = screen === "thanks";
  const stage = done ? 2 : screen === "cover" || asleep ? 0 : 1;
  const reached = stars === 7;
  const tease =
    letter?.kind === "daily"
      ? "今日行动 · 试过以后，来领一盏星灯。"
      : letter?.kind === "followup"
        ? "助手跟进 · 到了约好回看的日子。"
        : letter?.kind === "note"
          ? letter.tease || "来自你的手记 · 现在有新发现吗？"
          : (ready ? "口袋练习" : "试读") + " · 信里藏着一个小挑战。";
  const open = () => go("open");
  const failed =
    ready && !!growth.error && !box.queued && !box.queuedCorrection;
  const feedback = failed ? (
    <p className={ui.recovery} role="status">
      没有读到成长记录
      <button className={ui.more} onClick={growth.refresh}>
        重试
      </button>
    </p>
  ) : status ? (
    <p className={ui.status} role="status">
      {status}
    </p>
  ) : null;
  if (
    ready &&
    !loading &&
    !box.orphan &&
    screen !== "write" &&
    !asleep &&
    letter &&
    (letter.study || box.tutor.session)
  )
    return (
      <Tutor
        pause={pause}
        notes={box.notes}
        submit={box.submit}
        tutor={box.tutor}
        pace={box.pace}
        day={letter.day}
        goal={growth.view?.enabled ? growth.view.goal : undefined}
        latest={latest}
        initial={letter?.study}
      />
    );
  return (
    <section className={ui.letter} aria-label="今日来信" aria-busy={loading}>
      <div className={ui.spread} data-scene={screen}>
        <Panorama
          day={letter?.day}
          screen={screen}
          open={open}
          stars={stars}
          light={light}
          lanterns={lanterns}
          release={() => release((n) => n + 1)}
          disabled={!!loading || !!box.orphan || !letter}
        />
        <div className={ui.paper} ref={anchor} tabIndex={-1}>
          {!asleep && (
            <ol className={ui.address} aria-label="今日行程">
              {["收信", "出发", "靠岸"].map((name, i) => (
                <li
                  key={name}
                  data-lit={i <= stage}
                  aria-current={i === stage ? "step" : undefined}
                >
                  {i === stage && (
                    <PawPrint
                      size={16}
                      fill="currentColor"
                      aria-hidden="true"
                    />
                  )}
                  {name}
                </li>
              ))}
            </ol>
          )}
          {!letter || loading ? (
            <p role="status">小橘正在翻找今天的信…</p>
          ) : box.orphan ? (
            <PreviousDraft box={box} />
          ) : (
            <div key={screen + letter.id} className={ui.panel}>
              {asleep ? (
                <div className={ui.rest} aria-live="polite">
                  <h2>
                    {reached ? "嘘，小橘做了个好梦。" : "今天，船也想歇一歇。"}
                  </h2>
                  <p>
                    {reached
                      ? "你捞起三颗星，它梦见了三条小鱼。"
                      : "有三颗星星掉进画里了。点一点，替小橘捞回来。"}
                  </p>
                  <div className={ui.buttons}>
                    <button
                      className={ui.primary}
                      onClick={() => go(answer ? "cover" : "open")}
                    >
                      <MailOpen size={17} />
                      {letter.study || box.tutor.session
                        ? "继续学习"
                        : answer
                          ? "回到岸边"
                          : "继续拆信"}
                    </button>
                    {reached ? (
                      <button onClick={() => light(0)}>再捞一次</button>
                    ) : (
                      <span className={ui.count}>
                        已捞起 {[1, 2, 4].filter((n) => stars & n).length} / 3
                      </span>
                    )}
                  </div>
                </div>
              ) : done ? (
                <div className={ui.rest} role="status">
                  <h2>
                    {box.queued
                      ? "回信留在船上了。"
                      : lanterns
                        ? wishes[(lanterns - 1) % wishes.length]
                        : "靠岸啦，送你一盏星灯。"}
                  </h2>
                  <p className={ui.handwriting}>
                    <ShortText value={answer ?? ""} limit={96} />
                  </p>
                  <div className={ui.meta}>
                    <Check size={15} />
                    {!ready
                      ? "体验结束，未保存"
                      : box.queued
                        ? "已暂存到本机，联网后同步"
                        : "已存入私密思考"}
                  </div>
                  {ready && (
                    <div className={ui.again}>
                      <details className={ui.context}>
                        <summary>再读这封信</summary>
                        <p>{letter.title}</p>
                        <p>{letter.verify}</p>
                        {letter.kind === "daily" && letter.context && (
                          <p>知行的判断 · {letter.context}</p>
                        )}
                      </details>
                      <button onClick={pause}>
                        <Moon size={15} />
                        歇一歇
                      </button>
                    </div>
                  )}
                  {feedback}
                  {!ready && (
                    <div className={ui.buttons}>
                      <button className={ui.primary} onClick={login}>
                        登录书房
                      </button>
                      <button onClick={() => go("cover")}>再试一次</button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <h2>
                    <ShortText
                      heading
                      value={letter.title}
                      limit={screen === "open" ? 64 : failed ? 22 : 28}
                    />
                  </h2>
                  {screen === "cover" ? (
                    <>
                      {failed ? feedback : <p className={ui.tease}>{tease}</p>}
                      <div className={ui.buttons}>
                        <button className={ui.primary} onClick={open}>
                          <MailOpen size={17} />
                          拆开来信
                        </button>
                        {ready && (
                          <button onClick={() => box.tutor.set({ text: "" })}>
                            我想提问
                          </button>
                        )}
                        <button onClick={pause}>
                          <Moon size={16} />
                          歇一歇
                        </button>
                      </div>
                    </>
                  ) : screen === "write" ? (
                    <LetterEditor box={box} offline={offline} />
                  ) : (
                    <>
                      <p className={ui.task}>
                        <ShortText value={letter.verify} limit={120} />
                      </p>
                      {letter.context && (
                        <details className={ui.context}>
                          <summary>
                            {letter.kind === "daily"
                              ? "知行的判断"
                              : "当时的想法"}
                          </summary>
                          <p>{letter.context}</p>
                        </details>
                      )}
                      <div
                        className={ui.options}
                        role="group"
                        aria-label={letter.question}
                      >
                        <strong>{letter.question}</strong>
                        {letter.choices.map((choice, i) => (
                          <button
                            key={choice.label}
                            onClick={() => write({ choice: i, body: "" })}
                          >
                            {choice.label}
                            <ChevronRight size={16} />
                          </button>
                        ))}
                      </div>
                      <div className={ui.buttons}>
                        <button onClick={() => write()}>
                          <Feather size={15} />
                          自己写
                        </button>
                        {ready && letter.kind === "daily" && (
                          <button
                            disabled={!!box.queuedCorrection}
                            onClick={() => write({ body: "", correct: true })}
                          >
                            纠正判断
                          </button>
                        )}
                        <button onClick={() => go("cover")}>收起</button>
                      </div>
                    </>
                  )}
                  {screen !== "write" &&
                    !(failed && screen === "cover") &&
                    feedback}
                </>
              )}
            </div>
          )}
        </div>
      </div>
      {ready &&
        letter &&
        !loading &&
        !asleep &&
        !box.orphan &&
        screen !== "write" && (
          <div className={ui.bottom}>
            {latest && (
              <button
                className={ui.resume}
                onClick={() => box.tutor.open(latest, letter.day)}
              >
                {reviewIndex(latest.study, letter.day) >= 0
                  ? "今天复习"
                  : "接着上次"}{" "}
                · {latest.study.topic.slice(0, 36)}
              </button>
            )}
            {letter.kind === "note" && (
              <button
                onClick={() =>
                  box.tutor.set({
                    text: [letter.title, letter.context]
                      .filter(Boolean)
                      .join("\n"),
                  })
                }
              >
                就这条问
              </button>
            )}
            {screen === "cover" && (
              <button onClick={() => write()}>
                <Feather size={16} />
                写下结果
              </button>
            )}
            {done && !box.queued && (
              <button onClick={() => write()}>
                <Feather size={16} />
                补充结果
              </button>
            )}
            {screen !== "cover" && (
              <button onClick={() => box.tutor.set({ text: "" })}>
                我想提问
              </button>
            )}
            <button onClick={() => ask(letter)}>
              <Sparkles size={16} />
              讨论这封信
            </button>
            {letter.kind === "daily" ? (
              <button onClick={() => details()}>
                查看依据 <ChevronRight size={14} />
              </button>
            ) : (
              <button onClick={() => details(done)}>
                {done
                  ? "回看足迹"
                  : letter.kind === "note"
                    ? "看原记录"
                    : letter.kind === "followup"
                      ? "看跟进"
                      : "看足迹"}{" "}
                <ChevronRight size={14} />
              </button>
            )}
          </div>
        )}
    </section>
  );
}
