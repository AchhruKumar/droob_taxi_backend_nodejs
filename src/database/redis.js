  import "dotenv/config";
  import Redis from "ioredis";

  console.log("REDIS_USERNAME VALUE:", process.env.REDIS_USERNAME);
  console.log("REDIS_PASSWORD VALUE:", process.env.REDIS_PASSWORD);

  // ✅ Create a client for normal Redis commands (FLUSHALL, INFO, etc.)
  const redis = new Redis({
    host: "localhost",
    port: 6379,
    username: process.env.REDIS_USERNAME || "default",
    password: process.env.REDIS_PASSWORD || "2OgOst0HiS",
    retryStrategy: (times) => Math.min(times * 50, 2000),
    maxRetriesPerRequest: null, // Prevents certain retry issues
  });

  // ✅ Create a separate client for subscribing
  const redisSubscriber = new Redis({
    host: "localhost",
    port: 6379,
    username: process.env.REDIS_USERNAME || "default",
    password: process.env.REDIS_PASSWORD || "2OgOst0HiS",
    retryStrategy: (times) => Math.min(times * 50, 2000),
    maxRetriesPerRequest: null,
  });
  // const redis = new Redis({
  //     host: 'redis-19542.c305.ap-south-1-1.ec2.redns.redis-cloud.com',
  //     port: 19542,
  //     password: 'yDGjybdOEf9Kp7UqqiGKBRLmrMeCDEJP',
  //     retryStrategy: (times) => Math.min(times * 50, 2000),
  //     maxRetriesPerRequest: null,  // Prevents certain retry issues
  // });

  // // ✅ Create a separate client for subscribing
  // const redisSubscriber = new Redis({
  //     host: 'redis-19542.c305.ap-south-1-1.ec2.redns.redis-cloud.com',
  //     port: 19542,
  //     password: 'yDGjybdOEf9Kp7UqqiGKBRLmrMeCDEJP',
  //     retryStrategy: (times) => Math.min(times * 50, 2000),
  //     maxRetriesPerRequest: null,
  // });

  // ✅ Subscribe to channel using only redisSubscriber
  redisSubscriber.subscribe("ride:status", (err, count) => {
    if (err) {
      console.error("❌ Redis Subscription Error:", err);
    } else {
      console.log(`📡 Subscribed to channel: ride:status`);
    }
  });

  // ✅ Listen for messages
  redisSubscriber.on("message", (channel, message) => {
    console.log(`📩 Received message from ${channel}: ${message}`);
  });

  // ✅ Run commands using redis
  redis.on("connect", async () => {
    console.log("✅ Redis: Connected.");

    try {
      // await redis.flushall();
      console.log("🧹 All Redis data has been flushed");
    } catch (error) {
      console.error("❌ Error flushing Redis data:", error);
    }
  });

  redis.on("ready", () => console.log("🚀 Redis: Ready."));
  redis.on("error", (err) => console.error("❌ Redis Error:", err));
  redis.on("reconnecting", () => console.log("♻️ Redis: Reconnecting..."));
  redis.on("end", () => console.log("🔌 Redis: Disconnected."));

  // ✅ Listen for subscription events
  redisSubscriber.on("subscribe", (channel, count) => {
    console.log(`📡 Subscribed to ${channel}. Total subscriptions: ${count}`);
  });
  redisSubscriber.on("unsubscribe", (channel, count) => {
    console.log(`📡 Unsubscribed from ${channel}. Total subscriptions: ${count}`);
  });

  console.log("Exporting redis and redisSubscriber from redisClient.js");
  // Export clients
  export { redis, redisSubscriber };
