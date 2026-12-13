import { useState } from "react";
import { LockKeyhole, Sprout } from "lucide-react";
import type { ModelInfo } from "../lib/model";
import type { Growth } from "./use-growth";
import styles from "./growth.module.css";

export function GrowthSettings({
  growth,
  model,
  themes,
}: {
  growth: Growth;
  model: ModelInfo;
  themes: string[];
}) {
  const { view, busy, error, change } = growth;
  const [draft, edit] = useState<string>();
  const [permission, agree] = useState("");
  const consent = permission === model.version;
  const goal = draft ?? view?.goal ?? "";
  const changed = goal.trim() !== view?.goal;
  const enabled = view?.enabled && model.enabled;
  async function update(action: "goal" | "enable" | "pause" | "reset") {
    if (
      action === "reset" &&
      !confirm(
        "清除私密目标和历次 AI 判断，停止自动成长？你写的笔记和复盘会保留。",
      )
    )
      return;
    if (await change(action, { goal, consent, modelVersion: model.version })) {
      agree("");
      edit(undefined);
    }
  }
  return (
    <section className={"box " + styles.settings} aria-labelledby="auto-growth">
      <div className={styles.top}>
        <h2 id="auto-growth">
          <Sprout />
          自动成长
        </h2>
        <span className={styles.tag}>
          <LockKeyhole size={13} />
          仅自己可见
        </span>
      </div>
      <p className={styles.intro}>
        围绕你的长期目标，每天给一个能验证的行动。你写下结果或纠正判断后，知行会重新对照证据，调整下一步。
      </p>
      <label className={styles.target}>
        我的长期目标
        <textarea
          aria-label="我的长期目标"
          placeholder="例如，我想学会判断一个 AI 功能是否真的改变了用户行为，并能用对照实验验证。"
          rows={3}
          value={goal}
          disabled={!view || busy}
          onChange={(e) => edit(e.target.value)}
          maxLength={500}
        />
      </label>
      {!goal && (
        <div className={styles.themes}>
          <small>从长期母题起笔</small>
          {themes.map((t) => (
            <button key={t} type="button" onClick={() => edit(t)}>
              {t}
            </button>
          ))}
        </div>
      )}
      {!model.enabled ? (
        <div className={styles.notice}>
          可以先保存目标。接入模型后，再开启自动成长。
        </div>
      ) : (
        <div className={styles.privacy}>
          <strong>
            {enabled
              ? "已开启"
              : view?.status === "authorize"
                ? "模型已变更，请重新授权"
                : "尚未开启"}{" "}
            · {model.model} · {new URL(model.baseUrl).host}
          </strong>
          <p>
            开启后，知行会将目标、探索母题、以往判断和相关摘录发给此模型。摘录可能来自私密笔记、手机快记、已导入摘要、复盘、藏书、阅读与课程进度、历史推演。助手也可按问题引用这些材料。
          </p>
          <p>
            按北京时间每日生成一次，有新材料时最多再更新一次，收到反馈后最多再更新两次。即使关闭网页也会运行，可能产生费用。更换模型后需要重新授权。
          </p>
          {(!enabled || changed) && (
            <label className={styles.consent}>
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => agree(e.target.checked ? model.version : "")}
                disabled={busy}
              />
              允许知行使用上述资料并自动调用此模型
            </label>
          )}
        </div>
      )}
      {error && (
        <div role="alert" className={styles.warning}>
          {error}
        </div>
      )}
      <div className={styles.actions}>
        {(!enabled || changed) && model.enabled && (
          <button
            className="primary"
            disabled={!view || busy || !goal.trim() || !consent}
            onClick={() => update("enable")}
          >
            {enabled ? "更新目标并重新生成" : "开启自动成长"}
          </button>
        )}
        {enabled && (
          <button
            className="plain"
            disabled={busy}
            onClick={() => update("pause")}
          >
            暂停自动成长
          </button>
        )}
        {!enabled && changed && (
          <button
            className="plain"
            disabled={!view || busy || !goal.trim()}
            onClick={() => update("goal")}
          >
            只保存目标
          </button>
        )}
        {view?.goal && (
          <button
            className={"link " + styles.forget}
            disabled={busy}
            onClick={() => update("reset")}
          >
            清除成长记忆
          </button>
        )}
      </div>
      {enabled && (
        <small role="status">
          {growth.pending
            ? "正在整理书房材料…"
            : view?.error || "已启用，可在「今日」和「成长」查看。"}
        </small>
      )}
      {enabled && view?.status === "error" && (
        <button
          className="link"
          disabled={busy}
          onClick={() => change("retry", { modelVersion: model.version })}
        >
          重试
        </button>
      )}
    </section>
  );
}
