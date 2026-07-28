import cron from "node-cron";
import { runWaslEligibilityCron } from "./waslEligibilityRunner.js";

cron.schedule(
  // "0 1 * * *", // 01:00 AM UTC
  "0 */6 * * *", // Every 6 hours UTC
  async () => {
    console.log("🟢 WASL Initial Eligibility Cron Started");
    await runWaslEligibilityCron({ mode: "initial" });
    console.log("✅ WASL Initial Eligibility Cron Finished");
  },
  { timezone: "UTC" }
);

await runWaslEligibilityCron({ mode: "initial" });