// queues/rideQueue.js
import { Queue } from "bullmq";
import { redis } from "../database/redis.js";

const rideRequestQueue = new Queue("ride-queue", {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: false,
  },
});

const foodRequestQueue = new Queue("food-queue", {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: false,
  },
});

const paymentQueue = new Queue("payment-queue", {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: false,
  },
});

const notificationQueue = new Queue("notification-queue", {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: false,
  },
});

const marketingQueue = new Queue("marketing-queue", {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: false,
  },
});

export const addMarketingJob = async (type, data) => {
  return await marketingQueue.add(type, data, {
    attempts: 3, // retry 3 times if fails
    removeOnComplete: 100,
    removeOnFail: 100,
  });
};

// // 📣 Listen to queue events
// const rideQueueEvents = new QueueEvents("ride-queue", { connection: redis });

// rideQueueEvents.on("completed", ({ jobId }) => {
//   console.log(`✅ Queue Event: Job ${jobId} completed`);
// });

// rideQueueEvents.on("failed", ({ jobId, failedReason }) => {
//   console.error(`❌ Queue Event: Job ${jobId} failed - ${failedReason}`);
// });

// rideQueueEvents.on("waiting", ({ jobId }) => {
//   console.log(`⏳ Queue Event: Job ${jobId} is waiting`);
// });

// rideQueueEvents.on("active", ({ jobId }) => {
//   console.log(`⚙️ Queue Event: Job ${jobId} is active`);
// });

// rideQueueEvents.on("stalled", ({ jobId }) => {
//   console.warn(`🚨 Queue Event: Job ${jobId} stalled`);
// });

// rideQueueEvents.on("progress", ({ jobId, data }) => {
//   console.log(`📊 Queue Event: Job ${jobId} progress: ${data}`);
// });

export {
  rideRequestQueue,
  paymentQueue,
  notificationQueue,
  marketingQueue,
  foodRequestQueue,
  // rideQueueEvents,
};
