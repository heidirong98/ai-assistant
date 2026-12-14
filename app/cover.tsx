import type { ReactNode } from "react";
import { articles, type Article } from "../lib/content";
import css from "./cover.module.css";

// Public articles also use local illustrations, with no third-party image requests.
const artBySource: Record<string, number> = {
  "3Blue1Brown": 0,
  arXiv: 4,
  美团技术团队: 0,
  纽约联储研究博客: 6,
  "MIT News · 研究": 4,
  "ACL · Jain 与 Wallace": 0,
  "ACL · Wiegreffe 与 Pinter": 4,
  "苏轼 · 维基文库": 5,
  "王安石 · 维基文库": 7,
  康奈尔大学酒店研究中心: 1,
  "NBER · 工作论文": 6,
  "Paul Graham": 3,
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
