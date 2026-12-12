// Shared by the on-device preview, the Mac reader and the server.
export const signals = /** @type {const} */ (["困境", "做得好", "待改进"]);
export const maxFileSize = 1024 * 1024;
export const beijingDay = (now = new Date()) =>
  now.toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });

/** @param {string} day */
export function validDay(day) {
  if (!/^20\d\d-\d\d-\d\d$/.test(day)) return false;
  const time = Date.parse(day);
  return (
    Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === day
  );
}

/** @param {{day:string,signal:typeof signals[number],body:string}} row */
export function identity(row) {
  // Preserve content IDs from the first version of the Mac reader.
  return !row.day && row.signal === "困境"
    ? row.body
    : JSON.stringify([row.day, row.signal, row.body]);
}

/** @param {string} text */
export function parseReflections(text, name = "", today = beijingDay()) {
  if (text.includes("\u0000") || text.includes("\ufffd"))
    throw Error("请使用 UTF-8 文本。");
  let day = name.match(/^(\d{4}-\d\d-\d\d)\.(?:md|txt)$/i)?.[1] ?? "";
  /** @type {Map<string, {day:string,signal:typeof signals[number],body:string}>} */
  const rows = new Map();
  let fence = "";
  let skipped = 0;
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r\n?|\n/)) {
    const line = raw.trim();
    const marker = line.match(/^(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (line.startsWith(fence)) fence = "";
      continue;
    }
    if (fence) continue;
    const date = line.match(
      /^(?:#{1,6}\s+)?(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})(?:\s.*)?$/,
    );
    if (date) {
      day = date[1]
        .split(/[-/.]/)
        .map((n) => n.padStart(2, "0"))
        .join("-");
      continue;
    }
    const marked = line.match(/^(?:[-*•]\s+)?\[知行\]\s+(.+)$/);
    if (!marked) continue;
    const prefix = marked[1].match(
      /^(困境|疑问|问题|做得好|待改进)\s*[：:｜|]\s*/,
    );
    const signal = signals.find((s) => s === prefix?.[1]) ?? signals[0];
    const body = marked[1].slice(prefix?.[0].length ?? 0).trim();
    if (
      !body ||
      body.length > 600 ||
      (day && (!validDay(day) || day > today))
    ) {
      skipped++;
      continue;
    }
    const row = { day, signal, body };
    rows.set(identity(row), row);
  }
  return { rows: Array.from(rows.values()), skipped };
}
