// Only the explicitly marked lines in one selected file are eligible.
import { readFile, lstat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

const [file, mode] = process.argv.slice(2);
if (
  !file ||
  !file.endsWith(".md") ||
  (mode && !["--send", "--watch"].includes(mode))
)
  throw Error("用法：node scripts/mac-sync.mjs 文件.md [--send|--watch]");
const seen = new Set();
async function scan() {
  const st = await lstat(file);
  if (!st.isFile() || st.size > 1024 * 1024)
    throw Error("请选择 1 MB 内的普通 Markdown 文件。");
  const lines = (await readFile(file, "utf8"))
    .split(/\r?\n/)
    .filter((s) => s.startsWith("- [知行] "))
    .map((s) => s.slice(7).trim())
    .filter(Boolean);
  if (!mode) {
    console.log("仅预览，不上传。待选摘要", lines.length);
    for (const line of lines) console.log(line);
    return;
  }
  if (lines.some((line) => line.length > 600))
    throw Error("单条摘要不能超过 600 字。");
  const origin = process.env.ZHIXING_ORIGIN;
  const token = process.env.ZHIXING_SYNC_TOKEN;
  if (
    !origin ||
    !/^https:\/\//.test(origin) ||
    new URL(origin).origin !== origin ||
    !token ||
    !/^[a-f0-9]{64}$/.test(token)
  )
    throw Error("请检查 HTTPS 来源与同步令牌。");
  for (const body of lines) {
    const id = createHash("sha256").update(body).digest("hex");
    if (seen.has(id)) continue;
    const r = await fetch(origin + "/api/mobile/sync", {
      method: "POST",
      redirect: "error",
      headers: {
        Origin: origin,
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ id, body }),
      signal: AbortSignal.timeout(15000),
    });
    if (r.status !== 204) throw Error("同步未完成，HTTP " + r.status);
    seen.add(id);
    console.log("已同步一条自选摘要");
  }
}
do {
  try {
    await scan();
  } catch (e) {
    console.error(e.message);
    if (mode !== "--watch") {
      process.exitCode = 1;
      break;
    }
  }
  if (mode === "--watch") await sleep(30000);
} while (mode === "--watch");
