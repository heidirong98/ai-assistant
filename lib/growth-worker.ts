import { store } from "./store";
import { modelStore } from "./model";
import { nextMorning } from "./growth-schedule";

// A single Node instance runs this even when the owner has closed the browser.
// The SQLite claim also covers overlap with an immediate run from the API.
export async function updateGrowth() {
  try {
    const retryAt = await store().growth.run(modelStore());
    // Only an interrupted lease or a concurrent input change needs a wake-up
    // between events. The store rechecks authorization and the daily budget.
    if (retryAt) {
      setTimeout(updateGrowth, Math.max(1, retryAt - Date.now())).unref();
    }
  } catch {
    console.warn("未能更新知行成长记录，将在下次唤醒时检查");
  }
}
export function startGrowth(wake = updateGrowth) {
  let timer: NodeJS.Timeout;
  function schedule() {
    const now = Date.now();
    timer = setTimeout(schedule, nextMorning(now) - now).unref();
    void wake();
  }
  // Reconcile today's work on startup without blocking server readiness.
  schedule();
  return () => clearTimeout(timer);
}
