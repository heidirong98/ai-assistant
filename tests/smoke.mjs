// Build first. Runs in an isolated subprocess with a temporary SQLite file.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const temp = mkdtempSync(join(tmpdir(), "zhixing-test-"));
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "0"],
  {
    env: {
      ...process.env,
      ZHIXING_DB: join(temp, "check.db"),
      AI_MODEL: "",
      AI_KEY: "",
      AI_BASE_URL: "",
    },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
const exit = once(child, "exit");
try {
  const base = await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Error("启动超时")), 12000);
    child.stdout.on("data", (b) => {
      const found = b.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
      if (found) {
        clearTimeout(t);
        resolve(found[0]);
      }
    });
  });
  const url = base + "/api/state";
  let r;
  for (let i = 0; i < 50 && !r; i++) {
    try {
      r = await fetch(url);
    } catch {
      await delay(100);
    }
  }
  assert.equal(r.status, 200);
  const { state, online } = await r.json();
  assert.equal(online, false);
  assert.equal(state.rev, 0);
  const headers = { "Content-Type": "application/json", Origin: base };
  const write = (body, origin = base) =>
    fetch(url, {
      method: "PUT",
      headers: { ...headers, Origin: origin },
      body: JSON.stringify(body),
    });
  const next = {
    ...state,
    stars: ["收藏"],
    done: ["1-1"],
    notes: [
      {
        id: "n1",
        body: "练习",
        kind: "观点",
        source: "阅读",
        time: Date.now(),
      },
    ],
  };
  assert.equal((await write(next, "https://invalid.example")).status, 403);
  assert.equal((await write({ ...next, pace: 5 })).status, 400);
  assert.equal((await write(next)).status, 204);
  assert.equal((await write(next)).status, 409);
  assert.deepEqual((await (await fetch(url)).json()).state, {
    ...next,
    rev: 1,
  });
  const reply = await fetch(base + "/api/chat", {
    method: "POST",
    headers,
    body: JSON.stringify({ q: "酒店定价", pace: 2, topic: "", material: "" }),
  });
  assert.match((await reply.json()).by, /酒店研究员 · 本地引导/);
  console.log(
    "PASS: isolated store, origin, validation, revision, persistence, local chat",
  );
} finally {
  child.kill("SIGTERM");
  await exit;
  rmSync(temp, { recursive: true, force: true });
}
