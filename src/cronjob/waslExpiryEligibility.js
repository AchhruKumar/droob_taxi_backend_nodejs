import cron from "node-cron";
import { runWaslEligibilityCron } from "./waslEligibilityRunner.js";

cron.schedule(
  "30 1 * * *", // 01:30 AM UTC
  async () => {
    console.log("🟢 WASL Expiry Eligibility Cron Started");
    await runWaslEligibilityCron({ mode: "expiry" });
    console.log("✅ WASL Expiry Eligibility Cron Finished");
  },
  { timezone: "UTC" }
);
