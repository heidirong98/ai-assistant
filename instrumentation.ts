export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    const { startGrowth } = await import("./lib/growth-worker");
    startGrowth();
    if (process.env.NODE_ENV === "production" && process.env.ZHIXING_ORIGIN) {
      const { startReminders } = await import("./lib/push");
      startReminders();
    }
  }
}
