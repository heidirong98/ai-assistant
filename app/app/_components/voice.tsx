import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import css from "../mobile.module.css";

type Recognition = {
  lang: string;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }) => void)
    | null;
  onend: () => void;
  onerror: () => void;
  start(): void;
  stop(): void;
  abort(): void;
};
type Speech = new () => Recognition;
export function Voice({
  append,
  disabled,
  listening,
  set,
}: {
  append: (s: string) => void;
  disabled: boolean;
  listening: boolean;
  set: (value: boolean) => void;
}) {
  const active = useRef<Recognition | null>(null);
  const [help, hint] = useState("");
  useEffect(
    () => () => {
      if (active.current) {
        active.current.onresult = null;
        active.current.abort();
        active.current = null;
      }
    },
    [],
  );
  function toggle() {
    if (active.current) {
      active.current.stop();
      return;
    }
    const browser = window as Window & {
      SpeechRecognition?: Speech;
      webkitSpeechRecognition?: Speech;
    };
    const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    const fallback = "可点文字框，再点 iPhone 键盘上的麦克风听写。";
    if (!Speech) {
      hint(fallback);
      return;
    }
    try {
      const speech = new Speech();
      speech.lang = "zh-CN";
      speech.onresult = (e) => {
        const text = Array.from(e.results, (r) => r[0]?.transcript ?? "").join(
          "",
        );
        if (text) append(text);
      };
      speech.onerror = () => hint("没有听清或未获麦克风权限。" + fallback);
      speech.onend = () => {
        active.current = null;
        set(false);
      };
      speech.start();
      active.current = speech;
      hint("");
      set(true);
    } catch {
      hint(fallback);
    }
  }
  return (
    <div className={css.voice}>
      <button
        type="button"
        aria-pressed={listening}
        onClick={toggle}
        disabled={disabled}
      >
        {listening ? (
          <>
            <span className={css.voiceDot} aria-hidden="true" />
            <Square size={14} />
            正在听 · 停止
          </>
        ) : (
          <>
            <Mic size={16} />
            语音快记
          </>
        )}
      </button>
      <small aria-live="polite">
        {help || "听写由系统或浏览器提供，可能联网。知行只保存确认后的文字。"}
      </small>
    </div>
  );
}
