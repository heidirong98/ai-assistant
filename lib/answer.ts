import { Marked, type MarkedToken, type Token, type Tokens } from "marked";

// A closing Chinese punctuation mark often touches the next word. CommonMark
// can otherwise match the closing ** to an unrelated phrase further along.
const markdown = new Marked({
  tokenizer: {
    emStrong(src) {
      const match = /^\*\*([^*\n`\\]+)\*\*(?!\*)/.exec(src);
      if (!match || !/\p{Script=Han}/u.test(match[1])) return false;
      const [raw, text] = match;
      return {
        type: "strong",
        raw,
        text,
        tokens: this.lexer.inlineTokens(text),
      };
    },
  },
});

type Point = { title: string; body: Token[] };
type Flow = { type: "flow"; steps: string[]; before: Token[]; after: Token[] };
export type AnswerBlock =
  MarkedToken | Flow | { type: "points"; items: Point[] };

function point(token: MarkedToken): Point | undefined {
  if (
    (token.type !== "paragraph" && token.type !== "text") ||
    !token.tokens ||
    token.text.length > 350
  )
    return;
  const [title, ...body] = token.tokens as MarkedToken[];
  if (
    title?.type !== "strong" ||
    title.text.length > 38 ||
    !title.text.trim() ||
    !body.length ||
    /[→\n]/.test(token.text) ||
    title.tokens.some((t) => t.type !== "text")
  )
    return;
  // Avoid converting a single highlighted word in running prose into a title.
  if (!/[。？！：?!:]$/.test(title.text) && !/^[\s：:]/.test(body[0].raw))
    return;
  if (body[0].type === "text")
    body[0] = { ...body[0], text: body[0].text.replace(/^[：:]?\s*/, "") };
  return { title: title.text.trim(), body };
}

// Only draw relationships the reply itself spells out. No inferred steps,
// values or direction. Inline code and mathematical expressions stay intact.
function flow(token: Tokens.Paragraph): Flow | undefined {
  const lone = token.tokens.length === 1;
  const index = token.tokens.findIndex(
    (t) =>
      (t.type === "strong" || (lone && t.type === "text")) &&
      t.text.includes("→"),
  );
  if (index < 0) return;
  const focus = token.tokens[index] as Tokens.Strong | Tokens.Text;
  if (focus.tokens?.some((t) => t.type !== "text")) return;
  const steps = focus.text
    .replace(/。$/, "")
    .split("→")
    .map((part) => part.trim());
  if (
    steps.length < 3 ||
    steps.length > 7 ||
    steps.some(
      (step) => !step || step.length > 20 || /[\n。；！？：=]/.test(step),
    )
  )
    return;
  const after = token.tokens.slice(index + 1);
  if (after[0]?.type === "text") {
    const text = after[0].text.replace(/^\s*。\s*/, "");
    if (text) after[0] = { ...after[0], text };
    else after.shift();
  }
  return { type: "flow", steps, before: token.tokens.slice(0, index), after };
}

function plain(text: string): Tokens.Paragraph {
  return {
    type: "paragraph",
    raw: text,
    text,
    tokens: [{ type: "text", raw: text, text }],
  };
}

export function answerBlocks(source: string): AnswerBlock[] {
  try {
    const tokens = markdown
      .lexer(source)
      .filter((t) => t.type !== "space") as MarkedToken[];
    const result: AnswerBlock[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      // Models sometimes put the same parallel labels in a short bullet list.
      // Keep numbered steps, tasks and nested lists in their original form.
      if (
        t.type === "list" &&
        !t.ordered &&
        t.items.length >= 2 &&
        t.items.length <= 3
      ) {
        const items = t.items.map((item) =>
          !item.task && item.tokens.length === 1
            ? point(item.tokens[0] as MarkedToken)
            : undefined,
        );
        if (items.every((item): item is Point => !!item)) {
          result.push({ type: "points", items });
          continue;
        }
      }
      const first = point(t);
      if (first && i + 1 < tokens.length) {
        const items = [first];
        while (items.length < 3 && i + 1 < tokens.length) {
          const next = point(tokens[i + 1]);
          if (!next) break;
          items.push(next);
          i++;
        }
        if (items.length > 1) {
          result.push({ type: "points", items });
          continue;
        }
      }
      if (
        t.type === "paragraph" &&
        t.tokens.length === 1 &&
        t.tokens[0].type === "text" &&
        t.text.length > 150
      ) {
        // Older plain answers sometimes arrive as one long paragraph. Break
        // only at completed sentences, without rewriting any of the content.
        let part = "";
        for (const sentence of t.text.split(/(?<=[。！？])(?![”’」】）])/u)) {
          part += sentence;
          if (part.length >= 85) {
            result.push(plain(part));
            part = "";
          }
        }
        if (part) result.push(plain(part));
      } else result.push(t.type === "paragraph" ? (flow(t) ?? t) : t);
    }
    return result;
  } catch {
    // A malformed answer should never prevent a reader from continuing.
    return [{ type: "text", raw: source, text: source }];
  }
}

// Keep a complete first sentence when a card has no emphasized passage.
function firstSentence(tokens: Token[]): Token[] {
  const result: Token[] = [];
  for (const t of tokens) {
    if (t.type === "text") {
      const sentence = t.text.match(/^[^。！？]*[。！？][”’」】）]*/u)?.[0];
      if (sentence) {
        result.push({ ...t, text: sentence, raw: sentence });
        break;
      }
    }
    result.push(t);
  }
  return result;
}

// Select excerpts from the saved reply. Never ask the model to rewrite it.
export function highlights(blocks: AnswerBlock[]): AnswerBlock[] | undefined {
  const excerpts = (tokens: Token[]) =>
    tokens.filter((t) => t.type === "strong" && t.text.length >= 6);
  function addExcerpts(tokens: Token[]) {
    for (const t of excerpts(tokens)) {
      result.push({ type: "paragraph", text: t.raw, raw: t.raw, tokens: [t] });
      signals++;
    }
  }
  const result: AnswerBlock[] = [];
  let shorter = false;
  let signals = 0;
  for (const block of blocks) {
    if (block.type === "points") {
      result.push({
        ...block,
        items: block.items.map((item) => {
          const marked = excerpts(item.body);
          return {
            ...item,
            body: marked.length ? marked : firstSentence(item.body),
          };
        }),
      });
      shorter = true;
      signals += block.items.length;
    } else if (block.type === "flow") {
      addExcerpts(block.before);
      result.push({ ...block, before: [], after: [] });
      addExcerpts(block.after);
      signals++;
      shorter ||= !!(block.before.length || block.after.length);
    } else if (block === blocks[0] && block.type === "paragraph") {
      const opening = excerpts(block.tokens).find(
        (t) =>
          t.type === "strong" && t.text.length > 12 && /[。！？]/.test(t.text),
      );
      result.push(opening ? { ...block, tokens: [opening] } : block);
    } else {
      if (block.type === "paragraph") addExcerpts(block.tokens);
      shorter = true;
    }
  }
  return shorter && signals >= 2 ? result : undefined;
}
