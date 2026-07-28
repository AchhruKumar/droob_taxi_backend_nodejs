import handleZodErrors from "#utils/errorHandler.js";
import responseHandler from "#utils/responseHandler.js";
import successCodes from "#utils/successCodes.js";
import prisma from "../../../database/db.js";
import errorCodes from "#utils/errorCodes.js";
import { requestFood } from "../../../queues/services/index.js";
import {
  generatePresignedDownloadUrl,
  generatePresignedUploadUrl,
} from "#utils/s3.js";

import { name } from "ejs";
// ✅ CORRECT: Backs out 3 levels to reach src/database/redis.js
import { redis } from "../../../database/redis.js";import { trimStringsDeep } from "#utils/common.js";
import { notificationQueue } from "../../../queues/index.js";
import twillio from "#utils/twillio.js";
import { generateHashedPassword } from "#utils/index.js";
import { emailVerifiedTemplate } from "#utils/emailTemplates/emailVerified.js";
import { addrestaurantDetails } from "#utils/emailTemplates/addrestaurantData.js";
import { sendEmail } from "#utils/emailServer.js";
import moment from "moment-timezone";
import axios from "axios";
import { sendFoodOrderUpdatesPushNotification } from "#utils/firebaseFunction.js";

// import { responseHandler, errorCodes, successCodes, getFcmToken } from "..."

export const acceptFoodOrder = async (req, res) => {
  try {
    // ✅ Extract orderId from URL parameters, driverId from req.body (or req.user)
    console.log('URLPARAMETER', req.body);
    const { orderId } = req.params; 
    const { driverId } = req.body; 

    if (!orderId || !driverId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT, "Missing orderId or driverId");
    }

    const cleanOrderId = String(orderId);
    const cleanDriverId = String(driverId);

    console.log(`📥 [DRIVER PATCH ACCEPT] Driver ${cleanDriverId} claiming Order: ${cleanOrderId}`);

    /* =================================================================
       1. CONCURRENCY SHIELD (REDIS)
    ================================================================= */
    const currentStatus = await redis.get(`food:${cleanOrderId}:status`);
    if (!currentStatus || currentStatus === "accepted") {
      return responseHandler.error(res, errorCodes.ORDER_ALREADY_ACCEPTED || "ORDER_NOT_AVAILABLE");
    }

    const stateLockAcquired = await redis.set(`food:${cleanOrderId}:status`, "accepted", "XX");
    if (!stateLockAcquired) {
      return responseHandler.error(res, errorCodes.ORDER_ALREADY_ACCEPTED || "ORDER_NOT_AVAILABLE");
    }

    /* =================================================================
       2. DATABASE TRANSACTION
    ================================================================= */
    const updatedOrder = await prisma.$transaction([
      prisma.orders.update({
        where: { id: BigInt(cleanOrderId) },
        data: {
          orderStatus: "accepted",
          driverId: BigInt(cleanDriverId),
        },
        include: {
          orderOtherPrice: true,
          resturant: true,
        }
      }),
      prisma.profiles.update({
        where: { id: BigInt(cleanDriverId) },
        data: { status: "busy" }
      })
    ]);

    const targetOrderData = updatedOrder[0];

    /* =================================================================
       3. REDIS STATE UPDATE & LOCK CLEANUP
    ================================================================= */
    await redis.hset(`${cleanDriverId}`, "status", "busy");
    await redis.hset(`driver:${cleanDriverId}`, "status", "busy");
    await redis.del(`driver:locked:${cleanDriverId}`);

    const serializedOrder = JSON.parse(
      JSON.stringify(targetOrderData, (key, value) =>
        typeof value === "bigint" ? value.toString() : value
      )
    );

    return responseHandler.success(res, { order: serializedOrder }, successCodes.ORDER_UPDATED);

  } catch (error) {
    console.error("❌ Exception inside acceptFoodOrder:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

// Helper notification function wrapper
// Update this helper at the bottom of your driver controller file
async function sendPushNotification(fcmToken, payload) {
  try {
    return await admin.messaging().send({
      token: fcmToken,
      notification: { title: payload.title, body: payload.body },
      data: { type: payload.type, orderId: String(payload.orderId) },
      android: { priority: "high" }
    });
  } catch (fcmError) {
    // This catches network drops/ETIMEDOUT cleanly without stopping your node process
    console.error(`⚠️ [FCM CONNECTION TIMEOUT/FAILURE]: ${fcmError.message}`);
    return null; 
  }
}

export default {
  acceptFoodOrder,
}