import { store } from "./store";
import { modelStore } from "./model";

// A single Node instance runs this even when the owner has closed the browser.
// The SQLite claim also covers overlap with an immediate run from the API.
export async function updateGrowth() {
  try {
    await store().growth.run(modelStore());
  } catch {
    console.warn("未能更新知行成长记录，稍后重试");
  }
}
export function startGrowth() {
  setInterval(updateGrowth, 15000).unref();
}
