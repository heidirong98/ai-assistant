"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { Article } from "../lib/content";
import type { ModelInfo } from "../lib/model";
import { englishSource, translatedPage } from "../lib/reading-chinese";
import { privateFetch } from "./session";
import css from "./readings.module.css";

export function TranslatedPage({
  article,
  onOpen,
}: {
  article: Article;
  onOpen?: () => void;
}) {
  const url = translatedPage(article);
  if (!url) return null;
  const label =
    "用 Google 翻译公开原网页《" +
    (article.zh?.title ?? article.title) +
    "》（新标签页）";
  return (
    <a
      className={css.original}
      href={url}
      aria-label={label}
      title={label}
      onClick={onOpen}
      target="_blank"
      rel="noopener noreferrer"
    >
      中文译页 <ArrowUpRight size={14} />
    </a>
  );
}

type LanguagePair = { sourceLanguage: string; targetLanguage: string };
type BrowserTranslator = {
  availability(pair: LanguagePair): Promise<string>;
  create(pair: LanguagePair & { signal: AbortSignal }): Promise<{
    translate(text: string): Promise<string>;
    destroy(): void;
  }>;
};
const pair = { sourceLanguage: "en", targetLanguage: "zh-Hans" };
function localTranslator() {
  return (window as Window & { Translator?: BrowserTranslator }).Translator;
}

function Passage({ article }: { article: Article }) {
  const [text, edit] = useState(
    article.origin?.kind === "摘要"
      ? [article.title, ...article.body].join("\n\n")
      : "",
  );
  const [local, setLocal] = useState(false);
  const [model, setModel] = useState<ModelInfo | null>();
  const [busy, setBusy] = useState<AbortController>();
  const [result, show] = useState("");
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    localTranslator()
      ?.availability(pair)
      .then((status) => {
        if (!signal.aborted) setLocal(status !== "unavailable");
      })
      .catch(() => {});
    privateFetch("/api/model", { signal, cache: "no-store" })
      .then(async (r) => {
        const info = r.ok ? await r.json() : null;
        if (!signal.aborted) setModel(info);
      })
      .catch(() => {
        if (!signal.aborted) setModel(null);
      });
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => () => busy?.abort(), [busy]);

  async function translate(usingDevice: boolean) {
    const controller = new AbortController();
    const { signal } = controller;
    setBusy(controller);
    fail("");
    show("");
    try {
      if (usingDevice) {
        const translator = await localTranslator()!.create({ ...pair, signal });
        try {
          const translated = await translator.translate(text);
          if (!signal.aborted) show(translated);
        } finally {
          translator.destroy();
        }
      } else {
        const r = await privateFetch("/api/readings/translate", {
          method: "POST",
          signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            modelVersion: model?.version,
            consent: true,
          }),
        });
        if (r.status === 409) {
          setModel(undefined);
          retry((n) => n + 1);
          fail("模型设置已变更，请重新核对后发送。");
          return;
        }
        if (!r.ok) throw Error();
        const { translation } = await r.json();
        if (!signal.aborted) show(translation);
      }
    } catch {
      if (!signal.aborted)
        fail(
          usingDevice
            ? "设备翻译不可用。可以重试或使用网页翻译。"
            : "翻译失败，原文已保留。请检查网络后重试。",
        );
    } finally {
      if (!signal.aborted) setBusy(undefined);
    }
  }
  return (
    <div className={css.passage}>
      {local || model?.enabled ? (
        <>
          <textarea
            rows={5}
            maxLength={4000}
            aria-label="待译英文"
            placeholder="粘贴想读懂的英文段落，最多 4000 字符"
            value={text}
            disabled={!!busy}
            onChange={(e) => {
              edit(e.target.value);
              show("");
              fail("");
            }}
          />
          {local && (
            <div>
              设备翻译在浏览器内完成，首次使用可能下载语言包。
              <button
                disabled={!!busy || !text.trim()}
                onClick={() => translate(true)}
              >
                在此设备翻译
              </button>
            </div>
          )}
          {model?.enabled && (
            <div>
              仅将框内英文发送给 {model.model}（{new URL(model.baseUrl).host}
              ），可能产生费用。译文不存入书房。
              <button
                disabled={!!busy || !text.trim()}
                onClick={() => translate(false)}
              >
                确认发送给模型翻译
              </button>
            </div>
          )}
        </>
      ) : model === undefined ? (
        "正在检查可用的翻译方式…"
      ) : (
        <div>
          当前没有可用的站内翻译。可复制英文到
          <a
            className={css.original}
            target="_blank"
            rel="noopener noreferrer"
            href="https://translate.google.com/?sl=en&tl=zh-CN&op=translate"
          >
            Google 翻译 <ArrowUpRight size={14} />
          </a>
          或接入模型后重试。
          <button
            onClick={() => {
              setModel(undefined);
              retry((n) => n + 1);
            }}
          >
            重新检查
          </button>
        </div>
      )}
      {busy && (
        <div role="status">
          正在准备译文…
          <button
            onClick={() => {
              busy.abort();
              setBusy(undefined);
            }}
          >
            停止
          </button>
        </div>
      )}
      {error && <div role="alert">{error}</div>}
      {result && (
        <div className={css.translation} role="status">
          {result}
        </div>
      )}
    </div>
  );
}

export function ReadingBody({ article }: { article: Article }) {
  const [opened, setOpened] = useState(false);
  const { zh, origin } = article;
  const original = article.body.map((text, i) => <p key={i}>{text}</p>);
  const isEnglish = englishSource(article);
  return (
    <>
      {zh && <p>{zh.summary}</p>}
      {zh && origin?.kind === "摘要" ? (
        <details className={css.english}>
          <summary>对照英文摘要</summary>
          <div lang="en">
            <strong>{article.title}</strong>
            {original}
          </div>
        </details>
      ) : (
        original
      )}
      {isEnglish && (
        <details
          className={css.english}
          onToggle={(e) => {
            if (e.currentTarget.open) setOpened(true);
          }}
        >
          <summary>
            {!zh && origin?.kind === "摘要" ? "翻译标题和摘要" : "翻译英文段落"}
          </summary>
          {opened && <Passage article={article} />}
        </details>
      )}
    </>
  );
}
