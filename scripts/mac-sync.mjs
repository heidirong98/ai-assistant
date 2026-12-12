// Read one file or the top level of a dedicated personal inbox.
import { open, lstat, readdir } from "node:fs/promises";
import { constants } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import {
  parseReflections,
  identity,
  maxFileSize,
} from "../lib/reflections.mjs";

const [target, mode] = process.argv.slice(2);
if (!target || (mode && !["--send", "--watch"].includes(mode)))
  throw Error("用法：node scripts/mac-sync.mjs 文件或目录 [--send|--watch]");
const seen = new Set();
const supported = (path) => /\.(md|txt)$/i.test(path);

async function read(path) {
  const file = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const st = await file.stat();
    if (!st.isFile() || st.size > maxFileSize)
      throw Error("仅支持 1 MiB 内的普通文件。");
    return parseReflections(
      await file.readFile("utf8"),
      path.split("/").at(-1),
    );
  } finally {
    await file.close();
  }
}
async function scan() {
  const stat = await lstat(target);
  let paths;
  if (stat.isFile() && supported(target)) paths = [target];
  else if (stat.isDirectory()) {
    paths = (await readdir(target, { withFileTypes: true }))
      .filter(
        (item) =>
          item.isFile() && !item.name.startsWith(".") && supported(item.name),
      )
      .map((item) => join(target, item.name))
      .sort();
  } else throw Error("请选择普通 Markdown、TXT 文件或专用目录。");
  const rows = new Map();
  let skipped = 0;
  for (const file of paths) {
    const data = await read(file);
    skipped += data.skipped;
    for (const row of data.rows) {
      const id = createHash("sha256").update(identity(row)).digest("hex");
      if (!seen.has(id)) rows.set(id, { ...row, id });
    }
  }
  if (skipped) console.warn("已跳过日期或内容不合规的行数", skipped);
  if (!mode) {
    console.log("仅预览，不上传。去重后共", rows.size, "条");
    for (const { day, signal, body } of rows.values())
      console.log(day || "未标日期", signal, body);
    return;
  }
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
  for (const row of rows.values()) {
    const r = await fetch(origin + "/api/mobile/sync", {
      method: "POST",
      redirect: "error",
      headers: {
        Origin: origin,
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(15000),
    });
    if (r.status !== 204) throw Error("同步未完成，HTTP " + r.status);
    seen.add(row.id);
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
