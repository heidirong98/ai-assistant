import { MemoryCard } from "./memory-draft";
import type { Journal } from "./review";
import { ArrowUpRight, Check, CornerDownRight, ListChecks } from "lucide-react";
import type { ReactNode } from "react";
import type { Message, Note } from "../lib/state";
import type { AgentStep } from "../lib/followups";
import ui from "./assistant.module.css";
import { RichAnswer } from "./rich-answer";

export type Source = NonNullable<Message["sources"]>[number];

export function Steps({ items }: { items: AgentStep[] }) {
  return (
    <ol className={ui.steps}>
      {items.map(({ label, detail }, i) => (
        <li key={i}>
          <span>{i + 1}</span>
          <div>
            <b>{label}</b> <span>{detail}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

type Actions = {
  save: Journal["submit"];
  notes: Note[];
  busy: boolean;
  adopt: (id: string) => void;
  resume: (message: Message) => void;
  source: (s: Source, label: string) => ReactNode;
};

function Exchange({
  message,
  save,
  index,
  notes,
  busy,
  adopt,
  resume,
  source,
}: Actions & { message: Message; index: number }) {
  const { agent, question, answer, sources, by } = message;
  return (
    <article id={"chat-" + index} className={ui.exchange}>
      <div className={ui.question}>{question}</div>
      <div className={ui.meta}>
        <b>{by}</b>
        {!!agent?.calls && <span>{agent.calls} 次模型调用</span>}
        {!!agent?.calls && !agent.steps.length && <span>本次未使用工具</span>}
        {agent?.parent && <span>接续追问</span>}
        {agent && (
          <time dateTime={new Date(agent.time).toISOString()}>
            {new Date(agent.time).toLocaleString("zh-CN", {
              month: "numeric",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "Asia/Shanghai",
            })}
          </time>
        )}
      </div>
      <RichAnswer text={answer} />
      {!!sources?.length && (
        <div className={ui.sources}>
          {sources.map((s) => {
            const label = "[" + s.ref + "] " + s.kind + " · " + s.title;
            return (
              <div key={s.ref}>
                {s.url ? (
                  <a
                    className={ui.link}
                    href={s.url}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    {label}
                    <ArrowUpRight size={14} />
                  </a>
                ) : (
                  source(s, label)
                )}
              </div>
            );
          })}
        </div>
      )}
      {agent && (
        <RunDetails
          agent={agent}
          notes={notes}
          busy={busy}
          adopt={adopt}
          save={save}
        />
      )}
      {agent && (
        <button
          className={ui.link}
          disabled={busy}
          onClick={() => resume(message)}
        >
          <CornerDownRight size={15} />
          接着问
        </button>
      )}
    </article>
  );
}

export function History({
  messages,
  clear,
  ...actions
}: Actions & { messages: Message[]; clear?: () => void }) {
  if (!messages.length) return null;
  return (
    <section className={ui.card} aria-label="推演记录">
      <div className={ui.row}>
        <h2 className={ui.heading}>{clear ? "推演记录" : "最近的推演"}</h2>
        {clear && (
          <button disabled={actions.busy} className={ui.subtle} onClick={clear}>
            清空记录
          </button>
        )}
      </div>
      {messages.map((m, index) => (
        <Exchange
          {...actions}
          key={m.agent?.id ?? index}
          message={m}
          index={index}
        />
      ))}
    </section>
  );
}

export function RunDetails({
  agent,
  notes,
  busy,
  adopt,
  save,
  manual,
  fallback,
}: Pick<Actions, "notes" | "busy" | "adopt" | "save"> & {
  agent: NonNullable<Message["agent"]>;
  manual?: boolean;
  fallback?: string;
}) {
  const proposal = agent?.proposal;
  const accepted =
    proposal && notes.find((note) => note.id === "agent:" + agent.id);
  return (
    <>
      {manual && (
        <small>
          {agent.calls} 次模型请求 ·{" "}
          {agent.steps.length ? "有操作记录" : "直接回答"}
        </small>
      )}
      {manual && " "}
      <MemoryCard
        turnId={agent.id}
        draft={agent.memoryClosed ? undefined : (agent.memory ?? fallback)}
        notes={notes}
        save={save}
        busy={busy}
        manual={manual && !agent.memoryClosed}
      />
      {!!agent?.steps.length && (
        <details className={ui.trace}>
          <summary>查看 {agent.steps.length} 步操作</summary>
          <Steps items={agent.steps} />
        </details>
      )}
      {proposal && (
        <div className={ui.proposal}>
          <b>
            <ListChecks size={17} />
            {accepted
              ? "已采纳 · " + accepted.checkOn + " 回看"
              : "跟进建议 · " + proposal.days + " 天后回看"}
          </b>
          <p>{accepted?.body || proposal.action}</p>
          <div className={ui.muted}>
            验证标准 · {accepted?.hypothesis || proposal.verify}
          </div>
          {!accepted && (
            <button
              className={ui.secondary}
              disabled={busy}
              onClick={() => adopt(agent.id)}
            >
              <Check size={16} />
              采纳并跟进
            </button>
          )}
        </div>
      )}
    </>
  );
}
