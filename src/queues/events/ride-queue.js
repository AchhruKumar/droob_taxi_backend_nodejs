import { QueueEvents } from "bullmq";
import { redis } from "../../database/redis.js";

// 📣 Listen to queue events
const rideQueueEvents = new QueueEvents("ride-queue", { connection: redis });

rideQueueEvents.on("completed", ({ jobId }) => {
  console.log(`✅ Queue Event: Job ${jobId} completed`);
});

rideQueueEvents.on("failed", ({ jobId, failedReason }) => {
  console.error(`❌ Queue Event: Job ${jobId} failed - ${failedReason}`);
});

rideQueueEvents.on("waiting", ({ jobId }) => {
  console.log(`⏳ Queue Event: Job ${jobId} is waiting`);
});

rideQueueEvents.on("active", ({ jobId }) => {
  console.log(`⚙️ Queue Event: Job ${jobId} is active`);
});

rideQueueEvents.on("stalled", ({ jobId }) => {
  console.warn(`🚨 Queue Event: Job ${jobId} stalled`);
});

rideQueueEvents.on("progress", ({ jobId, data }) => {
  console.log(`📊 Queue Event: Job ${jobId} progress: ${data}`);
});

export default rideQueueEvents