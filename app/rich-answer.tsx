import { Fragment, memo, useMemo, useState, type ReactNode } from "react";
import { CornerDownRight, ListFilter, PawPrint } from "lucide-react";
import type { MarkedToken, Token, Tokens } from "marked";
import { answerBlocks, highlights, type AnswerBlock } from "../lib/answer";
import { safeWebUrl } from "../lib/followups";
import ui from "./rich-answer.module.css";

type Follow = (title: string) => void;

// Marked supplies tokens only. React escapes all content, including raw HTML.
// No generated image, embed or arbitrary attribute can trigger a request.
function children(tokens: Token[], depth: number): ReactNode {
  return tokens.map((token, index) => (
    <Fragment key={index}>{render(token as MarkedToken, depth + 1)}</Fragment>
  ));
}

function Table({ table }: { table: Tokens.Table }) {
  return (
    <div className={ui.table}>
      <table>
        <thead>
          <tr>
            {table.header.map((cell, i) => (
              <th scope="col" key={i}>
                {children(cell.tokens, 0)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} style={{ textAlign: cell.align ?? undefined }}>
                  <span aria-hidden="true">
                    {table.header[j].text.replace(/\*\*/g, "")}
                  </span>
                  <div>{children(cell.tokens, 0)}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function render(t: AnswerBlock, depth = 0, follow?: Follow): ReactNode {
  if (depth > 16) return "raw" in t ? t.raw : null;
  switch (t.type) {
    case "space":
      return null;
    case "paragraph":
      return <p>{children(t.tokens, depth)}</p>;
    case "text":
      return t.tokens ? children(t.tokens, depth) : t.text;
    case "escape":
      return t.text;
    case "br":
      return <br />;
    case "hr":
      return <hr />;
    case "strong":
      return <strong>{children(t.tokens, depth)}</strong>;
    case "em":
      return <em>{children(t.tokens, depth)}</em>;
    case "del":
      return <del>{children(t.tokens, depth)}</del>;
    case "codespan":
      return <code>{t.text}</code>;
    case "code":
      return (
        <pre tabIndex={0}>
          <code>{t.text}</code>
        </pre>
      );
    case "heading":
      return <h3>{children(t.tokens, depth)}</h3>;
    case "blockquote":
      return <blockquote>{children(t.tokens, depth)}</blockquote>;
    case "list": {
      const items = t.items.map((item, i) => (
        <li key={i}>{children(item.tokens, depth)}</li>
      ));
      return t.ordered ? (
        <ol start={Number(t.start)}>{items}</ol>
      ) : (
        <ul>{items}</ul>
      );
    }
    case "link":
      return safeWebUrl(t.href) ? (
        <a href={t.href} target="_blank" rel="noopener noreferrer">
          {children(t.tokens, depth)}
        </a>
      ) : (
        t.raw
      );
    case "image":
      return t.text || t.raw;
    case "table":
      return <Table table={t} />;
    case "points":
      return (
        <div className={ui.points} role="group" aria-label="要点">
          {t.items.map((item, i) => (
            <section className={ui.point} key={i}>
              <h3>
                <span aria-hidden="true">0{i + 1}</span>
                {item.title}
              </h3>
              {!!item.body.length && <p>{children(item.body, depth)}</p>}
              {follow && (
                <button
                  type="button"
                  onClick={() => follow(item.title)}
                  aria-label={"追问这点 · " + item.title}
                >
                  <CornerDownRight size={15} />
                  追问这点
                </button>
              )}
            </section>
          ))}
        </div>
      );
    case "flow":
      return (
        <div className={ui.process}>
          {t.before.length > 0 && <p>{children(t.before, depth)}</p>}
          <ol aria-label="步骤关系" className={ui.flow}>
            {t.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          {t.after.length > 0 && <p>{children(t.after, depth)}</p>}
        </div>
      );
    default:
      return t.raw;
  }
}

export const RichAnswer = memo(function RichAnswer({
  text,
  follow,
  discussion,
}: {
  text: string;
  follow?: Follow;
  discussion?: boolean;
}) {
  const blocks = useMemo(() => answerBlocks(text), [text]);
  const excerpts = useMemo(
    () => (discussion && text.length >= 220 ? highlights(blocks) : undefined),
    [blocks, discussion, text],
  );
  const [brief, setBrief] = useState(false);
  const lead =
    blocks[0]?.type === "paragraph" &&
    blocks[0].text.length <= 210 &&
    blocks.length > 1 &&
    text.length > 90;
  return (
    <>
      {discussion && (
        <div className={ui.respondent}>
          <span>
            <PawPrint size={16} aria-hidden="true" />
            小橘
          </span>
          {excerpts && (
            <button type="button" onClick={() => setBrief(!brief)}>
              <ListFilter size={16} aria-hidden="true" />
              {brief ? "查看全文" : "只看重点"}
            </button>
          )}
        </div>
      )}
      <div className={ui.answer}>
        {(brief && excerpts ? excerpts : blocks).map((block, i) =>
          i === 0 && lead ? (
            <div key={i} className={ui.lead}>
              {render(block)}
            </div>
          ) : (
            <Fragment key={i}>{render(block, 0, follow)}</Fragment>
          ),
        )}
      </div>
    </>
  );
});
