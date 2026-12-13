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

function River({ step }: { step: number }) {
  return (
    <svg className={ui.river} viewBox="0 0 360 172" aria-hidden="true">
      <defs>
        <linearGradient id="dusk" x2="0" y2="1">
          <stop stopColor="#102338" />
          <stop offset=".57" stopColor="#597f87" />
          <stop offset=".72" stopColor="#efb57e" />
          <stop offset="1" stopColor="#173948" />
        </linearGradient>
        <linearGradient id="lake" x2="0" y2="1">
          <stop stopColor="#436b76" />
          <stop offset="1" stopColor="#102d3a" />
        </linearGradient>
        <radialGradient id="glow">
          <stop stopColor="#ffdc93" stopOpacity=".8" />
          <stop offset="1" stopColor="#ffb95d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path fill="url(#dusk)" d="M0 0h360v172H0z" />
      {Array.from({ length: 46 }, (_, i) => (
        <circle
          key={i}
          className={ui.star}
          style={{ animationDelay: -i * 0.39 + "s" }}
          cx={(i * 73) % 359}
          cy={(i * i * 17) % 78}
          r={i % 4 === 0 ? 0.95 : 0.53}
          fill="#fff3cc"
        />
      ))}
      <circle cx="278" cy="53" r="45" fill="url(#glow)" opacity=".55" />
      <circle cx="278" cy="53" r="15" fill="#fff1c5" />
      <path
        fill="#527079"
        d="M0 101 72 56 95 72 108 68 150 95 188 77 204 82 232 66 290 98 360 65V128H0Z"
      />
      <path
        fill="#30535e"
        d="M0 51Q48 75 68 74T142 101L186 110 238 93 271 100 327 68 360 74V123H0Z"
      />
      <path
        fill="#183b47"
        d="M0 70Q40 79 51 95T152 116L246 111Q319 98 360 63V122H0Z"
      />
      <path fill="url(#lake)" d="M0 117H360V172H0Z" />
      {Array.from({ length: 44 }, (_, i) => (
        <path
          key={i}
          d={
            "M" +
            ((i * 89) % 350) +
            " " +
            (120 + ((i * 7) % 51)) +
            "h" +
            (4 + (i % 16))
          }
          stroke="#97c6c2"
          strokeOpacity=".23"
          strokeWidth=".6"
        />
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <path
          key={i}
          className={ui.star}
          style={{ animationDelay: -i * 0.5 + "s" }}
          d={
            "M" +
            (272 + Math.sin(i * 3) * 6) +
            " " +
            (119 + i * 3.5) +
            "h" +
            (8 + (i % 9))
          }
          stroke="#ffda97"
        />
      ))}
      {[95, 176, 253].map((x, i) => (
        <g key={x} transform={"translate(" + x + " " + [94, 67, 88][i] + ")"}>
          <g className={i < step ? ui.lit : ui.dim}>
            <circle r="23" fill="url(#glow)" />
            <path d="M0 5v5" stroke="#ffbb62" />
            <rect
              x="-4"
              y="-6"
              rx="2"
              width="8"
              height="11"
              fill="#ffc566"
              stroke="#fff3b2"
            />
          </g>
        </g>
      ))}
      <g
        className={ui.boat}
        style={{
          transform: "translate(" + [36, 95, 176, 253][step] + "px, 134px)",
        }}
      >
        <g className={ui.bob}>
          <path
            d="M-20 -3Q0 1 20 -4L12 3H-12Z M-10 -2Q-7 -19 5 -10L9 -1Z"
            fill="#101f2b"
          />
          <circle r="12" cx="8" cy="-6" fill="url(#glow)" />
          <circle r="2" cx="8" cy="-6" fill="#ffeaa4" />
          <path d="M-23 6h30m-19 3h27" stroke="#aaccca" strokeWidth=".6" />
        </g>
      </g>
      {step === 3 && (
        <g className={ui.rise}>
          {Array.from({ length: 14 }, (_, i) => (
            <circle
              key={i}
              cx={16 + i * 25}
              cy={128 - ((i * 23) % 95)}
              r={(i % 3) + 1}
              fill="#ffda82"
            />
          ))}
        </g>
      )}
    </svg>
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
      <div className={ui.sky}>
        <River step={progress.length} />
        <div className={ui.caption}>
          夜 航 <span>·　{finished ? "灯火满江" : scene.name}</span>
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
