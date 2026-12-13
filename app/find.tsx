import { Search, X } from "lucide-react";
import type { Note } from "../lib/state";
import css from "./find.module.css";

export function contains(query: string, ...parts: (string | undefined)[]) {
  const term = query.trim().toLowerCase();
  return !term || parts.some((part) => part?.toLowerCase().includes(term));
}

export function matchesNote(note: Note, query: string) {
  return contains(
    query,
    note.title,
    note.body,
    note.hypothesis,
    note.outcome,
    note.takeaway,
    note.domain,
    note.source,
    note.kind,
    note.signal,
  );
}

export function Find({
  label,
  value,
  edit,
  count,
}: {
  label: string;
  value: string;
  edit: (next: string) => void;
  count: number;
}) {
  return (
    <div className={css.find} role="search" aria-label={label}>
      <Search size={17} aria-hidden="true" />
      <input
        type="search"
        value={value}
        placeholder={label}
        aria-label={label}
        onChange={(e) => edit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !e.nativeEvent.isComposing) edit("");
        }}
      />
      <span role="status">{count} 条</span>
      {value && (
        <button
          aria-label="清空搜索"
          onClick={(event) => {
            event.currentTarget.parentElement?.querySelector("input")?.focus();
            edit("");
          }}
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}

export const readingStates = ["全部", "未读", "已收藏", "私人藏书"];
export const noteStates = ["全部", "待验证", "有结果", "定见", "已公开"];
export function inReadingState(
  status: string,
  title: string,
  read: string[],
  stars: string[],
  privateBook: boolean,
) {
  if (status === "未读") return !read.includes(title);
  if (status === "已收藏") return stars.includes(title);
  if (status === "私人藏书") return privateBook;
  return status === "全部";
}

export function inNoteState(n: Note, status: string, reviewed: boolean) {
  if (status === "待验证")
    return (
      n.kind === "问题" &&
      !n.checkOn &&
      !n.takeaway?.trim() &&
      !n.outcome?.trim() &&
      !reviewed
    );
  if (status === "有结果") return !!n.outcome?.trim() || reviewed;
  if (status === "定见") return !!n.takeaway?.trim();
  if (status === "已公开") return !!n.public;
  return status === "全部";
}

type Facets = {
  reading?: boolean;
  guest?: boolean;
  categories: readonly string[];
  category: string;
  choose: (value: string) => void;
  status: string;
  select: (value: string) => void;
};

export function Filters({
  reading,
  guest,
  categories,
  category,
  choose,
  status,
  select,
}: Facets) {
  const states = reading ? readingStates : noteStates;
  return (
    <div className={css.filters}>
      <select
        aria-label={reading ? "文章主题" : "思考分类"}
        value={category}
        onChange={(e) => choose(e.target.value)}
      >
        <option value="全部">{reading ? "全部主题" : "全部分类"}</option>
        {categories.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      {!guest && (
        <div
          role="group"
          aria-label={reading ? "阅读状态" : "思考状态"}
          className={css.states}
        >
          {states.map((name) => (
            <button
              aria-pressed={status === name}
              key={name}
              onClick={() => select(name)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
