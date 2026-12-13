import { useState } from "react";
import { preload } from "react-dom";
import { ArrowRight, BookOpen, RotateCcw } from "lucide-react";
import { articles, type Article } from "../../../lib/content";
import landscape from "../../../public/mobile/voyage.webp";
import ui from "./voyage.module.css";

const scenes = [
  {
    verse: ["一声问候落在水面", "留一段安静，等潮来"],
    name: "听潮",
    question: "约好四点同步。现在两点，群里很安静。你会怎么做？",
    reading: 3,
    options: [
      [
        "再问一句进度",
        "对方回了「在做」，你却还是不放心。也许你真正想确认的是，哪件事会耽误交付。",
      ],
      [
        "先等一等",
        "三点，对方主动说出了一个风险。你省下了一次催问。下次可以提前约好，遇到阻碍随时说。",
      ],
    ],
  },
  {
    verse: ["窗里一盏灯忽明忽暗", "有人提灯，先走了一步"],
    name: "观岸",
    question: "酒店收到了新预警。怎样看出它真的有用？",
    reading: 6,
    options: [
      [
        "看看多少人点开",
        "打开率很高，前台却说每天都得手动关掉弹窗。点开可能是为了让它消失。",
      ],
      [
        "跟着前台看一次",
        "她看完提醒，提前给客人打了电话。你找到了一个可以验证的变化，接下来看看没有提醒时她会怎么做。",
      ],
    ],
  },
  {
    verse: ["雨打竹叶，脚步慢了下来", "且听一程雨"],
    name: "听雨",
    question: "路上忽然落雨。苏轼写下「何妨吟啸且徐行」。哪个字让你停了一下？",
    reading: 7,
    options: [
      [
        "「徐」，慢慢走",
        "「徐」落在脚步上。雨还在下，人却能决定自己的速度。下次想催人时，也可以先慢一拍。",
      ],
      [
        "「且」，暂且如此",
        "「且」给自己留了一点余地。不必先想清整段路怎么走，眼前这几步就可以从容。",
      ],
    ],
  },
  {
    verse: ["旧日的刻度浮在水面", "抬眼，远山也有了尺度"],
    name: "辨风",
    question: "一间房原价 980，今晚 680。你觉得划算吗？",
    reading: 2,
    options: [
      [
        "省了三百，挺值",
        "隔壁同档的房间只卖 580。最先看到的 980，悄悄替你挑了比较的起点。",
      ],
      [
        "先把原价遮住",
        "只看今晚 680，你会自然地想到别家卖多少。换一个参照，便能看见原价对判断的影响。",
      ],
    ],
  },
  {
    verse: ["昨日的风还在吹", "同行的人换了，风向也换了"],
    name: "拾忆",
    question: "平时喜欢安静，这次带父母住店，要靠近电梯。助手该记住什么？",
    reading: 0,
    options: [
      [
        "记住最新要求",
        "下次独自出差，它还是选了电梯口。记住了最新的话，却丢掉了那句话成立的条件。",
      ],
      [
        "把同行的人也记上",
        "再订房时，它先问「这次也是和父母一起吗？」一条带着场景的记忆，让人有机会改主意。",
      ],
    ],
  },
  {
    verse: ["我走近一片竹林", "我退一步，竹影入画"],
    name: "借景",
    question: "走进一座园子，墙上只开了一扇小窗。你想站在哪里？",
    reading: 5,
    options: [
      [
        "靠近窗，向外看",
        "走近时窗框退到视野外，整片竹林扑面而来。人的脚步也在改变这座园子的尺度。",
      ],
      [
        "退几步，连墙一起看",
        "白墙留出大片空白，几枝竹子就成了画。窗没有增加风景，却决定你先看到什么。",
      ],
    ],
  },
];

function River({ step }: { step: number }) {
  preload(landscape.src, { as: "image" });
  const [ripple, setRipple] = useState({ x: 108, y: 137, id: 0 });
  return (
    <button
      type="button"
      className={ui.play}
      aria-label="轻触江面，泛起涟漪"
      onClick={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const x = event.detail
          ? ((event.clientX - bounds.left) * 360) / bounds.width
          : 108;
        const y = ((event.clientY - bounds.top) * 172) / bounds.height;
        setRipple({
          x: Math.max(24, Math.min(258, x)),
          y: y >= 130 && y <= 147 ? y : 137,
          id: ripple.id + 1,
        });
      }}
    >
      <svg viewBox="0 0 360 172" className={ui.river} aria-hidden="true">
        <defs>
          <linearGradient id="dusk" x2="0" y2="1">
            <stop stopColor="#fff8e9" />
            <stop offset=".29" stopColor="#8191a0" />
            <stop offset=".52" stopColor="#c8af9f" />
            <stop offset=".73" stopColor="#829494" />
            <stop offset=".81" stopColor="#70858a" />
            <stop offset="1" stopColor="#fff8e9" />
          </linearGradient>
          <radialGradient id="afterglow">
            <stop stopColor="#ffe5ac" />
            <stop offset=".34" stopColor="#ffaf65" stopOpacity=".48" />
            <stop offset="1" stopColor="#f39259" stopOpacity="0" />
          </radialGradient>
        </defs>
        <image href={landscape.src} x="-145" width="516" height="172" />
        <g className={ui.dusk} opacity={[0, 0.22, 0.5, 0.82][step]}>
          <rect width="360" height="172" fill="url(#dusk)" />
        </g>
        <g className={ui.light} opacity={[0, 0.76, 0.55, 0.24][step]}>
          <ellipse cx="220" cy="64" rx="83" ry="41" fill="url(#afterglow)" />
          <ellipse cx="220" cy="134" rx="37" ry="23" fill="url(#afterglow)" />
          <path
            className={ui.glint}
            fill="none"
            stroke="#fff4c7"
            strokeWidth=".75"
            d="M218 120h5m-10 3h9m-3 2h8m-19 3h12m-4 4h15m-19 5h9m-3 4h9m-19 6h12"
          />
        </g>
        {/* Light falls inside the painted boat's cabin. */}
        <g className={ui.light} opacity={[0, 0, 0.6, 1][step]}>
          <circle cx="178" cy="121.5" r="8" fill="url(#afterglow)" />
          <circle cx="178" cy="121.5" r="1.1" fill="#fff1c5" />
          <path
            className={ui.glint}
            fill="none"
            stroke="#ffdc96"
            d="M177 126h2m-3 2h5m-4 3h2m-5 3h5m-2 4h4"
          />
        </g>
        <g transform={`translate(${ripple.x} ${ripple.y})`}>
          {ripple.id > 0 && (
            <g
              key={ripple.id}
              className={ui.ripple}
              fill="none"
              strokeWidth=".6"
            >
              <ellipse rx="28" ry="4" stroke="#556d68" />
              <ellipse rx="27" ry="3.5" stroke="#fff9e9" />
              <ellipse rx="16" ry="2" stroke="#fff9e9" />
            </g>
          )}
        </g>
      </svg>
    </button>
  );
}

export function Voyage({
  day,
  open,
}: {
  day: string | undefined;
  open: (a: Article) => void;
}) {
  const key = "zhixing-voyage-v1";
  const [trip, setTrip] = useState(() => {
    if (typeof window === "undefined") return null;
    try {
      const [date, value] = sessionStorage.getItem(key)?.split("/") ?? [];
      if (date && /^[01]{0,3}$/.test(value)) return { date, value };
    } catch {}
    return null;
  });
  const [showReply, setShow] = useState(true);
  // Keep the preloaded river mounted as the device date becomes available.
  if (!day)
    return (
      <section className={ui.voyage} aria-label="夜航" aria-busy="true">
        <River step={0} />
      </section>
    );
  const progress = trip?.date === day ? trip.value : "";
  const show = !!progress && showReply;
  const stage = progress.length - (show ? 1 : 0);
  const station = (index: number) =>
    scenes[
      (Math.floor(Date.parse(day) / 86400000) + index * 2) % scenes.length
    ];
  const scene = station(stage);
  const finished = progress.length === 3;
  const update = (value: string) => {
    setTrip({ date: day, value });
    setShow(!!value);
    try {
      sessionStorage.setItem(key, day + "/" + value);
    } catch {}
  };
  return (
    <section className={ui.voyage} aria-label="夜航">
      <River step={progress.length} />
      <div className={ui.sky}>
        <div className={ui.caption}>
          <span>{finished ? "归舟" : scene.name}</span>
        </div>
        <span className={ui.count}>已行 {progress.length} / 3 站</span>
      </div>
      <div key={stage + "-" + show} className={ui.text} aria-live="polite">
        {show ? (
          <>
            <h2>
              {finished
                ? "靠岸了，歇一会儿。"
                : scene.verse[Number(progress.at(-1))]}
            </h2>
            <p>{scene.options[Number(progress.at(-1))][1]}</p>
            {finished && (
              <div className={ui.poem}>
                <small>沿途的选择，写成了这首小诗</small>
                {progress.split("").map((choice, i) => (
                  <div key={i}>{station(i).verse[Number(choice)]}</div>
                ))}
              </div>
            )}
            <div className={ui.row}>
              <button onClick={() => open(articles[scene.reading])}>
                <BookOpen size={15} />
                读一篇相关短文
              </button>
              {finished ? (
                <button onClick={() => update("")}>
                  <RotateCcw size={14} />
                  再航一次
                </button>
              ) : (
                <button onClick={() => setShow(false)}>
                  下一站
                  <ArrowRight size={15} />
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <h2>{scene.question}</h2>
            {scene.options.map(([choice], i) => (
              <button
                className={ui.choice}
                key={choice}
                onClick={() => update(progress + i)}
              >
                {choice}
                <ArrowRight size={16} />
              </button>
            ))}
          </>
        )}
      </div>
    </section>
  );
}
