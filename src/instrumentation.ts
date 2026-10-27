// Runs once when the Next.js server starts.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NODE_ENV === "production") {
    const { startKeepWarm } = await import("./lib/keep-warm");
    startKeepWarm();
    const { startGmailPoller } = await import("./lib/google/poller");
    startGmailPoller();
  }
}
