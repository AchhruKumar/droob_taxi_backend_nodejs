import { Worker } from "bullmq";
import { redis } from "../../database/redis.js";
import { io } from "../../socket/socket.js";
import { foodRequestQueue } from "../index.js";
import prisma from "../../database/db.js";
import admin from "firebase-admin";

// Configuration
const ACCEPTANCE_CHANNEL = "food:status";
const RESPONSE_TIMEOUT = 15000;
const DEFAULT_RADIUS = 3;
const MAX_RADIUS = 5;

async function lockDriver(driverId, ttl = 15) {
  const key = `driver:locked:${driverId}`;
  const result = await redis.set(key, "1", "NX", "EX", ttl);
  console.log(`🔒 [LOCK TRY] Driver: ${driverId} | Status: ${result ? "SUCCESS" : "FAILED (Already Locked)"}`);
  return result;
}

const getFcmToken = async (driverId) => {
  const cacheKey = `fcm:${driverId}`;
  let token = await redis.get(cacheKey);
  
  if (token) {
    console.log(`📱 [FCM CACHE HIT] Found token for Driver: ${driverId}`);
    return token;
  }

  console.log(`🔍 [FCM DB FETCH] Querying DB for Driver: ${driverId}`);
  const result = await prisma.fCMToken.findUnique({
    where: { userId: BigInt(driverId) },
    select: { token: true },
  });

  if (result?.token) {
    await redis.set(cacheKey, result.token, "EX", 86400);
    console.log(`💾 [FCM CACHE CACHED] Token stored for Driver: ${driverId}`);
    return result.token;
  }
  
  console.log(`⚠️ [FCM NOT FOUND] No token registered for Driver: ${driverId}`);
  return null;
};

async function notifyFoodDriver(driverId, foodData) {
  console.log(`⚡ [NOTIFY ATTEMPT] Processing dispatch for Driver: ${driverId}`);
  
  const isEligible = await checkFoodDriverEligible(driverId);
  if (!isEligible) {
    console.log(`❌ [NOTIFY CANCEL] Driver ${driverId} failed status or profile eligibility criteria.`);
    return false;
  }

  const locked = await lockDriver(driverId);
  if (!locked) return false;

  // Emit to courier app
  console.log(`📡 [SOCKET EMIT] "food:request" -> Room/Driver ID: ${driverId}`);
  io.to(driverId).emit("food:request", {
    ...foodData,
    responseChannel: ACCEPTANCE_CHANNEL,
  });

  const driverfcmToken = await getFcmToken(driverId);
  if (driverfcmToken) {
    let userLang = await getUserLang(driverId);
    console.log(`💬 [PUSH DISPATCH] Target Language: "${userLang || "en"}" for Driver: ${driverId}`);
    
    await notifyDriverPushNotification(driverfcmToken, foodData, userLang || "en")
      .then((res) => {
        if (res) console.log(`✅ [PUSH SUCCESS] Message ID returned for Driver ${driverId}`);
      })
      .catch((err) => console.error(`❌ [PUSH EXCEPTION] Failed for Driver ${driverId}:`, err.message));
  }
  return true;
}

const getUserLang = async (driverId) => {
  try {
    const result = await prisma.profiles.findUnique({
      where: { id: BigInt(driverId) },
      select: { language: true },
    });
    return result?.language;
  } catch (error) {
    console.error(`⚠️ [DB LANG ERROR] Error reading profile language for ${driverId}, defaulting to 'en'`);
    return "en";
  }
};

const notifyDriverPushNotification = async (fcmToken, foodData, language) => {
  const notificationMessage = {
    token: fcmToken,
    notification: {
      title: language === "ar" ? "🍔 طلب توصيل جديد" : "🍔 New Delivery Request",
      body: language === "ar" ? "اضغط لعرض تفاصيل الطلب." : "Tap to view order delivery details.",
    },
    data: {
      type: "NEW_FOOD_REQUEST",
      foodId: String(foodData.id),
      click_action: "FLUTTER_NOTIFICATION_CLICK",
    },
    android: {
      priority: "high",
      notification: { sound: "default", channelId: "high_priority_channel", clickAction: "TOP_LEVEL_SCENE" },
    },
    apns: {
      payload: { aps: { sound: "default", badge: 1, contentAvailable: true } },
    },
  };

  return await admin.messaging().send(notificationMessage);
};

async function checkFoodDriverEligible(driverId) {
  // Check both direct driverId string variant layouts
  let driver = await redis.hgetall(`${driverId}`);
  if (!driver || Object.keys(driver).length === 0) {
    driver = await redis.hgetall(`driver:${driverId}`);
  }

  if (!driver || Object.keys(driver).length === 0) {
    console.log(`⚠️ [ELIGIBILITY REJECT] Driver profile completely missing in Redis for ID: ${driverId}`);
    return false;
  }
  
  const status = driver.status;
  const currentRideType = driver.currentRideType;

  console.log(`🕵️ [ELIGIBILITY CHECK] Driver: ${driverId} | Status: "${status}" | Profile Type: "${currentRideType}"`);

  const matches = status !== "busy" && (currentRideType === "food" || currentRideType === "normal");
  return matches;
}

const foodWorker = new Worker(
  "food-queue", 
  async (job) => {
    console.log(`\n📥 [BULLMQ JOB STARTED] processing -> Queue Name: "food-queue" | Job: "${job.name}"`);

    if (job.name === "food-request") {
      const {
        id: foodId,
        userId,
        pickupLng,
        pickupLat,
        radius = DEFAULT_RADIUS,
      } = job.data;

      console.log(`📦 [JOB DATA] Order ID: ${foodId} | User: ${userId} | Radius: ${radius}km | Coordinates: [${pickupLng}, ${pickupLat}]`);

      let vehicles = [];

      try {
        console.log(`💾 [REDIS INIT] Setting status 'pending' for order key food:${foodId}:status`);
        await redis.set(`food:${foodId}:status`, "pending", "NX");
        
        console.log(`🌐 [GEO-RADIUS SEARCH] Target key: "vehicle:food" | Search Radius: ${radius}km`);
        vehicles = await redis.georadius(
          `vehicle:food`,
          pickupLng,
          pickupLat,
          radius,
          "km",
          "WITHDIST",
          "ASC",
          "COUNT",
          radius <= 3 ? 5 : 10,
        );
      } catch (err) {
        console.error("❌ [REDIS CRITICAL EXCEPTION] Georadius failed:", err);
        return;
      }

      console.log(`👥 [GEO-RADIUS RESULT] Found ${vehicles ? vehicles.length : 0} raw online couriers inside radius zone.`);

      if (!vehicles || vehicles.length === 0) {
        console.log(`⚠️ [NO COURIERS FOUND] Zone empty at current radius: ${radius}km`);
        
        if (radius >= MAX_RADIUS) {
          console.log(`🚨 [MAX ESCALATION REACHED] Sending "food:request:drivernotfound" back to user socket room: ${userId}`);
          io.to(userId).emit("food:request:drivernotfound", { foodId });
        } else {
          const newRadius = radius + 2;
          console.log(`🔄 [ESCALATING RADIUS] Re-queueing job with expanded boundary radius target -> ${newRadius}km`);
          await foodRequestQueue.add(
            "food-request",
            { ...job.data, radius: newRadius },
            {
              delay: 5000,
              jobId: `food-${foodId}-${newRadius}-${Date.now()}`,
              removeOnComplete: true,
              removeOnFail: true,
            },
          );
        }
        return;
      }

      // Batch notifications loops
      const batchSize = 5;
      console.log(`🚀 [NOTIFICATION BATCHING] Triggering notifications in batch sizing blocks of ${batchSize}`);
      for (let i = 0; i < vehicles.length; i += batchSize) {
        const currentBatch = vehicles.slice(i, i + batchSize);
        console.log(`🔹 Processing batch subset indexes ${i} to ${i + currentBatch.length}`);
        
        await Promise.allSettled(
          currentBatch.map(([driverId]) => {
            return notifyFoodDriver(driverId, { id: foodId, ...job.data });
          })
        );
      }

      // Scheduling automated system checks
      if (radius < MAX_RADIUS) {
        console.log(`⏰ [TIMEOUT REGISTERED] Scheduling timeout window validation job for index check limit at ${radius}km`);
        await foodRequestQueue.add(
          "food-timeout-check",
          { ...job.data, radius },
          {
            delay: RESPONSE_TIMEOUT,
            jobId: `food-timeout:${foodId}:${radius}`,
            removeOnComplete: true,
            removeOnFail: true,
          },
        );
      } else {
        console.log(`🛑 [FINAL TIMEOUT REGISTERED] Scheduling absolute final timeout validation loop step.`);
        await foodRequestQueue.add(
          "food-timeout-check",
          { id: foodId, userId, radius },
          {
            delay: RESPONSE_TIMEOUT,
            jobId: `food-timeout:${foodId}:final`,
            removeOnComplete: true,
            removeOnFail: true,
          },
        );
      }
    } 
    
    else if (job.name === "food-timeout-check") {
      const { id: foodId, userId, radius } = job.data;
      
      console.log(`🔍 [TIMEOUT WATCH] Checking acceptance state criteria validation for Order ID: ${foodId}`);
      const status = await redis.get(`food:${foodId}:status`);
      console.log(`📊 [TIMEOUT CURRENT STATUS] Current status key resolves value to: "${status}"`);

      if (status === "accepted") {
        console.log(`🎯 [TIMEOUT DISMISSED] Order was accepted successfully by courier. Purging tracking state status key.`);
        await redis.del(`food:${foodId}:status`);
        return;
      }

      if (radius >= MAX_RADIUS) {
        console.log(`🚨 [TIMEOUT TERMINATION] Courier assignment window timed out completely. Dispatching "food:request:drivernotfound" alert.`);
        io.to(userId).emit("food:request:drivernotfound", { foodId });
        return;
      }

      const newRadius = parseInt(radius, 10) + 2;
      console.log(`🔄 [TIMEOUT ESCALATION CYCLE] Order still unassigned. Re-engaging dispatcher workflow loop at target: ${newRadius}km`);
      
      await foodRequestQueue.add(
        "food-request",
        { ...job.data, radius: newRadius },
        {
          jobId: `food-${foodId}-${newRadius}-${Date.now()}`,
          delay: 1000,
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
    }
  },
  {
    connection: redis,
    concurrency: 20,
    removeOnComplete: true,
    removeOnFail: true,
  },
);

export default foodWorker;