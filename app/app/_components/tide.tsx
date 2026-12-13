import { useId, type ReactNode } from "react";
import ui from "./coach.module.css";

// Each family shares two cubic curves. The slight changes in phase and height
// give the fine lines the appearance of flowing into and out of one another.
const water = Array.from(
  { length: 21 },
  (_, i) =>
    `M-5 ${110 + i} C85 ${96 + i * 2} 120 ${156 - i} 216 ${108 + i}
    S326 ${40 + i * 5} 396 ${84 + i * 2}`,
).join(" ");
const swell = Array.from(
  { length: 17 },
  (_, i) =>
    `M-5 ${114 + i} C76 ${147 - i * 2} 131 ${80 + i * 3} 234 ${119 + i / 2}
    C316 ${146 - i * 3} 334 ${46 + i * 4} 396 ${55 + i * 2}`,
).join(" ");

export function TideHeading({ children }: { children: ReactNode }) {
  const id = useId();
  return (
    <div className={ui.tide}>
      <svg aria-hidden="true" viewBox="0 0 390 148" fill="none">
        <defs>
          <linearGradient id={id + "-ink"}>
            <stop stopColor="#779b89" stopOpacity=".14" />
            <stop offset=".49" stopColor="#548a84" stopOpacity=".44" />
            <stop offset=".85" stopColor="#126258" stopOpacity=".77" />
            <stop offset="1" stopColor="#327a70" stopOpacity=".48" />
          </linearGradient>
          <linearGradient id={id + "-sun"} x2="0" y2="1">
            <stop stopColor="#cc613f" />
            <stop offset="1" stopColor="#df9770" />
          </linearGradient>
          <pattern
            id={id + "-dots"}
            width="9"
            height="9"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="2" cy="2" r=".7" fill="#44776b" opacity=".26" />
          </pattern>
        </defs>
        <rect
          x="284"
          y="13"
          width="106"
          height="83"
          fill={`url(#${id}-dots)`}
        />
        <circle
          cx="326"
          cy="39"
          r="29"
          stroke="#b56e48"
          strokeOpacity=".38"
          strokeWidth=".6"
        />
        <circle cx="326" cy="39" r="15" fill={`url(#${id}-sun)`} />
        <g stroke={`url(#${id}-ink)`} strokeWidth=".7">
          <path d={water} />
          <path d={swell} opacity=".68" />
        </g>
      </svg>
      <h2 className={ui.heading}>{children}</h2>
    </div>
  );
}
