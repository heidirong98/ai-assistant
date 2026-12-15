import { useEffect, useRef, useState } from "react";
import type { MemoryView } from "../lib/memory-center";
import type { parseReview } from "../lib/memory-review";
import { privateFetch } from "./session";
import ui from "./memory-center.module.css";
export type Snapshot = MemoryView & {
  model?: { version: string; host: string; name: string };
};

export function MemoryReview({
  data,
  correct,
  disabled,
}: {
  data: Snapshot;
  correct: () => void;
  disabled: boolean;
}) {
  const [ids, choose] = useState<string[]>([]);
  const [result, show] = useState<ReturnType<typeof parseReview>>();
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const { model, saved, rev, cursor } = data;
  async function review() {
    if (!ids.length || !model || controller.current) return;
    const request = new AbortController();
    controller.current = request;
    wait(true);
    fail("");
    show(undefined);
    try {
      const res = await privateFetch("/api/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: request.signal,
        body: JSON.stringify({
          action: "review",
          version: model.version,
          rev,
          cursor,
          ids,
        }),
      });
      const answer = await res.json();
      if (!res.ok) {
        fail(
          res.status === 409
            ? "记忆或模型已更新，请重新打开记忆中心。"
            : answer?.error || "暂时无法分析，请重试。",
        );
        return;
      }
      show(answer);
    } catch {
      fail(request.signal.aborted ? "已停止。" : "未能连接小橘，选择已保留。");
    } finally {
      wait(false);
      controller.current = null;
    }
  }
  return (
    <details className={ui.review}>
      <summary>小橘怎么理解我？</summary>
      {!model ? (
        <p>接入模型后可以一起核对。现在可以直接查看、纠正下方的记忆。</p>
      ) : (
        <>
          <small>
            只把勾选的记忆正文、分类和纠正标记发给 {model.host}（{model.name}
            ），最多 8 条，调用一次。分析只在本页显示。
          </small>
          {saved.map((n) => (
            <label key={n.id}>
              <input
                type="checkbox"
                checked={ids.includes(n.id)}
                disabled={
                  disabled ||
                  busy ||
                  (!ids.includes(n.id) && ids.length >= 8) ||
                  n.text.length > 600
                }
                onChange={(e) => {
                  show(undefined);
                  fail("");
                  choose(
                    e.target.checked
                      ? [...ids, n.id]
                      : ids.filter((id) => id !== n.id),
                  );
                }}
              />
              <span>
                {n.kind} · {n.text}
                {n.corrected && "（已纠正）"}
                {n.text.length > 600 && "（超过 600 字）"}
              </span>
            </label>
          ))}
          {busy ? (
            <button onClick={() => controller.current?.abort()}>
              正在核对 · 停止
            </button>
          ) : (
            <button
              className={ui.primary}
              disabled={!ids.length || disabled}
              onClick={() => void review()}
            >
              发送所选记忆（{ids.length}）
            </button>
          )}
          {error && <p role="alert">{error}</p>}
          {result && (
            <div role="status" className={ui.item}>
              <b>小橘的暂时理解</b>
              <p>{result.understanding}</p>
              {result.refs.map((ref) => (
                <blockquote key={ref}>
                  依据 · {saved.find((n) => n.id === ids[ref - 1])?.text}
                </blockquote>
              ))}
              <b>还想和你核对</b>
              <p>{result.uncertain}</p>
              <button disabled={disabled} onClick={correct}>
                写下我的纠正
              </button>
            </div>
          )}
        </>
      )}
    </details>
  );
}
