import { useState } from "react";
import { LockKeyhole, Sprout } from "lucide-react";
import type { ModelInfo } from "../lib/model";
import { principles } from "../lib/principles";
import { ModelSettings } from "./model-settings";
import type { Growth } from "./use-growth";
import styles from "./growth.module.css";

function GrowthScope() {
  return (
    <>
      <p>
        开启后，知行会将目标、探索母题、以往判断、周月回顾和相关摘录发给此模型。摘录可能来自私密笔记、手机快记、已导入摘要、复盘、藏书、阅读与课程进度、历史推演。助手也可按问题引用这些材料。
      </p>
      <p>
        首次开启立即生成，之后每天北京时间早上 7 点生成一次。周一回看上周，每月
        1 日回看上月，和当天行动一起生成。普通笔记、阅读和收藏留到下次选材。
      </p>
      <p>
        写下实践结果或纠正后，当天最多再复核两次。关闭网页后仍可运行，可能产生费用。手动重试、换目标或重新开启可能增加调用。更换模型后需重新授权。
      </p>
    </>
  );
}

export function GrowthSettings({
  growth,
  model,
  onModelChange,
  onFirstRun,
  themes,
}: {
  growth: Growth;
  model: ModelInfo;
  onModelChange: (next: ModelInfo) => void;
  onFirstRun: () => void;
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
        "清除私密目标、历次 AI 判断和周月回顾，停止自动成长？你写的笔记和复盘会保留。",
      )
    )
      return;
    if (await change(action, { goal, consent, modelVersion: model.version })) {
      agree("");
      edit(undefined);
    }
  }
  const settings = (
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
        每天围绕目标做一次验证。每周回看判断和盲点，每月评估方向。是否调整目标，由你决定。
      </p>
      <details className={styles.disclosure}>
        <summary>知行的长期行为准则</summary>
        <dl>
          {principles.map(([title, text]) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </details>
      <label className={styles.target}>
        我的长期目标
        <textarea
          aria-label="我的长期目标"
          placeholder="例如，我想学会判断一个 AI 功能是否真的改变了用户行为，并能用对照实验验证。"
          rows={goal.length > 120 ? 7 : 3}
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
        <div className={styles.notice} role="status">
          {view?.goal && !changed
            ? "目标已保存。接入模型后，可在这里开启自动成长。"
            : "可以先保存目标。接入模型后，再开启自动成长。"}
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
          <GrowthScope />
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
  const firstRun =
    model.source === "none" && view?.goal && !changed && !busy && !error
      ? {
          rev: view.rev,
          preview: (
            <details className={styles.disclosure}>
              <summary>核对目标、资料范围和费用</summary>
              <p>{view.goal}</p>
              <GrowthScope />
            </details>
          ),
          async enable(modelVersion: string) {
            const ok = await change("enable", {
              goal: view.goal,
              consent: true,
              modelVersion,
            });
            if (ok) onFirstRun();
            return ok;
          },
        }
      : undefined;
  return (
    <>
      <ModelSettings info={model} changed={onModelChange} firstRun={firstRun} />
      {settings}
    </>
  );
}
