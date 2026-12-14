import type { ReactNode } from "react";
import { articles, type Article } from "../lib/content";
import css from "./cover.module.css";

// Public articles also use local illustrations, with no third-party image requests.
const artBySource: Record<string, number> = {
  "3Blue1Brown": 0,
  arXiv: 4,
  "中新网 · 财经": 6,
  "中新网 · 文化": 5,
  "MIT News": 0,
  "36氪": 2,
};
// One small 2 × 4 sheet, indexed in the same order as the built-in readings.
// Private books keep their subject artwork and never have to leave the device.
export function Cover({
  article,
  className = "art",
  fallback,
}: {
  article: Article;
  className?: string;
  fallback?: ReactNode;
}) {
  const index = article.origin
    ? (artBySource[article.origin.site] ?? -1)
    : articles.indexOf(article);
  if (index < 0 || index > 7)
    return (
      fallback ?? (
        <span aria-hidden="true" className={className + " a" + article.img} />
      )
    );
  return (
    <span aria-hidden="true" className={className + " " + css.cover}>
      <span
        style={{
          backgroundPosition:
            (index % 2) * 100 + "% " + (Math.floor(index / 2) * 100) / 3 + "%",
        }}
      />
    </span>
  );
}
