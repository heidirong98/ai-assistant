import webpush from "web-push";
import { store } from "./store";

export const keys = () =>
  store().reminders.keys(() => webpush.generateVAPIDKeys());

export function startReminders() {
  const subject = process.env.ZHIXING_ORIGIN!;
  async function tick() {
    try {
      await store().reminders.deliver(new Date(), (sub) =>
        webpush.sendNotification(sub, "review", {
          TTL: 600,
          timeout: 10000,
          vapidDetails: { subject, ...keys() },
        }),
      );
    } catch {
      console.warn("未能检查知行提醒，稍后重试");
    }
  }
  setInterval(tick, 30000).unref();
}
