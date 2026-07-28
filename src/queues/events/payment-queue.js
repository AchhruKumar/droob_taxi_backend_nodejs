import { QueueEvents } from "bullmq";
import { redis } from "../../database/redis.js";
// 📣 Listen to queue events
const paymentQueueEvents = new QueueEvents("ride-queue", { connection: redis });


paymentQueueEvents.on("completed", ({ jobId }) => {
  console.log(`✅ Queue Event: Job ${jobId} completed`);
});

paymentQueueEvents.on("failed", ({ jobId, failedReason }) => {
  console.error(`❌ Queue Event: Job ${jobId} failed - ${failedReason}`);
});

paymentQueueEvents.on("waiting", ({ jobId }) => {
  console.log(`⏳ Queue Event: Job ${jobId} is waiting`);
});

paymentQueueEvents.on("active", ({ jobId }) => {
  console.log(`⚙️ Queue Event: Job ${jobId} is active`);
});

paymentQueueEvents.on("stalled", ({ jobId }) => {
  console.warn(`🚨 Queue Event: Job ${jobId} stalled`);
});

paymentQueueEvents.on("progress", ({ jobId, data }) => {
  console.log(`📊 Queue Event: Job ${jobId} progress: ${data}`);
});

export default paymentQueueEvents