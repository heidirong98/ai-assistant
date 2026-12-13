import { useState } from "react";
import { ArrowRight, BookOpen, RotateCcw } from "lucide-react";
import { articles, type Article } from "../../../lib/content";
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

function Lantern({ lit, delay }: { lit: boolean; delay: number }) {
  return (
    <g className={ui.swing} style={{ animationDelay: delay + "s" }}>
      <path d="M0 0V48" stroke="#743622" />
      <g transform="translate(0 23)">
        {lit && <circle className={ui.star} r="41" fill="url(#halo)" />}
        <g key={String(lit)} className={lit ? ui.lit : undefined}>
          <ellipse rx="18" ry="15" fill={lit ? "url(#flame)" : "url(#silk)"} />
          <g
            stroke={lit ? "#de6625" : "#ffb66a"}
            strokeWidth=".7"
            fill="none"
            opacity=".68"
          >
            <ellipse rx="13" ry="14.8" />
            <ellipse rx="5.5" ry="14.8" />
          </g>
          {[-16, 13].map((y) => (
            <g key={y} transform={`translate(-7 ${y})`}>
              <rect width="14" height="4" rx="1" fill="#753622" />
              <path d="M1 2H13" stroke="#efb656" />
            </g>
          ))}
          <circle cy="19" r="2.1" fill="#e19c3b" />
          <path d="M0 21L-2.4 33Q0 35 2.4 33Z" fill="#bd4123" />
          <path d="M0 22V33M-2 23H2" stroke="#f29642" strokeWidth=".8" />
        </g>
      </g>
    </g>
  );
}

function River({ step }: { step: number }) {
  const [jump, play] = useState(0);
  const [x, y] = [
    [48, 139],
    [130, 131],
    [201, 145],
    [277, 137],
  ][step];
  return (
    <button
      type="button"
      className={ui.play}
      aria-label="逗逗船上的橘猫"
      onClick={() => play(jump + 1)}
    >
      <svg viewBox="0 0 360 172" className={ui.river} aria-hidden="true">
        <defs>
          <radialGradient id="silk" cx=".4" cy=".4" r=".6">
            <stop stopColor="#f88753" />
            <stop offset=".75" stopColor="#ce4529" />
            <stop offset="1" stopColor="#912b1a" />
          </radialGradient>
          <radialGradient id="flame">
            <stop stopColor="#fffddd" />
            <stop offset=".62" stopColor="#ffcd52" />
            <stop offset="1" stopColor="#f46220" />
          </radialGradient>
          <radialGradient id="halo">
            <stop stopColor="#ffb62c" />
            <stop offset="1" stopColor="#ffb62c" stopOpacity="0" />
          </radialGradient>
        </defs>
        <image href="/mountain.png" x="-145" width="516" height="172" />
        <path
          d="M-8 32C80 6 138 44 191 -6"
          stroke="#673822"
          strokeWidth="1.1"
          fill="none"
        />
        {[
          [35, 23.4, 1.18],
          [89, 21.8, 0.91],
          [138, 19.8, 0.7],
        ].map(([cx, cy, size], i) => (
          <g key={cx} transform={`translate(${cx} ${cy}) scale(${size})`}>
            <Lantern lit={i < step} delay={-i * 1.4} />
          </g>
        ))}
        {Array.from({ length: step }, (_, i) => (
          <g key={i} transform={`translate(${[35, 89, 138][i]} 122)`}>
            <path
              className={ui.star}
              stroke="#df9034"
              strokeLinecap="round"
              fill="none"
              d="M-4 0h7m-11 4h13m-8 3h13m-19 5h10m-4 5h9m-15 6h8m-2 6h5"
            />
          </g>
        ))}
        <g
          className={ui.boat}
          style={{ transform: `translate(${x}px,${y}px)` }}
        >
          <path
            d="M-35 2Q0 12 30 2L18 8H-21ZM-16 11H8L-6 14Z"
            fill="#744331"
            opacity=".19"
          />
          <path
            d="M-46 4h23m-14 4h28m20-2h25"
            stroke="#ffffee"
            strokeLinecap="round"
          />
          <g className={ui.bob}>
            <path d="M-22 -12L-39 6" stroke="#713d25" strokeWidth="2" />
            <path d="M-31 -6Q-30 -26 -18 -25Q-3 -25 0 -5Z" fill="#875233" />
            <path
              d="M-27 -7Q-26 -21 -17 -24M-21 -6Q-21 -20 -13 -23"
              stroke="#d99855"
              fill="none"
            />
            <path d="M-16 -5Q-14 -38 0 -6Z" fill="#3f3027" />
            <g key={jump} className={jump ? ui.jump : undefined}>
              <path
                d="M7 -9Q-3 -5 -4 -14Q-5 -20 -8 -17"
                fill="none"
                stroke="#db702b"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <ellipse cx="10" cy="-13" rx="8" ry="9" fill="#db702b" />
              <path
                d="M4 -16L-6 -20L-3 -16L-7 -14L5 -15H16"
                stroke="#ad3223"
                strokeWidth="2"
                fill="#bd3d25"
              />
              <path
                d="M1 -23L2 -33L8 -29Q11 -30 15 -29L21 -33L21 -23Q22 -16 11 -16Q0 -16 1 -23"
                fill="#f59e44"
                stroke="#a55325"
                strokeWidth=".8"
              />
              <path
                d="M2 -21Q6 -20 11 -25Q15 -20 20 -21Q19 -16 11 -16Q3 -16 2 -21"
                fill="#fff8de"
              />
              <path d="M9 -29l1 3m3 -3v3" stroke="#bc5824" strokeWidth="1.5" />
              <g fill="#46291c">
                <circle cx="6" cy="-23" r="1.2" />
                <circle cx="16" cy="-23" r="1.2" />
                <path d="M10 -21h3l-1.5 1.6Z" />
              </g>
              <path
                d="M4 -20l-6 -1m6 2l-5 1m19 -2l6 -1m-6 2l5 1"
                stroke="#693824"
                strokeWidth=".6"
              />
            </g>
            <path d="M-36 -10Q1 -2 35 -12L22 0H-24Z" fill="#573327" />
            <path d="M-34 -9Q1 -1 33 -11L28 -6Q1 0 -29 -5Z" fill="#b26838" />
            <path
              d="M-36 -10Q1 -2 35 -12"
              stroke="#f8c478"
              fill="none"
              strokeWidth="1.6"
            />
          </g>
        </g>
        {step === 3 && (
          <g className={ui.rise}>
            {Array.from({ length: 20 }, (_, i) => (
              <circle
                key={i}
                cx={16 + i * 17}
                cy={128 - ((i * 23) % 75)}
                r={(i % 3) + 0.5}
                fill="#de842c"
              />
            ))}
          </g>
        )}
      </svg>
    </button>
  );
}

export function Voyage({
  day,
  open,
}: {
  day: string;
  open: (a: Article) => void;
}) {
  const key = "zhixing-voyage-v1";
  const [progress, set] = useState(() => {
    try {
      const [date, value] = sessionStorage.getItem(key)?.split("/") ?? [];
      if (date === day && /^[01]{0,3}$/.test(value)) return value;
    } catch {}
    return "";
  });
  const [show, setShow] = useState(!!progress);
  const stage = progress.length - (show ? 1 : 0);
  const station = (index: number) =>
    scenes[
      (Math.floor(Date.parse(day) / 86400000) + index * 2) % scenes.length
    ];
  const scene = station(stage);
  const finished = progress.length === 3;
  function update(value: string) {
    set(value);
    setShow(!!value);
    try {
      sessionStorage.setItem(key, day + "/" + value);
    } catch {}
  }
  return (
    <section className={ui.voyage} aria-label="夜航">
      <River step={progress.length} />
      <div className={ui.sky}>
        <div className={ui.caption}>
          <span>{finished ? "灯火满江" : scene.name}</span>
        </div>
        <span className={ui.count}>{progress.length} / 3 盏</span>
      </div>
      <div key={stage + "-" + show} className={ui.text} aria-live="polite">
        {show ? (
          <>
            <h2>
              {finished
                ? "三盏灯亮了，靠岸歇一会儿。"
                : scene.name + " · 点亮一盏灯"}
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
