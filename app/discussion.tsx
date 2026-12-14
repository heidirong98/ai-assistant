import { useState } from "react";
import type { Note, Message } from "../lib/state";
import type { ModelInfo } from "../lib/model";
import { memorySource, relatedThought, thoughtText } from "../lib/discussion";
import { useAssistant } from "./use-assistant";
import ui from "./assistant.module.css";

export function Recall({
  text,
  notes,
  open,
}: {
  text: string;
  notes: Note[];
  open: (n: Note) => void;
}) {
  const hit = relatedThought(text, notes);
  if (!hit) return null;
  return (
    <div className={ui.recall}>
      <small>你也写过 · {hit.matches.slice(0, 3).join("、")}</small>
      <p>
        {hit.note.body.slice(0, 110)}
        {hit.note.body.length > 110 ? "…" : ""}
      </p>
      <button className="link" onClick={() => open(hit.note)}>
        和这条思考一起聊 →
      </button>
    </div>
  );
}

export function Discussion({
  note,
  notes,
  messages,
  model,
  extra,
  draft,
  edit,
  refresh,
  save,
}: {
  note: Note;
  notes: Note[];
  messages: Message[];
  model: ModelInfo;
  extra?: string;
  draft: string;
  edit: (v: string) => void;
  refresh: () => Promise<void>;
  save: (n: Note) => Promise<boolean>;
}) {
  const { run, working, stop, notice, unsynced } = useAssistant(refresh);
  const history = messages.filter((m) => m.agent?.thoughtId === note.id);
  if (unsynced && !history.some((m) => m.agent?.id === unsynced.agent?.id))
    history.unshift(unsynced);
  const last = history[0];
  const [include, setInclude] = useState(!!extra);
  const [remember, setRemember] = useState(true);
  const [candidate, change] = useState<string>();
  const [status, tell] = useState("");
  const [saving, wait] = useState(false);
  const memory = relatedThought(
    thoughtText(note) + "\n" + draft,
    notes.filter((n) => n.source === memorySource && !n.public),
    note.id,
  )?.note;
  const original = thoughtText(note);
  const addition = [
    remember && memory && "我确认过的记忆：" + memory.body,
    include && extra,
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 4000);
  const material = [
    original.slice(0, addition ? 7998 - addition.length : 8000),
    addition,
  ]
    .filter(Boolean)
    .join("\n\n");
  const opening =
    include && extra
      ? "把新材料和我的思考对照，哪一点值得重新判断？"
      : "帮我挑出最值得验证的一个假设，找一个反例，再问我一个具体问题。";
  async function send() {
    if (working || !model.enabled || (!draft.trim() && last && !include))
      return;
    if (
      await run("ask", {
        q: draft.trim() || opening,
        material,
        topic: "我的思考",
        thoughtId: note.id,
        parent: last?.agent?.id,
        modelVersion: model.version,
      })
    ) {
      edit("");
      setInclude(false);
      tell("");
    }
  }
  async function store() {
    if (!candidate?.trim() || saving) return;
    wait(true);
    const ok = await save({
      id: crypto.randomUUID(),
      time: Date.now(),
      kind: "随想",
      source: memorySource,
      body: candidate.trim(),
      public: false,
    });
    wait(false);
    if (ok) change(undefined);
    tell(
      ok
        ? "已记住。可在「我的思考」搜索「小橘记忆」修改或删除。"
        : "还没记住，请重试。",
    );
  }
  return (
    <section className={ui.stack} aria-label="思考讨论">
      <div className={ui.card}>
        <h2 className={ui.heading}>{last ? "接着聊" : "和小橘聊这条思考"}</h2>
        <p className={ui.thought}>
          {note.body.slice(0, 220)}
          {note.body.length > 220 ? "…" : ""}
        </p>
        {last && (
          <div className={ui.recall}>
            <small>小橘 · 上次聊到</small>
            <p className={ui.thought}>{last.answer}</p>
          </div>
        )}
        {include && (
          <button
            className="link"
            disabled={!!working}
            onClick={() => setInclude(false)}
          >
            已附新材料 · 移除 ×
          </button>
        )}
        {memory && (
          <label className={ui.thought}>
            <input
              type="checkbox"
              checked={remember}
              disabled={!!working}
              onChange={(e) => setRemember(e.target.checked)}
            />{" "}
            带上记忆 · {memory.body}
          </label>
        )}
        {model.enabled ? (
          <>
            <textarea
              className={ui.reply}
              aria-label="继续讨论"
              rows={3}
              maxLength={2000}
              value={draft}
              disabled={!!working}
              placeholder={last && !include ? "说说你现在的判断…" : opening}
              onChange={(e) => edit(e.target.value)}
            />
            <details className={ui.preview}>
              <summary>
                核对发给 {new URL(model.baseUrl).host} 的内容（材料最多 8000
                字）
              </summary>
              <p>
                {[
                  material,
                  last?.question,
                  last?.answer.slice(0, 4000),
                  draft.trim() || opening,
                ]
                  .filter(Boolean)
                  .join("\n\n")}
              </p>
            </details>
            <div className={ui.row}>
              {working ? (
                <button className="plain" onClick={stop}>
                  正在讨论 · 停止
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={saving || (!!last && !draft.trim() && !include)}
                  onClick={send}
                >
                  {last ? "发送" : "请小橘先聊聊"}
                </button>
              )}
              {last && candidate === undefined && (
                <button
                  className="plain"
                  onClick={() => {
                    change(
                      last.answer
                        .match(/建议记住[：:]([^\n]+)/)?.[1]
                        ?.trim()
                        .slice(0, 600) ?? "",
                    );
                    tell("");
                  }}
                >
                  让小橘记住
                </button>
              )}
            </div>
          </>
        ) : (
          <p>
            思考已保存。<a href="/#model">接入模型</a>{" "}
            后可从「我的思考」回来讨论。
          </p>
        )}
        {candidate !== undefined && (
          <div className={ui.recall}>
            <label>
              确认要长期记住的内容
              <textarea
                className={ui.reply}
                maxLength={600}
                value={candidate}
                disabled={saving}
                placeholder="例如，我喜欢先看反例，再下判断。"
                onChange={(e) => change(e.target.value)}
              />
            </label>
            <small>私密保存，相关讨论时可带上这条记忆。</small>
            <div className={ui.row}>
              <button
                className="primary"
                disabled={saving || !!working || !candidate.trim()}
                onClick={store}
              >
                确认记住
              </button>
              <button
                className="plain"
                disabled={saving}
                onClick={() => change(undefined)}
              >
                取消
              </button>
            </div>
          </div>
        )}
        <p role="status">{notice || status}</p>
        <small>
          讨论存入私密推演，书房保留最近 80 条问答。每次接着上轮问答聊。
        </small>
      </div>
      {history.length > 0 && (
        <details className={ui.card}>
          <summary>讨论记录 · {history.length} 轮</summary>
          {history.map((m) => (
            <div key={m.agent!.id} className={ui.recall}>
              <b>{m.question}</b>
              <p className={ui.thought}>{m.answer}</p>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
