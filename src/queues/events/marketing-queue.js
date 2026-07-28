import { QueueEvents } from "bullmq";
import { redis } from "../../database/redis.js";

// 📣 Listen to queue events
const marketingQueueEvents = new QueueEvents("marketing-queue", { connection: redis });

marketingQueueEvents.on("completed", ({ jobId }) => {
  console.log(`✅ Queue Event: Job ${jobId} completed`);
});

marketingQueueEvents.on("failed", ({ jobId, failedReason }) => {
  console.error(`❌ Queue Event: Job ${jobId} failed - ${failedReason}`);
});

marketingQueueEvents.on("waiting", ({ jobId }) => {
  console.log(`⏳ Queue Event: Job ${jobId} is waiting`);
});

marketingQueueEvents.on("active", ({ jobId }) => {
  console.log(`⚙️ Queue Event: Job ${jobId} is active`);
});

marketingQueueEvents.on("stalled", ({ jobId }) => {
  console.warn(`🚨 Queue Event: Job ${jobId} stalled`);
});

marketingQueueEvents.on("progress", ({ jobId, data }) => {
  console.log(`📊 Queue Event: Job ${jobId} progress: ${data}`);
});

export default marketingQueueEvents