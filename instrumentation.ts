export async function register() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.ZHIXING_ORIGIN &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    const { startReminders } = await import("./lib/push");
    startReminders();
  }
}
