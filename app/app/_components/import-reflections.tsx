import { useState } from "react";
import { FileText, Clipboard, X, LockKeyhole } from "lucide-react";
import {
  beijingDay,
  parseReflections,
  maxFileSize,
} from "../../../lib/reflections.mjs";
import { post, type Book } from "./use-book";
import css from "../mobile.module.css";
import ui from "./coach.module.css";

type Row = ReturnType<typeof parseReflections>["rows"][number];

export function ImportReflections({
  book,
  close,
}: {
  book: Book;
  close: (day?: string) => void;
}) {
  const [paste, setPaste] = useState(false);
  const [manual, reveal] = useState(false);
  const [content, edit] = useState("");
  const [rows, load] = useState<Row[]>([]);
  const [day, choose] = useState("");
  const [selection, select] = useState<Row[]>([]);
  const [message, say] = useState("");
  const [busy, wait] = useState(false);
  const today = beijingDay();
  const prompt = [
    "请根据我今天主动提供且可以分享的材料，用第一人称整理日总结。只提取有依据的具体经历，删除人名、客户信息、内部链接、密钥和业务敏感数据。每类最多两条，缺少证据的类别直接省略。每条独占一行，最多 600 字。保留下面的日期和标记，不使用代码块。",
    "## " + today,
    "- [知行] 困境：我当时在解决什么，具体卡在哪里？",
    "- [知行] 做得好：我做了什么，观察到了什么效果？",
    "- [知行] 待改进：我下次可以改变哪一步，怎样知道有用？",
  ].join("\n");
  const days = [...new Set(rows.map((r) => r.day))].sort().reverse();
  const visible = rows.filter((r) => r.day === day);
  function reset() {
    load([]);
    select([]);
    say("");
  }
  function preview(text: string, filename = "") {
    reset();
    try {
      if (new Blob([text]).size > maxFileSize)
        throw Error("文件超过 1 MiB，请按月拆开。");
      const { rows: items, skipped } = parseReflections(text, filename, today);
      const first =
        items
          .map((r) => r.day)
          .sort()
          .at(-1) ?? "";
      load(items);
      choose(first);
      select(items.filter((r) => r.day === first).slice(0, 50));
      if (skipped)
        say("跳过 " + skipped + " 条，请核对日期和长度（每条最多 600 字）。");
      else if (!items.length)
        say("没有找到标记行。请在每条前面加上「- [知行] 」和空格。");
    } catch (e) {
      say(e instanceof Error ? e.message : "无法识别内容。");
    }
  }
  async function read(file: File) {
    reset();
    wait(true);
    try {
      if (!/\.(md|txt)$/i.test(file.name) || file.size > maxFileSize) {
        say("请选择 1 MiB 内的 Markdown 或 TXT 文件。");
        return;
      }
      preview(await file.text(), file.name);
    } catch {
      say("读取失败，可以改用粘贴。");
    } finally {
      wait(false);
    }
  }
  async function submit() {
    if (!selection.length || busy) return;
    wait(true);
    try {
      const result = await post({ rows: selection }, "/api/mobile/import");
      await book.refresh();
      book.say(
        "已新增 " +
          result.created +
          " 条，跳过 " +
          result.duplicates +
          " 条重复记录",
      );
      close(day || today);
    } catch {
      say("未能确认导入结果。请检查连接并重试，相同记录会去重。");
    } finally {
      wait(false);
    }
  }
  return (
    <section className={css.card}>
      <div className={css.split}>
        <h2>导入日总结</h2>
        <button
          className={ui.icon}
          aria-label="关闭导入"
          disabled={busy}
          onClick={() => close()}
        >
          <X size={19} />
        </button>
      </div>
      <p className={css.muted}>
        可从飞象或其他工具复制。每条独占一行，只有带 [知行]
        标记的文字会进入预览。
      </p>
      <button
        className={css.link}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(prompt);
            book.say("整理提示已复制，可粘贴到飞象");
          } catch {
            reveal(true);
          }
        }}
      >
        复制给飞象的整理提示
      </button>
      {manual && (
        <textarea
          aria-label="手动复制整理提示"
          rows={5}
          value={prompt}
          readOnly
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
      <pre className={ui.sample}>
        {"## " +
          today +
          "\n- [知行] 困境：怎样验证新功能的价值？\n- [知行] 做得好：先听对方讲完了。\n- [知行] 待改进：开会前把结论压成一句。"}
      </pre>
      <div className={ui.actions}>
        <label className={ui.file}>
          <FileText size={16} />
          选择文件
          <input
            type="file"
            aria-label="选择日总结文件"
            accept=".md,.txt,text/plain,text/markdown"
            disabled={busy}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (file) {
                setPaste(false);
                edit("");
                void read(file);
              }
            }}
          />
        </label>
        <button
          className={css.link}
          disabled={busy}
          onClick={() => {
            reset();
            setPaste(!paste);
          }}
        >
          <Clipboard size={16} />
          {paste ? "收起粘贴" : "粘贴文本"}
        </button>
      </div>
      {paste && (
        <>
          <textarea
            aria-label="日总结文本"
            value={content}
            disabled={busy}
            rows={5}
            onChange={(e) => {
              edit(e.target.value);
              reset();
            }}
            placeholder="在这里粘贴…"
          />
          <button
            className={css.link}
            disabled={busy || !content.trim()}
            onClick={() => preview(content)}
          >
            预览可导入内容
          </button>
        </>
      )}
      <small className={ui.tip}>
        <LockKeyhole size={13} /> 本机解析，确认后只上传勾选的内容、类别和日期。
      </small>
      {message && <p role="status">{message}</p>}
      {!!visible.length && (
        <>
          <div className={css.split}>
            <select
              aria-label="导入日期"
              disabled={busy}
              value={day}
              onChange={(e) => {
                choose(e.target.value);
                select(
                  rows.filter((r) => r.day === e.target.value).slice(0, 50),
                );
              }}
            >
              {days.map((d) => (
                <option key={d} value={d}>
                  {d || "未标日期"}
                </option>
              ))}
            </select>
            <button
              className={css.link}
              disabled={busy}
              onClick={() =>
                select(selection.length ? [] : visible.slice(0, 50))
              }
            >
              {selection.length ? "清空选择" : "全选"}
            </button>
          </div>
          {visible.length > 50 && <small>一次最多选 50 条，可分批导入。</small>}
          {visible.map((r, i) => (
            <label key={i} className={ui.option}>
              <input
                type="checkbox"
                checked={selection.includes(r)}
                disabled={
                  busy || (selection.length >= 50 && !selection.includes(r))
                }
                onChange={(e) =>
                  select(
                    e.target.checked
                      ? [...selection, r]
                      : selection.filter((s) => s !== r),
                  )
                }
              />
              <span>
                <small>{r.signal}</small>
                {r.body}
              </span>
            </label>
          ))}
          <button
            className={css.primary + " " + ui.full}
            disabled={!selection.length || busy}
            onClick={submit}
          >
            {busy ? "正在导入…" : "确认导入 " + selection.length + " 条"}
          </button>
        </>
      )}
    </section>
  );
}
