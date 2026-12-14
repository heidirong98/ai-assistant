import { useState } from "react";
import { memorySource, type MemoryDraft } from "../lib/discussion";
import type { Note } from "../lib/state";
import type { Journal } from "./review";
import ui from "./assistant.module.css";

export function MemoryCard({
  draft,
  turnId,
  notes,
  save,
  busy,
  manual = false,
}: {
  draft?: MemoryDraft | string;
  turnId: string;
  notes: Note[];
  save: Journal["submit"];
  busy: boolean;
  manual?: boolean;
}) {
  const initial =
    typeof draft === "string"
      ? draft
      : draft
        ? "【" + draft.kind + "】" + draft.text
        : "";
  const [body, edit] = useState(initial);
  const [open, show] = useState(!!draft);
  const [saving, wait] = useState(false);
  const [status, tell] = useState("");
  const saved = notes.find(
    (n) => n.id === turnId && n.source === memorySource && !n.public,
  );
  const exists =
    !!saved ||
    notes.some(
      (n) => !n.public && n.source === memorySource && n.body === body.trim(),
    );
  async function confirm() {
    if (saving || busy || exists || !body.trim()) return;
    wait(true);
    try {
      const ok = await save({
        id: turnId,
        time: Date.now(),
        kind: "随想",
        source: memorySource,
        body: body.trim(),
        public: false,
      });
      if (ok) show(false);
      tell(
        ok === "queued"
          ? "记忆已暂存到本机，联网后同步。"
          : ok
            ? "已记住。可在「我的思考」搜索「小橘记忆」修改或删除。"
            : "还没记住，请重试。",
      );
    } catch {
      tell("还没记住，请重试。");
    } finally {
      wait(false);
    }
  }
  if (!manual && !draft) return null;
  return (
    <>
      {open && !exists ? (
        <div className={ui.proposal}>
          <label>
            待确认的记忆
            <textarea
              className={ui.reply}
              rows={3}
              maxLength={600}
              value={body}
              disabled={saving}
              placeholder="例如，讨论新产品时，先问我谁会持续付费。"
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <small>确认后存入私密思考。以后可单独带上，或允许小橘查书房。</small>
          <div className={ui.row}>
            <button
              className={ui.primary}
              disabled={saving || busy || !body.trim()}
              onClick={confirm}
            >
              {saving ? "正在保存…" : "确认记住"}
            </button>
            <button
              className={ui.secondary}
              disabled={saving}
              onClick={() => {
                show(false);
                tell("");
              }}
            >
              取消
            </button>
          </div>
        </div>
      ) : (
        !exists &&
        !status && (
          <button
            className={ui.secondary}
            disabled={busy}
            onClick={() => show(true)}
          >
            让小橘记住
          </button>
        )
      )}
      {(status || exists) && (
        <p role="status">{status || "已记住 · " + (saved?.body ?? body)}</p>
      )}
    </>
  );
}
