import test from "node:test";
import assert from "node:assert/strict";
import { startGrowth } from "../lib/growth-worker";

// No artificial database or repeated ticks: drive the process timer across
// Beijing midnight and two morning boundaries.
test("服务启动检查一次，空闲时只在北京时间每天七点唤醒", (t) => {
  const now = Date.parse("2026-12-31T23:00:00+08:00");
  t.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now });
  const ticks: number[] = [];
  const stop = startGrowth(async () => {
    ticks.push(Date.now());
  });
  assert.deepEqual(ticks, [now]);
  t.mock.timers.tick(8 * 3600000 - 1);
  assert.equal(ticks.length, 1);
  t.mock.timers.tick(1);
  assert.equal(ticks[1], Date.parse("2027-01-01T07:00:00+08:00"));
  t.mock.timers.tick(86400000);
  assert.equal(ticks.length, 3);
  stop();
  t.mock.timers.tick(86400000);
  assert.equal(ticks.length, 3);
});
