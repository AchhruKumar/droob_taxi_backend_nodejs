import cron from "node-cron";
import { surgeWorker } from "../queues/workers/surgeDetection.js";

console.log("⏱️ Surge cron service started");

// /**
//  * Runs every 1 minute
//  * ┌───────────── minute (*/1)
//  * │ ┌─────────── hour
//  * │ │ ┌───────── day of month
//  * │ │ │ ┌─────── month
//  * │ │ │ │ ┌───── day of week
//  * │ │ │ │ │
//  * */1 * * * *
//  */
cron.schedule("*/1 * * * *", async () => {
  console.log("⏱️ Surge cron triggered");

  try {
    await surgeWorker();
  } catch (err) {
    console.error("❌ Surge cron error:", err);
  }
}, {
  scheduled: true,
  timezone: "UTC" // 👈 keep consistent with DB timestamps
});

/**
 * Graceful shutdown
 */
const shutdown = () => {
  console.log("🛑 Surge cron stopped");
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
