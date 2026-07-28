import { QueueEvents } from "bullmq";
import { redis } from "../../database/redis.js";

// 📣 Listen to queue events
const waslQueue = new QueueEvents("ride-queue", { connection: redis });

waslQueue.on("completed", ({ jobId }) => {
  console.log(`✅ Queue Event: Job ${jobId} completed`);
});

waslQueue.on("failed", ({ jobId, failedReason }) => {
  console.error(`❌ Queue Event: Job ${jobId} failed - ${failedReason}`);
});

waslQueue.on("waiting", ({ jobId }) => {
  console.log(`⏳ Queue Event: Job ${jobId} is waiting`);
});

waslQueue.on("active", ({ jobId }) => {
  console.log(`⚙️ Queue Event: Job ${jobId} is active`);
});

waslQueue.on("stalled", ({ jobId }) => {
  console.warn(`🚨 Queue Event: Job ${jobId} stalled`);
});

waslQueue.on("progress", ({ jobId, data }) => {
  console.log(`📊 Queue Event: Job ${jobId} progress: ${data}`);
});

export default waslQueue