import { Check, ChevronRight } from "lucide-react";
import { labels, recommend, type Plan } from "../lib/learning";
import ui from "./letter.module.css";

export function StudyPath({
  plan,
  day,
  choose,
  disabled,
}: {
  plan: Plan;
  day: string;
  choose: (step: number, mode: "teach" | "simplify" | "quiz") => void;
  disabled: boolean;
}) {
  const next = recommend(plan, day);
  const step = plan.steps[plan.current];
  const target = plan.steps[next.index];
  const earliest = plan.steps
    .map((s) => s.due)
    .filter(Boolean)
    .sort()[0];
  return (
    <div className={ui.path}>
      {step.grade !== "unseen" && (
        <p className={ui.evidence}>
          <strong>小橘的判断 · {labels[step.grade]}</strong>
          {step.evidence} <span>{step.due} 再练</span>
        </p>
      )}
      {next.mode === "rest" ? (
        <p>每一步都有了独立应用的记录。{earliest} 再回来试一题。</p>
      ) : (
        <button
          className={ui.courseAction}
          disabled={disabled}
          onClick={() =>
            choose(next.index, next.mode === "review" ? "quiz" : next.mode)
          }
        >
          <span>
            {next.mode === "teach"
              ? "接着学"
              : next.mode === "simplify"
                ? "补一补基础"
                : next.mode === "review"
                  ? "到期复习"
                  : target.grade === "partial" || target.grade === "retry"
                    ? "换道题再练"
                    : "考考我"}{" "}
            · {target.title}
          </span>
          <ChevronRight size={18} />
        </button>
      )}
      <details>
        <summary>
          我的学习路径 · 第 {plan.current + 1} 步，共 {plan.steps.length} 步
        </summary>
        <p>
          {plan.profile.goal || plan.topic} · {plan.profile.level} · 每次{" "}
          {plan.profile.minutes} 分钟
        </p>
        <ol>
          {plan.steps.map((item, i) => (
            <li key={i} aria-current={i === plan.current ? "step" : undefined}>
              <strong>
                {i + 1}. {item.title}
              </strong>
              <span>{item.aim}</span>
              <small>
                {item.grade === "applied" && <Check size={14} />}{" "}
                {labels[item.grade]}
                {item.due && " · " + item.due + " 再练"}
              </small>
              {item.evidence && <small>{item.evidence}</small>}
              <button disabled={disabled} onClick={() => choose(i, "teach")}>
                {item.quiz ? "重新讲解" : "学这一步"}
              </button>
              {i === plan.current && (
                <button
                  disabled={disabled}
                  onClick={() => choose(i, "simplify")}
                >
                  换个讲法
                </button>
              )}
              {item.quiz && (
                <button disabled={disabled} onClick={() => choose(i, "quiz")}>
                  试一题
                </button>
              )}
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
