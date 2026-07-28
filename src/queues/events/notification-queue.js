import { QueueEvents } from "bullmq";
import { redis } from "../../database/redis.js";

// 📣 Listen to queue events
const notificationQueueEvents = new QueueEvents("notification-queue", { connection: redis });

notificationQueueEvents.on("completed", ({ jobId }) => {
  console.log(`✅ Queue Event: Job ${jobId} completed`);
});

notificationQueueEvents.on("failed", ({ jobId, failedReason }) => {
  console.error(`❌ Queue Event: Job ${jobId} failed - ${failedReason}`);
});

notificationQueueEvents.on("waiting", ({ jobId }) => {
  console.log(`⏳ Queue Event: Job ${jobId} is waiting`);
});

notificationQueueEvents.on("active", ({ jobId }) => {
  console.log(`⚙️ Queue Event: Job ${jobId} is active`);
});

notificationQueueEvents.on("stalled", ({ jobId }) => {
  console.warn(`🚨 Queue Event: Job ${jobId} stalled`);
});

notificationQueueEvents.on("progress", ({ jobId, data }) => {
  console.log(`📊 Queue Event: Job ${jobId} progress: ${data}`);
});

export default notificationQueueEvents