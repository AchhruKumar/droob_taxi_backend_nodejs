import { Worker } from "bullmq";
import { redis } from "../../database/redis.js";
import { io } from "../../socket/socket.js";
import { rideRequestQueue } from "../index.js";
import prisma from "../../database/db.js";
import admin from "firebase-admin";

// Configuration
const ACCEPTANCE_CHANNEL = "ride:status";
const RESPONSE_TIMEOUT = 15000; 
const DEFAULT_RADIUS = 3; 
const MAX_RADIUS = 5;

async function lockDriver(driverId, ttl = 15) {
  return await redis.set(`driver:locked:${driverId}`, "1", "NX", "EX", ttl);
}

const getFcmToken = async (driverId) => {
  const cacheKey = `fcm:${driverId}`;
  let token = await redis.get(cacheKey);
  if (token) return token;

  const result = await prisma.fCMToken.findUnique({
    where: { userId: BigInt(driverId) },
    select: { token: true },
  });

  if (result?.token) {
    await redis.set(cacheKey, result.token, "EX", 86400);
    return result.token;
  }
  return null;
};

async function notifyDriver(driverId, rideData) {
  const isEligible = await checkDriverEligible(driverId, rideData.type, rideData.seats);
  if (!isEligible) return false;

  const locked = await lockDriver(driverId);
  if (!locked) return false;

  io.to(driverId).emit("ride:request", {
    ...rideData,
    responseChannel: ACCEPTANCE_CHANNEL,
  });

  const driverfcmToken = await getFcmToken(driverId);
  if (driverfcmToken) {
    let userLang = await getUserLang(driverId);
    await notifyDriverPushNotification(driverfcmToken, rideData, userLang || "en");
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
    console.error("Error fetching driver language:", error);
    return "en";
  }
};

const notifyDriverPushNotification = async (fcmToken, rideData, language) => {
  const notificationMessage = {
    token: fcmToken,
    notification: {
      title: language === "ar" ? "🚖 طلب رحلة جديد" : "🚖 New Ride Request",
      body: language === "ar" ? "اضغط لعرض التفاصيل." : "Tap to view details.",
    },
    data: {
      type: "NEW_RIDE_REQUEST",
      rideId: String(rideData.id),
      click_action: "FLUTTER_NOTIFICATION_CLICK",
    },
    android: {
      priority: "high",
      notification: {
        sound: "default",
        channelId: "high_priority_channel",
        clickAction: "TOP_LEVEL_SCENE",
      },
    },
    apns: {
      payload: { aps: { sound: "default", badge: 1, contentAvailable: true } },
    },
  };

  try {
    return await admin.messaging().send(notificationMessage);
  } catch (error) {
    console.error(`❌ [FCM Error]:`, error.message);
    return null;
  }
};

async function checkDriverEligible(driverId, type, requiredSeats = 0) {
  const driver = await redis.hgetall(`${driverId}`);
  const status = driver?.status;
  const currentRideType = driver?.currentRideType;
  const availableSeats = parseInt(driver?.available_seats || 0);

  if (status === "busy") return false;

  if (type === "standard") {
    return status !== "busy" && currentRideType !== "shared";
  }

  if (type === "shared") {
    const isSharingDisabled = driver.isSharingRideMode === false || driver.isSharingRideMode === "false";
    const isDriverBusy = driver.status === "busy";
    const notEnoughSeats = availableSeats < requiredSeats;

    if (isSharingDisabled || isDriverBusy || notEnoughSeats) {
      return false;
    }
  }
  return true;
}

const worker = new Worker(
  "ride-queue",
  async (job) => {
    console.log("ride-queue job", job.name);

    if (job.name === "ride-request") {
      const {
        id: rideId,
        userId,
        vehicleTypeId,
        pickupLng,
        pickupLat,
        type,
        radius = DEFAULT_RADIUS,
      } = job.data;

      const rideMode = type === "shared" ? "shared" : "normal";
      let vehicles = [];

      try {
        await redis.set(`ride:${rideId}:status`, "pending", "NX");
        vehicles = await redis.georadius(
          `vehicle:${rideMode}:${vehicleTypeId}`,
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
        console.error("Redis georadius error:", err);
        return;
      }

      if (!vehicles || vehicles.length === 0) {
        if (radius >= MAX_RADIUS) {
          io.to(userId).emit("ride:request:drivernotfound", { rideId });
        } else {
          const newRadius = radius + 2;
          await rideRequestQueue.add(
            "ride-request",
            { ...job.data, radius: newRadius },
            {
              delay: 5000,
              jobId: `ride-${rideId}-${newRadius}-${Date.now()}`,
              removeOnComplete: true,
              removeOnFail: true,
            },
          );
        }
        return;
      }

      const batchSize = 5;
      for (let i = 0; i < vehicles.length; i += batchSize) {
        await Promise.allSettled(
          vehicles.slice(i, i + batchSize).map(([driverId]) => {
            return notifyDriver(driverId, { id: rideId, ...job.data });
          })
        );
      }

      if (vehicles.length > 0) {
        if (radius < MAX_RADIUS) {
          await rideRequestQueue.add(
            "ride-timeout-check",
            { ...job.data, radius },
            {
              delay: RESPONSE_TIMEOUT,
              jobId: `ride-timeout:${rideId}:${radius}`,
              removeOnComplete: true,
              removeOnFail: true,
            },
          );
        } else {
          await rideRequestQueue.add(
            "ride-timeout-check",
            { rideId, userId, radius },
            {
              delay: RESPONSE_TIMEOUT,
              jobId: `ride-timeout:${rideId}:final`,
              removeOnComplete: true,
              removeOnFail: true,
            },
          );
        }
      }
    } else if (job.name === "ride-timeout-check") {
      const { id: rideId, userId, radius } = job.data;
      const status = await redis.get(`ride:${rideId}:status`);

      if (status === "accepted") {
        await redis.del(`ride:${rideId}:status`);
        return;
      }

      if (radius >= MAX_RADIUS) {
        io.to(userId).emit("ride:request:drivernotfound", { rideId });
        return;
      }

      const newRadius = parseInt(radius) + 2;
      await rideRequestQueue.add(
        "ride-request",
        { ...job.data, radius: newRadius },
        {
          jobId: `ride-${rideId}-${newRadius}-${Date.now()}`,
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

export default worker;