import errorCodes from "#utils/errorCodes.js";
import handleZodErrors from "#utils/errorHandler.js";
import responseHandler from "#utils/responseHandler.js";
import successCodes from "#utils/successCodes.js";
import prisma, { d2 } from "../../database/db.js";
import { DiscountType, Prisma } from "../../generated/prisma/index.js";
import { redis } from "../../database/redis.js";
import {
  rideChatSchema,
  ridePassengerSchema,
  rideSchema,
} from "./ride.validation.js";
import { requestRide } from "../../queues/services/index.js";
import { io } from "../../socket/socket.js";
import { notificationQueue, paymentQueue } from "../../queues/index.js";
import { dayjs, utcTime } from "#utils/dayjs.js";
import CustomError from "#utils/customError.js";
import { generateShortToken, generateTokens } from "#utils/jwt.js";
import moraGateway from "#utils/moraGateway.js";
import {
  detectZoneByH3,
  getSurgeByH3,
  increaseDemand,
  decreaseDemand,
  increaseSupply,
  decreaseSupply,
  getH3Data,
} from "#utils/zones.js";

const ALLOWED_WAITING_TIME = 180;

// Helper Functionf

function calculateFareBreakdown({
  baseFare,
  waitingCharges,
  discount,
  commissionRate,
}) {
  const grossFare = baseFare + waitingCharges;
  const totalFare = Math.max(0, grossFare - discount);
  const platformCommission = grossFare * commissionRate;
  const platformEarnings = Math.min(platformCommission, totalFare);
  const driverEarnings = grossFare - platformCommission;

  return {
    grossFare,
    totalFare,
    platformCommission,
    platformEarnings,
    driverEarnings,
  };
}

async function schedule20MinNotification(ride) {
  console.log("schedule20MinNotification", ride);
  const rideTime = new Date(ride.scheduledAt);
  const delay = rideTime.getTime() - Date.now() - 2 * 60 * 1000;
  console.log("delay : ", delay);
  if (delay > 0) {
    console.log("enter delay if block");
    await notificationQueue.add(
      "notify-schedule-ride",
      {
        rideId: ride.id,
        driverId: ride.driverId,
        userId: ride.userId,
      },
      {
        delay,
        jobId: `notify-schedule-ride-${ride.id}`,
        removeOnComplete: true,
      },
    );
  } else {
    console.log(
      "⚠️ Ride is less than 20 mins away, notify immediately if needed",
    );
  }
}

function getStartDate(type, startDate) {
  const start = dayjs(startDate);
  switch (type) {
    case "weekly":
      return start.startOf("week").toDate(); // Start of the week
    case "monthly":
      return start.startOf("month").toDate(); // Start of the month
    case "yearly":
      return start.startOf("year").toDate(); // Start of the year
    case "daily":
    default:
      return start.startOf("day").toDate(); // Start of the day (default)
  }
}

function getEndDate(type, endDate) {
  const end = dayjs(endDate);
  switch (type) {
    case "weekly":
      return end.endOf("week").toDate(); // End of the week
    case "monthly":
      return end.endOf("month").toDate(); // End of the month
    case "yearly":
      return end.endOf("year").toDate(); // End of the year
    case "daily":
    default:
      return end.endOf("day").toDate(); // End of the day (default)
  }
}

const getFcmToken = async (userId) => {
  console.log("Fetching FCM token for user:", userId.toString());
  let token = await redis.get(`fcm:${BigInt(userId)}`);
  if (!token) {
    let result = await prisma.fCMToken.findUnique({
      where: {
        userId,
      },
      select: {
        token: true,
      },
    });
    console.log("token resut : ", result);
    if (result) {
      await redis.set(`fcm:${BigInt(userId)}`, result.token);
      token = result.token;
    } else {
      token = null;
    }
  }
  return token;
};

// const getDiscountedPrice = (activeRide) => {
//   const baseFare = Number(activeRide.fare) || 0;

//   let discount = 0;

//   if (activeRide.discountCode) {
//     const discountValue = Number(activeRide.discountValue);
//     const maxDiscount = Number(activeRide.maxDiscount) || Infinity;

//     if (activeRide.discountType === "percentage") {
//       discount = (baseFare * discountValue) / 100;
//     } else if (activeRide.discountType === "flat") {
//       discount = discountValue;
//     }

//     // Apply max discount cap
//     discount = Math.min(discount, maxDiscount);
//   }

//   // Ensure discount is not negative or more than fare
//   discount = Math.max(0, Math.min(discount, baseFare));

//   // Final fare
//   return baseFare - discount;
// };

const getDiscountedPrice = (activeRide) => {
  const baseFare = Number(activeRide.fare) || 0;

  let discount = 0;

  if (activeRide.discountCode) {
    const discountValue = Number(activeRide.discountValue);
    const maxDiscount = Number(activeRide.maxDiscount) || Infinity;

    if (activeRide.discountType === "percentage") {
      discount = (baseFare * discountValue) / 100;

      // Apply max cap only for percentage
      discount = Math.min(discount, maxDiscount);
    } else if (activeRide.discountType === "flat") {
      discount = discountValue;
    } else if (activeRide.discountType === "free_ride") {
      discount = baseFare; // full ride free
    }
  }

  // Ensure discount is valid
  discount = Math.max(0, Math.min(discount, baseFare));

  // Final fare
  return baseFare - discount;
};

const getActiveRide = async (req, res) => {
  try {
    const { id, role } = req.user;

    const userLang = res.locals.lang || "en"; // ✅ add userLang here

    console.log("userLangActive", userLang);

    const whereCondition = {
      acceptedAt: { not: null },
      rideCancelledAt: null,
      OR: [
        // Active rides (not ended)
        {
          rideEndedAt: null,
          OR: [
            { type: { not: "scheduled" } },
            {
              AND: [
                { type: "scheduled" },
                { status: { in: ["arriving", "arrived", "started", "ended"] } },
              ],
            },
          ],
        },
        // Ended rides with unpaid or no payment
        {
          rideEndedAt: { not: null },
          OR: [
            { ride_payment: null },
            { ride_payment: { status: { not: "paid" } } },
          ],
        },
      ],
    };

    if (role === "user") {
      whereCondition.userId = id;
    } else if (role === "driver") {
      whereCondition.driverId = id;
    }

    const activeRide = await prisma.rides.findMany({
      where: whereCondition,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        userId: true,
        driverId: true,
        type: true,
        status: true,
        paymentMethod: true,
        pickup: true,
        dropoff: true,
        pickupLat: true,
        pickupLng: true,
        dropoffLat: true,
        dropoffLng: true,
        seats: true,
        polyline: true,
        fare: true,
        distance: true,
        scheduledAt: true,
        acceptedAt: true,
        arrivedAt: true,
        rideStartedAt: true,
        rideEndedAt: true,
        rideCancelledAt: true,
        cancelledBy: true,
        isManual: true,
        createdAt: true,
        updatedAt: true,
        discountCode: true,
        discountType: true,
        discountValue: true,
        maxDiscount: true,
        ride_passengers: {
          select: {
            firstName: true,
            email: true,
            lastName: true,
            countryCode: true,
            phoneNumber: true,
          },
        },
        driver: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profileImg: true,
            rating: true,
            totaTrips: true,
            auth: {
              select: {
                countryCode: true,
                phoneNumber: true,
              },
            },
          },
        },
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profileImg: true,
            rating: true,
            auth: {
              select: {
                countryCode: true,
                phoneNumber: true,
              },
            },
          },
        },
        ride_payment: {
          select: {
            grossFare: true,
            totalFare: true,
            status: true,
            paymentMethod: true,
          },
        },
        vehicle: {
          select: {
            // model: true,
            licensePlate: true,
            licensePlateLeft: true,
            licensePlateMiddle: true,
            licensePlateNumber: true,
            licensePlateRight: true,
            year: true,
            company: {
              select: {
                translations: {
                  // where: { languageCode: userLang },
                  select: { name: true, languageCode: true },
                  // take: 1,
                },
              },
            },
            model: {
              select: {
                id: true,
                translations: {
                  // where: { languageCode: userLang },
                  select: { name: true, languageCode: true },
                  // take: 1,
                },
              },
            },
            color: {
              select: {
                id: true,
                translations: {
                  // where: { languageCode: userLang },
                  select: { name: true, languageCode: true },
                  // take: 1,
                },
              },
            },
          },
        },
      },
    });

    if (!activeRide || activeRide.length === 0) {
      return responseHandler.error(res, errorCodes.NO_RIDES_FOUND);
    }

    // 🔹 Transform rides to flatten "make" and remove "company"
    const finalRides = activeRide.map((item) => {
      const discountedPrice = getDiscountedPrice(item);

      let vehicle = null;
      if (item.vehicle) {
        vehicle = {
          ...item.vehicle,
          make: item.vehicle.company?.translations || null, // ✅ flatten make
          model: item.vehicle.model?.translations || null, // ✅ flatten make
          color: item.vehicle.color?.translations || null, // ✅ flatten make
        };
        delete vehicle.company; // ✅ remove company key
      }

      let user = item.user;

      if (item.ride_passengers) {
        const passenger = item.ride_passengers;

        user = {
          id: "",
          // firstName: "",
          // lastName: "",
          email: passenger.email,
          firstName: passenger.firstName,
          lastName: passenger.lastName,
          profileImg: "",
          rating: 0.0,
          auth: {
            countryCode: passenger.countryCode,
            phoneNumber: passenger.phoneNumber,
          },
        };
      }

      return {
        ...item,
        user,
        vehicle,
        discountedPrice,
      };
    });

    console.log("FinalReides : ", finalRides);

    return responseHandler.success(res, finalRides, successCodes.RIDE_FETCHED);
  } catch (error) {
    console.error("error:", error);
    return handleZodErrors(res, error);
  }
};

// working

const createRideRequest = async (req, res) => {
  let pickupH3 = null;
  let demandIncreased = false;

  console.log("Ride Request", req.body);

  try {
    const { id: userId, role } = req.user;

    console.log("📥 CREATE RIDE REQUEST", {
      userId,
      role,
      body: req.body,
    });

    if (role !== "user") {
      console.warn("⛔ UNAUTHORIZED ROLE:", role);
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    const payload = rideSchema.parse({ userId, ...req.body });

    console.log("✅ PAYLOAD VALIDATED", payload);

    /* =====================================================
       💰 PRICING
    ===================================================== */
    const pricing = await prisma.vehiclePricing.findUnique({
      where: { vehicleTypeId: payload.vehicleTypeId },
    });

    console.log("💰 VEHICLE PRICING:", pricing);

    const baseFare = d2(pricing?.baseFare ?? 0);
    const now = dayjs.utc();

    console.log("💵 BASE FARE (DECIMAL):", baseFare.toString());

    /* =====================================================
       📍 ZONE DETECTION
    ===================================================== */
    const [pickupZone, dropoffZone] = await Promise.all([
      detectZoneByH3(payload.pickupLat, payload.pickupLng),
      detectZoneByH3(payload.dropoffLat, payload.dropoffLng),
    ]);

    const effectiveZone = pickupZone || dropoffZone || null;

    console.log("🗺️ ZONE DETECTION RESULT:", {
      pickupZone,
      dropoffZone,
      effectiveZone,
    });

    /* =====================================================
       🌍 PICKUP H3
    ===================================================== */
    pickupH3 = getH3Data(Number(payload.pickupLat), Number(payload.pickupLng));

    console.log("🌍 PICKUP H3 GENERATED:", pickupH3);

    /* =====================================================
       🔥 DEMAND +1
    ===================================================== */
    await increaseDemand(pickupH3);
    demandIncreased = true;

    console.log("🔥 DEMAND INCREASED", {
      pickupH3,
      demandIncreased,
    });

    /* =====================================================
       ⚡ SURGE DETECTION
    ===================================================== */
    const surge = await getSurgeByH3(payload.pickupLat, payload.pickupLng);

    const surgeMultiplier = d2(surge?.multiplier ?? 1);

    console.log("⚡ SURGE RESULT:", {
      surgeRaw: surge,
      surgeMultiplier: surgeMultiplier.toNumber(),
      isSurgeApplied: surgeMultiplier.gt(1),
    });

    /* =====================================================
       🗺️ ZONE MULTIPLIER
    ===================================================== */
    const zoneMultiplier = effectiveZone ? d2(effectiveZone.multiplier) : d2(1);

    console.log("🗺️ ZONE MULTIPLIER:", zoneMultiplier.toNumber());

    /* =====================================================
       🚕 CREATE RIDE
    ===================================================== */
    console.log("🚕 CREATING RIDE IN DB...");

    const ride = await prisma.rides.create({
      data: {
        ...payload,
        baseFare,
        zoneMultiplier,
        surgeMultiplier,
        pickupH3,
        isZoneApplied: Boolean(effectiveZone),
        zoneId: effectiveZone?.id ?? null,
        zoneName: effectiveZone?.name ?? null,
        isSurgeApplied: surgeMultiplier.gt(1),
        surgeReason: surgeMultiplier.gt(1) ? "high_demand" : null,
        ride_status: {
          create: {
            status: "requested",
            createdAt: now.toDate(),
          },
        },
      },
    });
    /* =====================================================
   🔥 CALCULATE FARE FOR RIDE
===================================================== */

    let calculatedFare = null;

    try {
      calculatedFare = await calculateRideFare({ ride });
      console.log("calculatedFare", calculatedFare);
    } catch (err) {
      calculatedFare;
      console.error(`Fare calc failed for ride ${ride.id}:`, err.message);
    }

    const rideWithCalculatedFare = {
      ...ride,
      calculatedFare: calculatedFare?.totalFare || null,
    };
    console.log("✅ RIDE CREATED SUCCESSFULLY", {
      rideId: ride.id.toString(),
      pickupH3,
      isZoneApplied: ride.isZoneApplied,
      isSurgeApplied: ride.isSurgeApplied,
    });

    /* =====================================================
       📡 SOCKET + MATCHING
    ===================================================== */
    console.log("📡 EMITTING SOCKET EVENT: ride:finding_driver");

    io.to(ride.userId.toString()).emit("ride:finding_driver", {
      status: true,
    });

    console.log("🤝 REQUESTING DRIVER MATCHING");

    await requestRide(rideWithCalculatedFare);

    console.log("🎉 RIDE REQUEST FLOW COMPLETED");

    return responseHandler.success(res, ride, successCodes.RIDE_REQUESTED);
  } catch (error) {
    console.error("❌ CREATE RIDE ERROR:", error);

    /* =====================================================
       🔻 DEMAND ROLLBACK
    ===================================================== */
    if (demandIncreased && pickupH3) {
      try {
        console.warn("🔻 ROLLING BACK DEMAND", pickupH3);
        await decreaseDemand(pickupH3);
        console.warn("✅ DEMAND ROLLBACK SUCCESSFUL", pickupH3);
      } catch (rollbackErr) {
        console.error("❌ DEMAND ROLLBACK FAILED", rollbackErr);
      }
    }

    return handleZodErrors(res, error);
  }
};

const retryRideRequest = async (req, res) => {
  try {
    const { id: userId, role } = req.user;
    if (role !== "user")
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);

    const rideId = BigInt(req.params.id);
    const now = dayjs.utc();

    const ride = await prisma.rides.findUnique({ where: { id: rideId } });
    if (!ride || ride.userId !== BigInt(userId))
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);

    const [pickupZone, dropoffZone] = await Promise.all([
      detectZoneByH3(ride.pickupLat, ride.pickupLng),
      detectZoneByH3(ride.dropoffLat, ride.dropoffLng),
    ]);

    const effectiveZone = pickupZone || dropoffZone || null;
    const surge = await getSurgeByH3(ride.pickupLat, ride.pickupLng);
    const surgeMultiplier = surge?.multiplier ?? 1;

    const updatedRide = await prisma.rides.update({
      where: { id: rideId },
      data: {
        status: "retry",
        pickupH3: surge?.h3 ?? ride.pickupH3,
        isZoneApplied: Boolean(effectiveZone),
        zoneId: effectiveZone?.id ?? null,
        zoneName: effectiveZone?.name ?? null,
        zoneMultiplier: effectiveZone?.multiplier ?? 1,
        isSurgeApplied: surgeMultiplier > 1,
        surgeMultiplier,
        surgeReason: surgeMultiplier > 1 ? "high_demand" : null,
        ride_status: {
          create: { status: "retry", createdAt: now.toDate() },
        },
      },
    });

    /* 🔥 DEMAND +1 (RETRY = NEW INTENT) */
    if (updatedRide.pickupH3) {
      await increaseDemand(updatedRide.pickupH3);
    }

    io.to(updatedRide.userId.toString()).emit("ride:finding_driver", {
      status: true,
    });
    await requestRide(updatedRide);

    return responseHandler.success(
      res,
      updatedRide,
      successCodes.RIDE_REQUESTED,
    );
  } catch (error) {
    console.error("Retry Ride Error:", error);
    return handleZodErrors(res, error);
  }
};

// const createManualRide = async (req, res) => {
//   try {
//     const { id: driverId } = req.user;
//     const { ride, passenger } = req.body;

//     const now = dayjs.utc();

//     /* ===============================
//        1️⃣ VALIDATE RIDE PAYLOAD
//     =============================== */
//     const rideValidation = rideSchema.parse({
//       ...ride,
//       driverId,
//       paymentMethod: "cash",
//       type: "scheduled",
//       scheduledBy: "driver",
//       status: "accepted",
//       acceptedAt: now
//     });

//     /* ===============================
//        2️⃣ VALIDATE PASSENGER
//     =============================== */
//     const ridePassengerValidation = ridePassengerSchema.parse(passenger);

//     /* ===============================
//        3️⃣ DETECT ZONE (PICKUP + DROPOFF)
//     =============================== */
//     const [pickupZone, dropoffZone] = await Promise.all([
//       detectZoneByH3(
//         rideValidation.pickupLat,
//         rideValidation.pickupLng,
//         prisma
//       ),
//       detectZoneByH3(
//         rideValidation.dropoffLat,
//         rideValidation.dropoffLng,
//         prisma
//       )
//     ]);

//     // Manual ride rule (same as auto):
//     // If ride touches a zone → zone applies
//     const effectiveZone = pickupZone || dropoffZone || null;

//     /* ===============================
//        4️⃣ STATUS LOGS
//     =============================== */
//     const statusLogs = [
//       { status: "scheduled", createdAt: now },
//       { status: "accepted", createdAt: now }
//     ];

//     /* ===============================
//        5️⃣ CREATE MANUAL RIDE (ZONE SNAPSHOT)
//     =============================== */
//     const rideDetail = await prisma.rides.create({
//       data: {
//         ...rideValidation,

//         isManual: true,

//         // 🔥 ZONE SNAPSHOT (CRITICAL)
//         isZoneApplied: !!effectiveZone,
//         zoneId: effectiveZone?.id ?? null,
//         zoneName: effectiveZone?.name ?? null,
//         zoneMultiplier: effectiveZone?.multiplier ?? 1,

//         ride_passengers: {
//           create: ridePassengerValidation
//         },

//         ride_status: {
//           createMany: {
//             data: statusLogs
//           }
//         }
//       },
//       include: {
//         ride_passengers: true,
//         ride_status: true
//       }
//     });

//     /* ===============================
//        6️⃣ SMS NOTIFICATION (UNCHANGED)
//     =============================== */
//     if (rideDetail) {
//       const p = rideDetail.ride_passengers;

//       const message =
//         `Hello ${p.firstName}, your ride has been created successfully! 🚖\n\n` +
//         `Pickup: ${rideDetail.pickup}\n` +
//         `Dropoff: ${rideDetail.dropoff}\n` +
//         `Fare: ${rideDetail.fare} SAR\n` +
//         `Distance: ${rideDetail.distance} km\n\n` +
//         `Thank you for choosing DroobTaxi. Have a safe journey!`;

//       await moraGateway.sendSMS(
//         `${p.countryCode}${p.phoneNumber}`,
//         message
//       );
//     }

//     return responseHandler.success(
//       res,
//       rideDetail,
//       successCodes.RIDE_CREATED
//     );

//   } catch (error) {
//     console.error("Manual Ride Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

//working code daman
// const createManualRide = async (req, res) => {
//   try {
//     const { id: driverId } = req.user;
//     const { ride, passenger } = req.body;
//     const now = dayjs.utc();

//     /* ===============================
//        1️⃣ VALIDATE RIDE PAYLOAD
//     =============================== */
//     const rideValidation = rideSchema.parse({
//       ...ride,
//       driverId,
//       paymentMethod: "cash",
//       type: "scheduled",
//       scheduledBy: "driver",
//       status: "accepted",
//       acceptedAt: now
//     });

//     /* ===============================
//        1.5️⃣ NORMALIZE DURATION
//        Prisma default = 0 ❌
//        Business default = 1 ✅
//     =============================== */
//    const parsedDuration = Number(rideValidation.duration);

//   const duration =
//   Number.isFinite(parsedDuration) && parsedDuration >= 0
//     ? parsedDuration
//     : 1;

//     /* ===============================
//        2️⃣ VALIDATE PASSENGER
//     =============================== */
//     const ridePassengerValidation =
//       ridePassengerSchema.parse(passenger);

//     /* ===============================
//        3️⃣ DETECT ZONE (PICKUP + DROPOFF)
//     =============================== */
//     const [pickupZone, dropoffZone] = await Promise.all([
//       detectZoneByH3(
//         rideValidation.pickupLat,
//         rideValidation.pickupLng,
//         prisma
//       ),
//       detectZoneByH3(
//         rideValidation.dropoffLat,
//         rideValidation.dropoffLng,
//         prisma
//       )
//     ]);

//     const effectiveZone = pickupZone || dropoffZone || null;

//     /* ===============================
//        4️⃣ DETECT SURGE (PICKUP H3)
//     =============================== */
//     const surge = await getSurgeByH3(
//       rideValidation.pickupLat,
//       rideValidation.pickupLng
//     );

//     const surgeMultiplier = d2(surge?.multiplier ?? 1);
//     const isSurgeApplied = surgeMultiplier.gt(1);

//     /* ===============================
//        5️⃣ PRICING
//     =============================== */
//     const pricing = await prisma.vehiclePricing.findFirst({
//       where: { vehicleTypeId: rideValidation.vehicleTypeId }
//     });

//     if (!pricing) {
//       return responseHandler.error(
//         res,
//         errorCodes.VEHICLE_PRICING_NOT_FOUND
//       );
//     }

//     let fare = d2(pricing.baseFare || 0)
//       .plus(
//         d2(pricing.perUnitDistance || 0).mul(
//           rideValidation.distance
//         )
//       )
//       .plus(
//         d2(pricing.perUnitTime || 0).mul(duration)
//       );

//     /* ===============================
//        6️⃣ APPLY ZONE MULTIPLIER
//     =============================== */
//     if (effectiveZone?.multiplier) {
//       fare = fare.mul(d2(effectiveZone.multiplier));
//     }

//     /* ===============================
//        7️⃣ APPLY SURGE MULTIPLIER
//     =============================== */
//     fare = fare.mul(surgeMultiplier);

//     const finalFare = Number(fare.toDecimalPlaces(2));

//     /* ===============================
//        8️⃣ STATUS LOGS
//     =============================== */
//     const statusLogs = [
//       { status: "scheduled", createdAt: now },
//       { status: "accepted", createdAt: now }
//     ];

//     /* ===============================
//        9️⃣ CREATE MANUAL RIDE (SNAPSHOT)
//     =============================== */
//     const rideDetail = await prisma.rides.create({
//       data: {
//         ...rideValidation,

//         // 🔒 FORCE SAFE VALUES
//         duration,
//         isManual: true,

//         // 💰 FARE SNAPSHOT
//         baseFare: pricing.baseFare,
//         fare: finalFare,

//         // 🗺️ ZONE SNAPSHOT
//         isZoneApplied: Boolean(effectiveZone),
//         zoneId: effectiveZone?.id ?? null,
//         zoneName: effectiveZone?.name ?? null,
//         zoneMultiplier: effectiveZone?.multiplier ?? 1,

//         // 🔥 SURGE SNAPSHOT
//         isSurgeApplied,
//         surgeMultiplier: surgeMultiplier.toNumber(),
//         surgeReason: isSurgeApplied ? surge?.reason ?? "manual" : null,

//         ride_passengers: {
//           create: ridePassengerValidation
//         },

//         ride_status: {
//           createMany: {
//             data: statusLogs
//           }
//         }
//       },
//       include: {
//         ride_passengers: true,
//         ride_status: true
//       }
//     });

//     /* ===============================
//        🔟 SMS NOTIFICATION
//     =============================== */
//     if (rideDetail) {
//       const p = rideDetail.ride_passengers;

//       const message =
//         `Hello ${p.firstName}, your ride has been created successfully! 🚖\n\n` +
//         `Pickup: ${rideDetail.pickup}\n` +
//         `Dropoff: ${rideDetail.dropoff}\n` +
//         `Fare: ${rideDetail.fare} SAR\n` +
//         `Distance: ${rideDetail.distance} km\n` +
//         `Duration: ${rideDetail.duration} min\n` +
//         (rideDetail.isSurgeApplied
//           ? `Surge Applied: ${rideDetail.surgeMultiplier}x\n`
//           : ``) +
//         `\nThank you for choosing DroobTaxi.`;

//       await moraGateway.sendSMS(
//         `${p.countryCode}${p.phoneNumber}`,
//         message
//       );
//     }

//     return responseHandler.success(
//       res,
//       rideDetail,
//       successCodes.RIDE_CREATED
//     );

//   } catch (error) {
//     console.error("Manual Ride Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

// ======= 2 march working code ========
// const createManualRide = async (req, res) => {
//   try {
//     const { id: driverId } = req.user;
//     const { ride, passenger } = req.body;
//     const now = dayjs.utc(); /* ===============================
//         VALIDATE RIDE PAYLOAD
//     =============================== */

//     const rideValidation = rideSchema.parse({
//       ...ride,
//       driverId,
//       paymentMethod: "cash",
//       type: "scheduled",
//       scheduledBy: "driver",
//       status: "accepted",
//       acceptedAt: now,
//     }); /* ===============================
//        1. NORMALIZE DURATION
//        Prisma default = 0
//        Business default = 1
//     =============================== */

//     const parsedDuration = Number(rideValidation.duration);

//     const duration =
//       Number.isFinite(parsedDuration) && parsedDuration >= 0
//         ? parsedDuration
//         : 1;

//     /* ===============================
//         VALIDATE PASSENGER
//     =============================== */

//     const ridePassengerValidation = ridePassengerSchema.parse(passenger);

//     /* ===============================
//         DETECT ZONE (PICKUP + DROPOFF)
//     =============================== */

//     const [pickupZone, dropoffZone] = await Promise.all([
//       detectZoneByH3(
//         rideValidation.pickupLat,
//         rideValidation.pickupLng,
//         prisma,
//       ),
//       detectZoneByH3(
//         rideValidation.dropoffLat,
//         rideValidation.dropoffLng,
//         prisma,
//       ),
//     ]);

//     const effectiveZone = pickupZone || dropoffZone || null;

//     /* ===============================
//         DETECT SURGE (PICKUP H3)
//     =============================== */

//     const pickupH3 = getH3Data(
//       Number(rideValidation.pickupLat),
//       Number(rideValidation.pickupLng),
//     );

//     const surge = await getSurgeByH3(
//       rideValidation.pickupLat,
//       rideValidation.pickupLng,
//     );

//     const surgeMultiplier = d2(surge?.multiplier ?? 1);
//     const isSurgeApplied =
//       surgeMultiplier.gt(1); /* ===============================
//         PRICING
//     =============================== */

//     const pricing = await prisma.vehiclePricing.findFirst({
//       where: { vehicleTypeId: rideValidation.vehicleTypeId },
//     });

//     if (!pricing) {
//       return responseHandler.error(res, errorCodes.VEHICLE_PRICING_NOT_FOUND);
//     }

//     const commission = await prisma.commission.findFirst();
//     const taxRate = d2(commission?.taxRate || 0);

//     console.log(" MANUAL RIDE INPUT:", {
//       pickup: rideValidation.pickup,
//       dropoff: rideValidation.dropoff,
//       pickupLat: rideValidation.pickupLat,
//       pickupLng: rideValidation.pickupLng,
//       dropoffLat: rideValidation.dropoffLat,
//       dropoffLng: rideValidation.dropoffLng,
//       distance: rideValidation.distance,
//       duration,
//       vehicleTypeId:
//         rideValidation.vehicleTypeId?.toString?.() ??
//         rideValidation.vehicleTypeId,
//     });

//     console.log(" MANUAL RIDE CONTEXT:", {
//       pickupH3,
//       zone: effectiveZone
//         ? {
//             id: effectiveZone.id,
//             name: effectiveZone.name,
//             multiplier: effectiveZone.multiplier,
//           }
//         : null,
//       surge: surge
//         ? {
//             multiplier: surgeMultiplier.toNumber(),
//             demand: surge.demand,
//             supply: surge.supply,
//           }
//         : null,
//       taxRate: taxRate.toNumber(),
//     });

//     let fare = d2(pricing.baseFare || 0)
//       .plus(d2(pricing.perUnitDistance || 0).mul(rideValidation.distance))
//       .plus(d2(pricing.perUnitTime || 0).mul(duration));

//     /* ===============================
//         APPLY ZONE MULTIPLIER
//        =============================== */

//     if (effectiveZone?.multiplier) {
//       fare = fare.mul(d2(effectiveZone.multiplier));
//     }

//     /* ===============================
//         APPLY SURGE MULTIPLIER
//     =============================== */

//     fare = fare.mul(surgeMultiplier);

//     /* ===============================
//        7. APPLY TAX
//     =============================== */

//     if (taxRate.gt(0)) {
//       fare = fare.plus(fare.mul(taxRate).div(100));
//     }

//     const finalFare = Number(fare.toDecimalPlaces(2));

//     const receipt = {
//       baseFare: Number(d2(pricing.baseFare || 0).toDecimalPlaces(2)),
//       perUnitDistance: Number(
//         d2(pricing.perUnitDistance || 0).toDecimalPlaces(2),
//       ),
//       perUnitTime: Number(d2(pricing.perUnitTime || 0).toDecimalPlaces(2)),
//       distance: Number(d2(rideValidation.distance || 0).toDecimalPlaces(2)),
//       duration,
//       zoneMultiplier: effectiveZone?.multiplier ?? 1,
//       surgeMultiplier: surgeMultiplier.toNumber(),
//       taxRate: taxRate.toNumber(),
//       total: finalFare,
//     };

//     console.log(" MANUAL RIDE RECEIPT:", receipt);

//     console.log(
//       [
//         "================= MANUAL RIDE BILL =================",
//         `Pickup      : ${rideValidation.pickup}`,
//         `Destination : ${rideValidation.dropoff}`,
//         `Distance    : ${receipt.distance} km`,
//         `Duration    : ${receipt.duration} min`,
//         `Base Fare   : ${receipt.baseFare}`,
//         `Distance x  : ${receipt.perUnitDistance} * ${receipt.distance}`,
//         `Time x      : ${receipt.perUnitTime} * ${receipt.duration}`,
//         `Zone        : ${receipt.zoneMultiplier}x${effectiveZone?.name ? ` (${effectiveZone.name})` : ""}`,
//         `Surge       : ${receipt.surgeMultiplier}x${isSurgeApplied ? "" : " (no surge)"}`,
//         `Tax Rate    : ${receipt.taxRate}%`,
//         "---------------------------------------------------",
//         `TOTAL       : ${receipt.total} SAR`,
//         "===================================================",
//       ].join("\n"),
//     );

//     /* ===============================
//         STATUS LOGS
//     =============================== */

//     const statusLogs = [
//       { status: "scheduled", createdAt: now },
//       { status: "accepted", createdAt: now },
//     ]; /* ===============================
//         CREATE MANUAL RIDE (SNAPSHOT)
//     =============================== */

//     const rideDetail = await prisma.rides.create({
//       data: {
//         ...rideValidation, //  FORCE SAFE VALUES

//         duration,
//         isManual: true,
//         pickupH3, //  FARE SNAPSHOT

//         baseFare: pricing.baseFare,
//         fare: finalFare, //  ZONE SNAPSHOT

//         isZoneApplied: Boolean(effectiveZone),
//         zoneId: effectiveZone?.id ?? null,
//         zoneName: effectiveZone?.name ?? null,
//         zoneMultiplier: effectiveZone?.multiplier ?? 1, //  SURGE SNAPSHOT

//         isSurgeApplied,
//         surgeMultiplier: surgeMultiplier.toNumber(),
//         surgeReason: isSurgeApplied ? (surge?.reason ?? "manual") : null,

//         ride_passengers: {
//           create: ridePassengerValidation,
//         },

//         ride_status: {
//           createMany: {
//             data: statusLogs,
//           },
//         },
//       },
//       include: {
//         ride_passengers: true,
//         ride_status: true,
//       },
//     }); /* ===============================
//         SMS NOTIFICATION
//     =============================== */

//     if (rideDetail) {
//       const p = rideDetail.ride_passengers;

//       const message =
//         `Hello ${p.firstName}, your ride has been created successfully! \n\n` +
//         `Pickup: ${rideDetail.pickup}\n` +
//         `Dropoff: ${rideDetail.dropoff}\n` +
//         `Fare: ${rideDetail.fare} SAR\n` +
//         `Distance: ${rideDetail.distance} km\n` +
//         `Duration: ${rideDetail.duration} min\n` +
//         (rideDetail.isSurgeApplied
//           ? `Surge Applied: ${rideDetail.surgeMultiplier}x\n`
//           : ``) +
//         `\nThank you for choosing DroobTaxi.`;

//       await moraGateway.sendSMS(`${p.countryCode}${p.phoneNumber}`, message);
//     }

//     return responseHandler.success(res, rideDetail, successCodes.RIDE_CREATED);
//   } catch (error) {
//     console.error("Manual Ride Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

const createManualRide = async (req, res) => {
  try {
    const { id: driverId, role } = req.user;
    const { ride, passenger } = req.body;
    const now = dayjs.utc();

    if (role !== "driver") {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    /* ===============================
       :one: VALIDATE RIDE PAYLOAD
    =============================== */

    const rideValidation = rideSchema.parse({
      ...ride,
      driverId,
      paymentMethod: "cash",
      type: "scheduled",
      scheduledBy: "driver",
      status: "accepted",
      acceptedAt: now.toDate(),
    }); /* ===============================
       1.:five: NORMALIZE DURATION
       Prisma default = 0 
       Business default = 1 
    =============================== */

    const parsedDuration = Number(rideValidation.duration);
    const duration =
      Number.isFinite(parsedDuration) && parsedDuration >= 0
        ? parsedDuration
        : 1; /* ===============================
       :two: VALIDATE PASSENGER
    =============================== */

    const ridePassengerValidation =
      ridePassengerSchema.parse(passenger); /* ===============================
       :three: DETECT ZONE (PICKUP + DROPOFF)
    =============================== */

    const [pickupZone, dropoffZone] = await Promise.all([
      detectZoneByH3(
        rideValidation.pickupLat,
        rideValidation.pickupLng,
        prisma,
      ),
      detectZoneByH3(
        rideValidation.dropoffLat,
        rideValidation.dropoffLng,
        prisma,
      ),
    ]);

    const effectiveZone =
      pickupZone || dropoffZone || null; /* ===============================
       :four: DETECT SURGE (PICKUP H3)
    =============================== */

    const pickupH3 = getH3Data(
      Number(rideValidation.pickupLat),
      Number(rideValidation.pickupLng),
    );

    const surge = await getSurgeByH3(
      rideValidation.pickupLat,
      rideValidation.pickupLng,
    );

    const surgeMultiplier = d2(surge?.multiplier ?? 1);
    const isSurgeApplied =
      surgeMultiplier.gt(1); /* ===============================
       :five: PRICING
    =============================== */

    const pricing = await prisma.vehiclePricing.findFirst({
      where: { vehicleTypeId: rideValidation.vehicleTypeId },
    });

    if (!pricing) {
      return responseHandler.error(res, errorCodes.VEHICLE_PRICING_NOT_FOUND);
    }

    const commission = await prisma.commission.findFirst();
    const taxRate = d2(commission?.taxRate || 0);

    console.log(":receipt: MANUAL RIDE INPUT:", {
      pickup: rideValidation.pickup,
      dropoff: rideValidation.dropoff,
      pickupLat: rideValidation.pickupLat,
      pickupLng: rideValidation.pickupLng,
      dropoffLat: rideValidation.dropoffLat,
      dropoffLng: rideValidation.dropoffLng,
      distance: rideValidation.distance,
      duration,
      vehicleTypeId:
        rideValidation.vehicleTypeId?.toString?.() ??
        rideValidation.vehicleTypeId,
    });

    console.log(":receipt: MANUAL RIDE CONTEXT:", {
      pickupH3,
      zone: effectiveZone
        ? {
            id: effectiveZone.id,
            name: effectiveZone.name,
            multiplier: effectiveZone.multiplier,
          }
        : null,
      surge: surge
        ? {
            multiplier: surgeMultiplier.toNumber(),
            demand: surge.demand,
            supply: surge.supply,
          }
        : null,
      taxRate: taxRate.toNumber(),
    });

    let fare = d2(pricing.baseFare || 0)
      .plus(d2(pricing.perUnitDistance || 0).mul(rideValidation.distance))
      .plus(
        d2(pricing.perUnitTime || 0).mul(duration),
      ); /* ===============================
       :six: APPLY ZONE MULTIPLIER
    =============================== */

    if (effectiveZone?.multiplier) {
      fare = fare.mul(d2(effectiveZone.multiplier));
    } /* ===============================
       :seven: APPLY SURGE MULTIPLIER
    =============================== */

    fare = fare.mul(surgeMultiplier); /* ===============================
       7.:five: APPLY TAX
    =============================== */

    if (taxRate.gt(0)) {
      fare = fare.plus(fare.mul(taxRate).div(100));
    }

    const finalFare = Number(fare.toDecimalPlaces(2));

    const receipt = {
      baseFare: Number(d2(pricing.baseFare || 0).toDecimalPlaces(2)),
      perUnitDistance: Number(
        d2(pricing.perUnitDistance || 0).toDecimalPlaces(2),
      ),
      perUnitTime: Number(d2(pricing.perUnitTime || 0).toDecimalPlaces(2)),
      distance: Number(d2(rideValidation.distance || 0).toDecimalPlaces(2)),
      duration,
      zoneMultiplier: effectiveZone?.multiplier ?? 1,
      surgeMultiplier: surgeMultiplier.toNumber(),
      taxRate: taxRate.toNumber(),
      total: finalFare,
    };

    console.log(":receipt: MANUAL RIDE RECEIPT:", receipt);
    console.log(
      [
        "================= MANUAL RIDE BILL =================",
        `Pickup      : ${rideValidation.pickup}`,
        `Destination : ${rideValidation.dropoff}`,
        `Distance    : ${receipt.distance} km`,
        `Duration    : ${receipt.duration} min`,
        `Base Fare   : ${receipt.baseFare}`,
        `Distance x  : ${receipt.perUnitDistance} * ${receipt.distance}`,
        `Time x      : ${receipt.perUnitTime} * ${receipt.duration}`,
        `Zone        : ${receipt.zoneMultiplier}x${effectiveZone?.name ? ` (${effectiveZone.name})` : ""}`,
        `Surge       : ${receipt.surgeMultiplier}x${isSurgeApplied ? "" : " (no surge)"}`,
        `Tax Rate    : ${receipt.taxRate}%`,
        "---------------------------------------------------",
        `TOTAL       : ${receipt.total} SAR`,
        "===================================================",
      ].join("\n"),
    ); /* ===============================
       :eight: STATUS LOGS
    =============================== */

    const statusLogs = [
      { status: "scheduled", createdAt: now.toDate() },
      { status: "accepted", createdAt: now.toDate() },
    ]; /* ===============================
       :nine: CREATE MANUAL RIDE (SNAPSHOT)
    =============================== */

    const driverVehicle = await prisma.vehicles.findUnique({
      where: { driverId },
    });

    const rideDetail = await prisma.$transaction(async (tx) => {
      const createdRide = await tx.rides.create({
        data: {
          ...rideValidation, // :lock: FORCE SAFE VALUES

          duration,
          isManual: true,
          pickupH3, // :moneybag: FARE SNAPSHOT
          baseFare: pricing.baseFare,
          fare: finalFare, // :world_map: ZONE SNAPSHOT
          isZoneApplied: Boolean(effectiveZone),
          zoneId: effectiveZone?.id ?? null,
          zoneName: effectiveZone?.name ?? null,
          zoneMultiplier: effectiveZone?.multiplier ?? 1, // :fire: SURGE SNAPSHOT
          isSurgeApplied,
          surgeMultiplier: surgeMultiplier.toNumber(),
          surgeReason: isSurgeApplied ? (surge?.reason ?? "manual") : null,

          licensePlate: driverVehicle?.licensePlate,
          licensePlateLeft: driverVehicle.licensePlateLeft,
          licensePlateMiddle: driverVehicle.licensePlateMiddle,
          licensePlateNumber: driverVehicle.licensePlateNumber,
          licensePlateRight: driverVehicle.licensePlateRight,
          colorId: driverVehicle.colorId,
          modelId: driverVehicle.modelId,
          makeId: driverVehicle.make,

          ride_passengers: {
            create: ridePassengerValidation,
          },

          ride_status: {
            createMany: {
              data: statusLogs,
            },
          },
        },
        include: {
          ride_passengers: true,
          ride_status: true,
        },
      });

      await tx.driverSession.update({
        where: { driverId: BigInt(createdRide.driverId) },
        data: {
          availableSeats: String(createdRide.seats),
          status: "busy",
          currentRideType: createdRide.type,
        },
      });

      return createdRide;
    }); /* ===============================
       :keycap_ten: SMS NOTIFICATION
    =============================== */
    if (rideDetail) {
      const p = rideDetail.ride_passengers;

      await redis.hset(`${driverId}`, {
        status: "busy",
        currentRideType: rideDetail.type,
        available_seats: String(rideDetail.seats),
      });

      const message =
        `Hello ${p.firstName}, your ride has been created successfully!\n\n` +
        `Pickup: ${rideDetail.pickup}\n` +
        `Dropoff: ${rideDetail.dropoff}\n` +
        `Fare: ${rideDetail.fare} SAR\n` +
        `Distance: ${rideDetail.distance} km\n` +
        `Duration: ${rideDetail.duration} min\n` +
        (rideDetail.isSurgeApplied
          ? `Surge Applied: ${rideDetail.surgeMultiplier}x\n`
          : ``) +
        `\nThank you for choosing DroobTaxi.`;

      await moraGateway.sendSMS(`${p.countryCode}${p.phoneNumber}`, message);
    }

    return responseHandler.success(res, rideDetail, successCodes.RIDE_CREATED);
  } catch (error) {
    console.error("Manual Ride Error:", error);
    return handleZodErrors(res, error);
  }
};

const getManualRideEstimate = async (req, res) => {
  try {
    const { id: driverId } = req.user;
    const { ride, passenger } = req.body;
    const now = dayjs.utc();

    //   return responseHandler.success(
    //   res,
    //   ride,
    //   successCodes.RIDE_MANUAL_ESTIMATE,
    // );

    /* ===============================
       VALIDATE RIDE PAYLOAD
    =============================== */
    // const rideValidation = rideSchema.parse({
    //   ...ride,
    //   driverId,
    //   paymentMethod: "cash",
    //   type: "scheduled",
    //   scheduledBy: "driver",
    //   status: "accepted",
    //   acceptedAt: now,
    // });

    /* ===============================
       NORMALIZE DURATION
    =============================== */
    const parsedDuration = Number(ride.duration);
    const duration =
      Number.isFinite(parsedDuration) && parsedDuration >= 0
        ? parsedDuration
        : 1;

    /* ===============================
       VALIDATE PASSENGER
    =============================== */
    // const ridePassengerValidation = ridePassengerSchema.parse(passenger);

    /* ===============================
       DETECT ZONE
    =============================== */
    const [pickupZone, dropoffZone] = await Promise.all([
      detectZoneByH3(ride.pickupLat, ride.pickupLng, prisma),
      detectZoneByH3(ride.dropoffLat, ride.dropoffLng, prisma),
    ]);

    const effectiveZone = pickupZone || dropoffZone || null;

    /* ===============================
       DETECT SURGE
    =============================== */
    const pickupH3 = getH3Data(Number(ride.pickupLat), Number(ride.pickupLng));

    const surge = await getSurgeByH3(ride.pickupLat, ride.pickupLng);

    const surgeMultiplier = d2(surge?.multiplier ?? 1);
    const isSurgeApplied = surgeMultiplier.gt(1);

    /* ===============================
       PRICING
    =============================== */
    const pricing = await prisma.vehiclePricing.findFirst({
      where: { vehicleTypeId: ride.vehicleTypeId },
    });

    if (!pricing) {
      return responseHandler.error(res, errorCodes.VEHICLE_PRICING_NOT_FOUND);
    }

    const commission = await prisma.commission.findFirst();
    const taxRate = d2(commission?.taxRate || 0);

    /* ===============================
       CALCULATE FARE
    =============================== */
    let fare = d2(pricing.baseFare || 0)
      .plus(d2(pricing.perUnitDistance || 0).mul(ride.distance))
      .plus(d2(pricing.perUnitTime || 0).mul(duration));

    if (effectiveZone?.multiplier) {
      fare = fare.mul(d2(effectiveZone.multiplier));
    }

    fare = fare.mul(surgeMultiplier);

    if (taxRate.gt(0)) {
      fare = fare.plus(fare.mul(taxRate).div(100));
    }

    const finalFare = Number(fare.toDecimalPlaces(2));

    const receipt = {
      baseFare: Number(d2(pricing.baseFare || 0).toDecimalPlaces(2)),
      perUnitDistance: Number(
        d2(pricing.perUnitDistance || 0).toDecimalPlaces(2),
      ),
      perUnitTime: Number(d2(pricing.perUnitTime || 0).toDecimalPlaces(2)),
      distance: Number(d2(ride.distance || 0).toDecimalPlaces(2)),
      duration,
      zoneMultiplier: effectiveZone?.multiplier ?? 1,
      surgeMultiplier: surgeMultiplier.toNumber(),
      taxRate: taxRate.toNumber(),
      total: finalFare,
    };

    console.log("Manual Ride Estimate Receipt", receipt);

    return responseHandler.success(
      res,
      receipt,
      successCodes.RIDE_MANUAL_ESTIMATE,
    );
  } catch (error) {
    console.error("Manual Ride Estimate Error:", error);
    return handleZodErrors(res, error);
  }
};

const cancleRequestedRide = async (req, res) => {
  try {
    const { id: userId } = req.user; // authenticated user
    const { id } = req.params; // ride ID

    const existingRide = await prisma.rides.findUnique({
      where: { id: BigInt(id) },
    });

    if (!existingRide) {
      return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);
    }

    if (existingRide.userId !== BigInt(userId)) {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED); // or FORBIDDEN
    }

    if (existingRide.status !== "requested") {
      return responseHandler.error(res, errorCodes.INVALID_RIDE_STATE); // or INVALID_RIDE_STATE
    }

    // const now = new Date().toISOString(); // Single consistent timestamp
    const now = utcTime();

    const updatedRide = await prisma.rides.update({
      where: { id: BigInt(id) },
      data: {
        status: "cancelled",
        rideCancelledAt: now,
        cancelledBy: "user",
        ride_status: {
          create: { status: "cancelled", createdAt: now },
        },
      },
    });

    return responseHandler.success(
      res,
      updatedRide,
      successCodes.RIDE_STATUS_UPDATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const startRide = async (req, res) => {
  try {
    const driverId = BigInt(req.user.id);
    const rideId = BigInt(req.params.id);

    console.log("RideId : ", rideId);

    // Step 1: Validate ride using read-only view (lightweight & fast)
    const ride = await prisma.rides.findUnique({
      where: { id: rideId },
      select: {
        id: true,
        driverId: true,
        status: true,
        isManual: true,
      },
    });

    console.log("Ride Detail : ", ride);

    // Step 2: Ride not found
    if (!ride) {
      return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);
    }

    // Step 3: Driver mismatch
    if (ride.driverId !== driverId) {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    // Step 4: Invalid ride status
    if (ride.status !== "arrived" && !ride.isManual) {
      return responseHandler.error(res, errorCodes.INVALID_RIDE_STATE);
    }

    const now = utcTime();

    const [updatedRide] = await prisma.$transaction([
      prisma.rides.update({
        where: {
          id: rideId,
          status: ride.isManual ? "accepted" : "arrived", // optional guard
        },
        data: {
          status: "started",
          rideStartedAt: now,
        },
        select: {
          id: true,
          status: true,
          pickup: true,
          dropoff: true,
          cancelledBy: true,
          userId: true,
          driverId: true,
          isManual: true,
          driver: {
            select: {
              firstName: true,
              lastName: true,
              language: true,
            },
          },
          user: {
            select: {
              language: true,
            },
          },
        },
      }),
      prisma.rideStatusLogs.createMany({
        data: ride.isManual
          ? [
              {
                rideId,
                status: "started",
                createdAt: now,
              },
            ]
          : [
              {
                rideId,
                status: "arriving",
                createdAt: now,
              },
              {
                rideId,
                status: "arrived",
                createdAt: now,
              },
              {
                rideId,
                status: "started",
                createdAt: now,
              },
            ],
      }),
    ]);

    // Step 6: Emit socket update
    io.to(rideId.toString()).emit("ride:start", {
      rideId: rideId.toString(),
      status: updatedRide.status,
    });

    if (!ride.isManual) {
      // step 6.1: get fcm tokens

      console.log("before fcm : ", updatedRide.userId);

      let fcmToken = await getFcmToken(updatedRide.userId);

      // Step 7: Queue background FCM notification
      try {
        await notificationQueue.add(
          "fcm-ride-notification",
          {
            fcmToken,
            language: updatedRide.user.language,
            rideId: updatedRide.id,
            status: updatedRide.status,
            pickupLocation: updatedRide.pickup,
            dropLocation: updatedRide.dropoff,
            driverName: `${updatedRide.driver.firstName} ${updatedRide.driver.lastName}`,
            cancelledBy: updatedRide.cancelledBy,
          },
          {
            jobId: `rp-${updatedRide.id}-${Date.now()}`, // Unique job ID
          },
        );
      } catch (notifyErr) {
        console.warn("FCM queue error:", notifyErr.message);
      }
    }

    // Step 8: Respond
    return responseHandler.success(
      res,
      updatedRide,
      successCodes.RIDE_STATUS_UPDATED,
    );
  } catch (error) {
    console.error("startRide error:", error);
    return handleZodErrors(res, error);
  }
};

const driverArriving = async (req, res) => {
  try {
    const rideId = BigInt(req.params.id);
    const driverId = BigInt(req.user.id);

    // Step 1: Use view for fast, read-only ride validation
    const ride = await prisma.rides.findUnique({
      where: { id: rideId },
      select: {
        id: true,
        driverId: true,
        status: true,
        userId: true,
        type: true,
        isManual: true,
      },
    });

    if (!ride) {
      return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);
    }

    if (ride.driverId !== driverId) {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    if (ride.status !== "accepted") {
      return responseHandler.error(res, errorCodes.INVALID_RIDE_STATE);
    }

    const now = utcTime();

    // Step 2: Update main table & ride_status
    const updatedRide = await prisma.rides.update({
      where: { id: rideId },
      data: {
        status: "arriving",
        ride_status: {
          create: {
            status: "arriving",
            createdAt: now,
          },
        },
      },
      select: {
        id: true,
        userId: true,
        driverId: true,
        type: true,
        pickup: true,
        pickupLat: true,
        pickupLng: true,
        dropoff: true,
        dropoffLat: true,
        dropoffLng: true,
        polyline: true,
        fare: true,
        distance: true,
        seats: true,
        status: true,
        acceptedAt: true,
        createdAt: true,
        updatedAt: true,
        scheduledAt: true,
        scheduledBy: true,
        arrivedAt: true,
        rideStartedAt: true,
        rideEndedAt: true,
        rideCancelledAt: true,
        cancelledBy: true,
        isManual: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profileImg: true,
            rating: true,
            language: true,
            auth: {
              select: {
                countryCode: true,
                phoneNumber: true,
              },
            },
          },
        },
        driver: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profileImg: true,
            rating: true,
            auth: {
              select: {
                countryCode: true,
                phoneNumber: true,
              },
            },
          },
        },
        vehicle: {
          select: {
            licensePlate: true,
            licensePlateLeft: true,
            licensePlateMiddle: true,
            licensePlateNumber: true,
            licensePlateRight: true,
            year: true,
            company: {
              select: {
                translations: {
                  // where: { languageCode: userLang },
                  select: { name: true, languageCode: true },
                  // take: 1
                },
              },
            },
            model: {
              select: {
                translations: {
                  // where: { languageCode: userLang },
                  select: { name: true, languageCode: true },
                  // take: 1
                },
              },
            },
            color: {
              select: {
                translations: {
                  // where: { languageCode: userLang },
                  select: { name: true, languageCode: true },
                  // take: 1
                },
              },
            },
          },
        },
      },
    });

    const formattedRide = {
      ...updatedRide,
      vehicle: updatedRide.vehicle
        ? {
            make: updatedRide.vehicle.company?.translations || null,
            model: updatedRide.vehicle.model?.translations || null,
            color: updatedRide.vehicle.color?.translations || null,
            licensePlate: updatedRide.vehicle.licensePlate,
            licensePlateLeft: updatedRide.vehicle.licensePlateLeft,
            licensePlateMiddle: updatedRide.vehicle.licensePlateMiddle,
            licensePlateNumber: updatedRide.vehicle.licensePlateNumber,
            licensePlateRight: updatedRide.vehicle.licensePlateRight,
            year: updatedRide.vehicle.year,
          }
        : null,
    };

    // Step 3: Emit ride detail for scheduled rides
    if (formattedRide.type === "scheduled" && !ride.isManual) {
      io.to([
        formattedRide.userId.toString(),
        formattedRide.driverId.toString(),
      ]).emit("ride:detail", formattedRide);
    }

    // Step 4: Send real-time socket update
    // io.to(formattedRide.id.toString()).emit("ride:arriving", formattedRide);

    io.to(formattedRide.id.toString()).emit("ride:arriving", {
      rideId: formattedRide.id.toString(),
      status: formattedRide.status,
    });

    if (!ride.isManual) {
      // Step 5: Get FCM token from Redis or DB
      let fcmToken = await getFcmToken(updatedRide.userId); // use Redis for fast fetch if cached

      // Step 6: Enqueue background FCM notification
      try {
        await notificationQueue.add(
          "fcm-ride-notification",
          {
            fcmToken,
            language: updatedRide.user.language,
            rideId: updatedRide.id,
            status: updatedRide.status,
            pickupLocation: updatedRide.pickup,
            dropLocation: updatedRide.dropoff,
            driverName: `${updatedRide.driver.firstName} ${updatedRide.driver.lastName}`,
            cancelledBy: updatedRide.cancelledBy,
          },
          {
            jobId: `rp-${updatedRide.id}-${Date.now()}`, // Unique job ID
          },
        );
      } catch (notifyErr) {
        console.warn("FCM queue error:", notifyErr.message);
      }
    }

    // Step 7: Success response
    return responseHandler.success(
      res,
      updatedRide,
      successCodes.RIDE_STATUS_UPDATED,
    );
  } catch (error) {
    console.error("driverArriving error:", error);
    return handleZodErrors(res, error);
  }
};

const driverArrived = async (req, res) => {
  try {
    const driverId = BigInt(req.user.id);
    const rideId = BigInt(req.params.id);

    // Step 1: Use view to validate ride data quickly
    const ride = await prisma.rides.findUnique({
      where: { id: rideId },
      select: {
        id: true,
        driverId: true,
        userId: true,
        status: true,
        pickup: true,
        dropoff: true,
        type: true,
        isManual: true,
      },
    });

    if (!ride) {
      return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);
    }

    if (ride.driverId !== driverId) {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    if (ride.status !== "arriving") {
      return responseHandler.error(res, errorCodes.INVALID_RIDE_STATE);
    }

    const now = utcTime();

    // Step 2: Update main table + log ride status
    const updatedRide = await prisma.rides.update({
      where: { id: rideId },
      data: {
        status: "arrived",
        arrivedAt: now,
        ride_status: {
          create: {
            status: "arrived",
            createdAt: now,
          },
        },
      },
      select: {
        id: true,
        status: true,
        pickup: true,
        dropoff: true,
        driver: {
          select: {
            firstName: true,
            lastName: true,
            language: true,
          },
        },
        user: {
          select: {
            language: true,
          },
        },
        cancelledBy: true,
      },
    });

    // Step 3: Emit socket event
    io.to(rideId.toString()).emit("ride:arrived", {
      rideId: rideId.toString(),
      status: updatedRide.status,
    });

    if (!ride.isManual) {
      // Step 4: Send FCM notification
      try {
        const fcmToken = await getFcmToken(ride.userId);

        await notificationQueue.add(
          "fcm-ride-notification",
          {
            fcmToken,
            language: updatedRide.user.language,
            rideId: updatedRide.id,
            status: updatedRide.status,
            pickupLocation: updatedRide.pickup,
            dropLocation: updatedRide.dropoff,
            driverName: `${updatedRide.driver.firstName} ${updatedRide.driver.lastName}`,
            cancelledBy: updatedRide.cancelledBy,
          },
          {
            jobId: `rp-${updatedRide.id}-${Date.now()}`, // Unique job ID
          },
        );
      } catch (notifyErr) {
        console.warn("FCM queue error:", notifyErr.message);
      }
    }

    // Step 5: Return success
    return responseHandler.success(
      res,
      updatedRide,
      successCodes.RIDE_STATUS_UPDATED,
    );
  } catch (error) {
    console.error("driverArrived error:", error);
    return handleZodErrors(res, error);
  }
};

const cancelByUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { id: userId, authId } = req.user;
    const { note } = req.body;

    const existingRide = await prisma.rides.findUnique({
      where: { id: BigInt(id) },
    });

    if (!existingRide) {
      return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);
    }

    if (existingRide.userId !== BigInt(userId)) {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    if (["started", "completed"].includes(existingRide.status)) {
      return responseHandler.error(res, errorCodes.INVALID_RIDE_STATE);
    }

    // Get commission or fallback to default
    let commissionRate = await prisma.Commission.findFirst();
    const cancellationCharge = Number(commissionRate?.cancellationCharge ?? 6);
    const now = utcTime();

    console.log("cancellationCharge : ", cancellationCharge);

    // ✅ Begin Prisma Transaction
    const [wallet, updatedRide] = await prisma.$transaction(async (tx) => {
      // 1️⃣ Deduct cancellation charge from user wallet
      const wallet = await tx.wallets.update({
        where: { userId: BigInt(userId) },
        data: {
          balance: {
            decrement: cancellationCharge,
          },
        },
      });

      await tx.walletTransactions.create({
        data: {
          walletId: BigInt(wallet.id),
          rideId: BigInt(existingRide.id),
          amount: parseFloat(cancellationCharge),
          transactionType: "debit",
          source: "ride_cancellation_penalty",
          status: "completed",
        },
      });

      // 2️⃣ Suspend user if wallet balance is too low
      if (wallet.balance <= -20) {
        await tx.auth.update({
          where: { id: BigInt(authId) },
          data: { isSuspended: true },
        });
      }

      // 3️⃣ Update ride status to cancelled
      const updatedRide = await tx.rides.update({
        where: { id: BigInt(id) },
        data: {
          status: "cancelled",
          note,
          rideCancelledAt: now,
          cancelledBy: "user",
          cancellationCharge: cancellationCharge,
          ride_status: {
            create: { status: "cancelled", createdAt: now },
          },
        },
        select: {
          id: true,
          userId: true,
          driverId: true,
          pickup: true,
          dropoff: true,
          cancelledBy: true,
          seats: true,
          status: true,
          vehicle: { select: { id: true, maxRiders: true } },
          driver: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              language: true,
            },
          },
        },
      });

      return [wallet, updatedRide];
    });

    // 🔔 Notify driver via socket
    io.to(updatedRide.id.toString()).emit("ride:cancelled", {
      rideId: updatedRide.id.toString(),
      status: updatedRide.status,
      cancelledBy: "user",
    });

    // 🔔 FCM Notification
    try {
      const fcmToken = await getFcmToken(updatedRide.driverId);
      await notificationQueue.add(
        "fcm-ride-notification",
        {
          fcmToken,
          language: updatedRide.driver.language,
          rideId: updatedRide.id,
          status: updatedRide.status,
          pickupLocation: updatedRide.pickup,
          dropLocation: updatedRide.dropoff,
          driverName: `${updatedRide.driver.firstName} ${updatedRide.driver.lastName}`,
          cancelledBy: updatedRide.cancelledBy,
        },
        { jobId: `rp-${updatedRide.id}-${Date.now()}` },
      );

      const customerFcmToken = await getFcmToken(updatedRide.customerId);

      await notificationQueue.add(
        "fcm-ride-notification",
        {
          fcmToken: customerFcmToken,
          language: updatedRide.customer.language,
          title: {
            en: "Cancellation Fee Applied",
            ar: "تم تطبيق رسوم الإلغاء",
          },
          body: {
            en: `A cancellation fee of ${commissionRate?.cancellationCharge ?? 6} SAR has been deducted from your wallet. Please top up your wallet to continue using Droob services.`,
            ar: `تم خصم رسوم إلغاء بقيمة ${commissionRate?.cancellationCharge ?? 6} ريال سعودي من محفظتك. يرجى إعادة شحن المحفظة لمتابعة استخدام خدمات دروب.`,
          },
          customerId: updatedRide.customerId,
          feeAmount: cancellationFee,
          currentBalance: updatedRide.customer.walletBalance,
          requiresTopUp: updatedRide.customer.walletBalance < 0,
        },
        { jobId: `wallet-${updatedRide.id}-${Date.now()}` },
      );
    } catch (notifyErr) {
      console.warn("FCM queue error:", notifyErr.message);
    }

    // ✅ Update Redis and driver session after transaction
    const currentAvailableSeats = await redis.hget(
      `${updatedRide.driverId}`,
      "available_seats",
    );
    const availableSeats = currentAvailableSeats
      ? parseInt(currentAvailableSeats)
      : 0;
    const rideSeats = parseInt(updatedRide.seats);
    const maxRiders = parseInt(updatedRide.vehicle.maxRiders);
    let newAvailableSeats = Math.min(availableSeats + rideSeats, maxRiders);

    await redis.hset(`${updatedRide.driverId.toString()}`, {
      status: "available",
      currentRideType: "",
      available_seats: newAvailableSeats.toString(),
    });

    await prisma.driverSession.updateMany({
      where: { driverId: BigInt(updatedRide.driverId), status: "busy" },
      data: {
        availableSeats: newAvailableSeats.toString(),
        status: "available",
        currentRideType: "",
      },
    });

    console.log(
      `✅ Updated available seats for driver ${updatedRide.driverId}: ${newAvailableSeats}`,
    );

    return responseHandler.success(
      res,
      updatedRide,
      successCodes.RIDE_STATUS_UPDATED,
    );
  } catch (error) {
    console.error("❌ Cancel Ride Error:", error);
    return handleZodErrors(res, error);
  }
};

const cancelByDriver = async (req, res) => {
  try {
    const { id } = req.params;
    const { id: driverId, authId } = req.user;
    const { note } = req.body;
    const userLang = res.locals.lang || "en";

    // Step 1️⃣: Validate ride
    const existingRide = await prisma.rides.findUnique({
      where: { id: BigInt(id) },
      select: { driverId: true, status: true },
    });

    if (!existingRide) {
      return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);
    }

    if (existingRide.driverId !== BigInt(driverId)) {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    if (["started", "ended", "completed"].includes(existingRide.status)) {
      return responseHandler.error(res, errorCodes.INVALID_RIDE_STATE);
    }

    const now = dayjs().utc().toDate();
    const thirtyDaysAgo = dayjs().utc().subtract(30, "days").toDate();

    // Step 2️⃣: Transaction — ensure atomic DB updates
    const [updatedRide, cancellationCount] = await prisma.$transaction(
      async (tx) => {
        // 2.1 Cancel the ride
        const updatedRide = await tx.rides.update({
          where: { id: BigInt(id) },
          data: {
            status: "cancelled",
            cancelledBy: "driver",
            note,
            rideCancelledAt: now,
            ride_status: {
              create: { status: "cancelled", createdAt: now },
            },
          },
          select: {
            id: true,
            userId: true,
            driverId: true,
            pickup: true,
            dropoff: true,
            cancelledBy: true,
            seats: true,
            status: true,
            vehicle: { select: { id: true, maxRiders: true } },
            driver: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                auth: { select: { countryCode: true, phoneNumber: true } },
              },
            },
            user: { select: { language: true } },
          },
        });

        // 2.2 Count recent cancellations (past 30 days)
        const cancellationCount = await tx.rides.findMany({
          where: {
            driverId: BigInt(driverId),
            cancelledBy: "driver",
            rideCancelledAt: { gte: thirtyDaysAgo },
          },
        });

        // 2.3 Suspend driver if ≥3 cancellations
        if (cancellationCount.length >= 3) {
          await tx.auth.update({
            where: { id: BigInt(authId) },
            data: { isSuspended: true },
          });

          // Optional: Log the violation
          await tx.driverViolations.create({
            data: {
              driverId: BigInt(driverId),
              reason: "3 or more ride cancellations within 30 days",
              createdAt: now,
            },
          });

          await tx.driverSession.deleteMany({
            where: { driverId: BigInt(driverId) },
          });

          // Warning message
          const smsMessage =
            userLang === "ar"
              ? `عزيزي ${updatedRide.driver.firstName}، تم تعليق حسابك بسبب إلغاء 3 رحلات خلال 30 يومًا. يرجى التواصل مع الدعم.`
              : `Dear ${updatedRide.driver.firstName}, your account is suspended for 3 cancels in 30 days. Contact support.`;

          console.log(
            "smsMessage : ",
            `${updatedRide.driver.auth.countryCode}${updatedRide.driver.auth.phoneNumber}`,
            smsMessage,
          );

          // Send SMS
          await moraGateway.sendSMS(
            `${updatedRide.driver?.auth?.countryCode}${updatedRide.driver?.auth?.phoneNumber}`,
            smsMessage,
          );
        }

        return [updatedRide, cancellationCount];
      },
    );

    // Step 3️⃣: Post-transaction tasks (non-blocking, outside DB)
    io.to(updatedRide.id.toString()).emit("ride:cancelled", {
      rideId: updatedRide.id.toString(),
      status: updatedRide.status,
      cancelledBy: "driver",
    });

    // 🔔 Notify passenger
    try {
      const fcmToken = await getFcmToken(updatedRide.userId);
      await notificationQueue.add(
        "fcm-ride-notification",
        {
          fcmToken,
          language: updatedRide.user.language,
          rideId: updatedRide.id,
          status: updatedRide.status,
          pickupLocation: updatedRide.pickup,
          dropLocation: updatedRide.dropoff,
          driverName: `${updatedRide.driver.firstName} ${updatedRide.driver.lastName}`,
          cancelledBy: updatedRide.cancelledBy,
        },
        { jobId: `rp-${updatedRide.id}-${Date.now()}` },
      );
    } catch (notifyErr) {
      console.warn("⚠️ Passenger FCM error:", notifyErr.message);
    }

    // ✅ Update Redis and driver session availability
    const currentAvailableSeats = await redis.hget(
      `${updatedRide.driverId}`,
      "available_seats",
    );
    const availableSeats = currentAvailableSeats
      ? parseInt(currentAvailableSeats)
      : 0;
    const rideSeats = parseInt(updatedRide.seats);
    const maxRiders = parseInt(updatedRide.vehicle.maxRiders);
    const newAvailableSeats = Math.min(availableSeats + rideSeats, maxRiders);

    await redis.hset(`${updatedRide.driverId}`, {
      status: "available",
      currentRideType: "",
      available_seats: newAvailableSeats.toString(),
    });

    await prisma.driverSession.updateMany({
      where: { driverId: BigInt(updatedRide.driverId), status: "busy" },
      data: {
        availableSeats: newAvailableSeats.toString(),
        status: "available",
        currentRideType: "",
      },
    });

    console.log(
      `✅ Updated available seats for driver ${updatedRide.driverId}: ${newAvailableSeats}`,
    );

    // Step 4️⃣: Notify driver if suspended
    // if (cancellationCount >= 3) {
    //   try {
    //     const driverFcm = await getFcmToken(driverId);
    //     await notificationQueue.add("fcm-system-notification", {
    //       fcmToken: driverFcm,
    //       title: "Account Suspended",
    //       message:
    //         "Your account has been temporarily suspended due to repeated trip cancellations. Please contact support for reactivation.",
    //     });
    //   } catch (fcmErr) {
    //     console.warn("⚠️ Suspension FCM error:", fcmErr.message);
    //   }
    // }

    return responseHandler.success(
      res,
      updatedRide,
      successCodes.RIDE_STATUS_UPDATED,
    );
  } catch (error) {
    console.error("❌ Cancel Ride Error:", error);
    return handleZodErrors(res, error);
  }
};

function getCommissionRate({
  rideType,
  isZoneRide,
  isSurgeRide,
  commissionMaster,
  zoneCommission,
}) {
  const normalCommission = Number(commissionMaster[rideType] || 0);
  const normalPeakCommission = Number(
    commissionMaster.normalPeakCommision || 0,
  );
  const specialPeakCommission = Number(
    commissionMaster.specialPeakCommision || 0,
  );

  if (isZoneRide) {
    const zoneRate = Number(zoneCommission || 0);
    if (isSurgeRide) {
      return Math.max(zoneRate, specialPeakCommission);
    }
    return zoneRate;
  }

  if (isSurgeRide) {
    return Math.max(normalCommission, normalPeakCommission);
  }

  return normalCommission;
}

// const endRide = async (req, res) => {
//   try {
//     const driverId = BigInt(req.user.id);
//     const rideId = BigInt(req.params.id);
//     const now = dayjs.utc();

//     /* =====================================================
//        1️⃣ FETCH RIDE
//     ===================================================== */
//     const ride = await prisma.rides.findUnique({
//       where: { id: rideId },
//       include: {
//         vehicleType: { include: { VehiclePricing: true } },
//         zone: true
//       }
//     });

//     if (!ride)
//       return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);
//     if (ride.driverId !== driverId)
//       return responseHandler.error(res, errorCodes.UNAUTHORIZED);
//     if (ride.status !== "started")
//       return responseHandler.error(res, errorCodes.INVALID_RIDE_STATE);

//     /* =====================================================
//        2️⃣ FLAGS
//     ===================================================== */
//     const isZoneRide = ride.isZoneApplied === true;
//     const isSurgeRide = ride.isSurgeApplied === true;

//     const zoneMultiplier = Number(ride.zoneMultiplier || 1);
//     const surgeMultiplier = Number(ride.surgeMultiplier || 1);

//     /* =====================================================
//        3️⃣ COMMISSION + TAX
//     ===================================================== */
//     const commissionMaster =
//       (await prisma.commission.findFirst()) ?? {
//         standard: 0,
//         scheduled: 0,
//         sharing: 0,
//         manual: 0,
//         normalPeakCommision: 0,
//         specialPeakCommision: 0,
//         taxRate: 0
//       };

//     const taxRate = Number(commissionMaster.taxRate || 0);

//     /* =====================================================
//        4️⃣ TOPUP CHECK
//     ===================================================== */
//     const activeTopUp = await prisma.userTopUp.findFirst({
//       where: {
//         userId: driverId,
//         planStatus: "active",
//         OR: [{ endDate: null }, { endDate: { gte: now.toISOString() } }]
//       }
//     });

//     const isTopupApplicable =
//       !!activeTopUp &&
//       ride.serviceType === "ride" &&
//       (
//         (activeTopUp.planType === "normal" && !isZoneRide) ||
//         (activeTopUp.planType === "special" && isZoneRide)
//       ) &&
//       activeTopUp.usedRideCount < activeTopUp.rideCount;

//     /* =====================================================
//        5️⃣ WAITING CHARGES (NUMBER ONLY)
//     ===================================================== */
//     let waitingChargesNum = 0;

//     if (ride.arrivedAt && ride.rideStartedAt) {
//       const waitSeconds = dayjs(ride.rideStartedAt).diff(
//         dayjs(ride.arrivedAt),
//         "second"
//       );

//       if (waitSeconds > ALLOWED_WAITING_TIME) {
//         const extra = waitSeconds - ALLOWED_WAITING_TIME;
//         const rate = Number(
//           ride.vehicleType.VehiclePricing.waitingCharge || 0
//         );

//         waitingChargesNum =
//           ride.vehicleType.VehiclePricing.waitingUnit === "min"
//             ? (extra / 60) * rate
//             : extra * rate;
//       }
//     }

//     /* =====================================================
//        6️⃣ TAX EXTRACTION (TAX-INCLUSIVE)
//     ===================================================== */
//     const estimateFare = Number(ride.fare || 0);

//     const taxAmountNum =
//       taxRate > 0
//         ? (estimateFare * taxRate) / (100 + taxRate)
//         : 0;

//     const fareWithoutTax = estimateFare - taxAmountNum;

//     /* =====================================================
//        7️⃣ BASE FARE (REVERSED)
//     ===================================================== */
//     let reverseMultiplier = 1;

//     if (isZoneRide && zoneMultiplier > 1)
//       reverseMultiplier *= zoneMultiplier;
//     if (isSurgeRide && surgeMultiplier > 1)
//       reverseMultiplier *= surgeMultiplier;

//     if (!Number.isFinite(reverseMultiplier) || reverseMultiplier <= 0) {
//       reverseMultiplier = 1;
//     }

//     const grossFareNum = fareWithoutTax / reverseMultiplier;

//     /* =====================================================
//        8️⃣ BREAKUPS (ZERO-DIFF GUARANTEE)
//     ===================================================== */
//     let zoneAmountNum = 0;

//     if (isZoneRide && zoneMultiplier > 1) {
//       zoneAmountNum = grossFareNum * (zoneMultiplier - 1);
//     }

//     const surgeChargesNum =
//       fareWithoutTax - (grossFareNum + zoneAmountNum);

//     /* =====================================================
//        9️⃣ DISCOUNT & TOTAL
//     ===================================================== */
//     let discountNum = 0;

//     if (ride.discountCode) {
//       if (ride.discountType === "percentage") {
//         discountNum =
//           (estimateFare * Number(ride.discountValue || 0)) / 100;
//       } else if (ride.discountType === "flat") {
//         discountNum = Number(ride.discountValue || 0);
//       }

//       if (ride.maxDiscount) {
//         discountNum = Math.min(
//           discountNum,
//           Number(ride.maxDiscount)
//         );
//       }

//       discountNum = Math.min(discountNum, estimateFare);
//     }

//     const totalFareNum = Math.max(
//       0,
//       estimateFare - discountNum + waitingChargesNum
//     );

//     /* =====================================================
//        🔟 COMMISSION
//     ===================================================== */
//     let commissionRate = 0;
//     let commissionFromTopup = false;

//     if (isTopupApplicable) {
//       commissionFromTopup = true;
//     } else {
//       commissionRate = getCommissionRate({
//         rideType: ride.type,
//         isZoneRide,
//         isSurgeRide,
//         commissionMaster,
//         zoneCommission: ride.zone?.commission
//       });
//     }

//     const platformCommissionNum =
//       (totalFareNum * commissionRate) / 100;

//     const driverEarningsNum =
//       totalFareNum - platformCommissionNum;

//     /* =====================================================
//        🔟 TRANSACTION
//     ===================================================== */
//     const result = await prisma.$transaction(async (tx) => {
//       if (isTopupApplicable) {
//         const updated = await tx.userTopUp.update({
//           where: { id: activeTopUp.id },
//           data: { usedRideCount: { increment: 1 } }
//         });

//         if (updated.usedRideCount >= updated.rideCount) {
//           await tx.userTopUp.update({
//             where: { id: activeTopUp.id },
//             data: { planStatus: "expired" }
//           });
//         }
//       }

//       const rideDetail = await tx.rides.update({
//         where: { id: rideId },
//         data: {
//           status: "ended",
//           rideEndedAt: now.toDate(),
//           ride_status: { create: { status: "ended" } },
//           ride_payment: {
//             create: {
//               baseFare: d2(grossFareNum),
//               grossFare: d2(grossFareNum),
//               zoneAmount: d2(zoneAmountNum),
//               surgeCharges: d2(surgeChargesNum),
//               waitingCharges: d2(waitingChargesNum),
//               taxRate,
//               taxAmount: d2(taxAmountNum),
//               discountAmount: d2(discountNum),
//               totalFare: d2(totalFareNum),
//               userPaidFare: d2(totalFareNum),
//               platformCommissionRate: commissionRate,
//               platformCommission: d2(platformCommissionNum),
//               driverEarnings: d2(driverEarningsNum),
//               paymentMethod: ride.paymentMethod,
//               status: "pending",
//               commisionFromTopup: commissionFromTopup,
//               zoneMultiplier,
//               surgeMultiplier
//             }
//           }
//         },
//         include: { ride_payment: true, vehicle: true }
//       });

//       // ✅ SECOND: calculate duration using real dates
//       const rideDurationInMinutes = Math.max(
//         0,
//         dayjs(rideDetail.rideEndedAt).diff(
//           dayjs(rideDetail.rideStartedAt),
//           "minute" // use singular
//         )
//       );

//       // ✅ THIRD: persist duration
//       await tx.rides.update({
//         where: { id: rideId },
//         data: { duration: rideDurationInMinutes }
//       });

//           // Update driver session inside transaction (so DB state is consistent)
//       const currentSession = await tx.driverSession.findUnique({
//         where: { driverId: BigInt(driverId) }
//       });

//       const rideSeats = parseInt(rideDetail.seats);
//       const maxRiders = parseInt(rideDetail.vehicle.maxRiders);
//       const currentAvailableSeats = currentSession ? parseInt(currentSession.availableSeats || '0') : 0;
//       const newAvailableSeats = Math.min(currentAvailableSeats + rideSeats, maxRiders);

//       await tx.driverSession.update({
//         where: { driverId: BigInt(driverId) },
//         data: { availableSeats: newAvailableSeats.toString(), status: "available", currentRideType: "" }
//       });

//       // store transaction result to use after commit
//       txResult = txResult || {};
//       txResult.rideDetail = rideDetail;
//       txResult.newAvailableSeats = newAvailableSeats;

//       return rideDetail;

//     });

//     const rideDetail = txResult.rideDetail;
//     const updatedTopup = txResult.updatedTopup;
//     const newAvailableSeats = txResult.newAvailableSeats;

//     io.to(result.id.toString()).emit("ride:end", {
//       rideId: result.id,
//       status: "ended"
//     });

//     return responseHandler.success(
//       res,
//       result,
//       successCodes.RIDE_COMPLETED
//     );
//   } catch (error) {
//     console.error("End Ride Error:", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };

//************************************************ DAMAN  NEW END RIDE CODE ****************************************/

// const endRide = async (req, res) => {
//   try {
//     const driverId = BigInt(req.user.id);
//     const rideId = BigInt(req.params.id);
//     const now = dayjs.utc();

//     /* =====================================================
//        1️⃣ FETCH RIDE
//     ===================================================== */
//     const ride = await prisma.rides.findUnique({
//       where: { id: rideId },
//       include: {
//         vehicleType: { include: { VehiclePricing: true } },
//         zone: true,
//         vehicle: true,
//         user: true,
//         driver: true,
//       },
//     });

//     if (!ride) return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);
//     if (ride.driverId !== driverId)
//       return responseHandler.error(res, errorCodes.UNAUTHORIZED);
//     if (ride.status !== "started")
//       return responseHandler.error(res, errorCodes.INVALID_RIDE_STATE);

//     /* =====================================================
//        2️⃣ FLAGS
//     ===================================================== */
//     const isZoneRide = ride.isZoneApplied === true;
//     const isSurgeRide = ride.isSurgeApplied === true;

//     const zoneMultiplier = Number(ride.zoneMultiplier || 1);
//     const surgeMultiplier = Number(ride.surgeMultiplier || 1);

//     /* =====================================================
//        3️⃣ COMMISSION + TAX
//     ===================================================== */
//     const commissionMaster = (await prisma.commission.findFirst()) ?? {
//       standard: 0,
//       scheduled: 0,
//       sharing: 0,
//       manual: 0,
//       normalPeakCommision: 0,
//       specialPeakCommision: 0,
//       taxRate: 0,
//     };

//     const taxRate = Number(commissionMaster.taxRate || 0);

//     /* =====================================================
//    🎁 GIFT CHECK
// ===================================================== */

//     let activeGift = await prisma.captainGiftPackage.findFirst({
//       where: {
//         captainId: driverId,
//         isActive: true,
//         remainingRides: { gt: 0 },
//         planType: isZoneRide ? "special" : "normal",
//         OR: [{ expiryDate: null }, { expiryDate: { gte: now.toDate() } }],
//       },
//       orderBy: { expiryDate: "asc" },
//     });

//     const isGiftApplicable = !!activeGift && ride.serviceType === "ride";

//     /* =====================================================
//        4️⃣ TOPUP CHECK
//     ===================================================== */
//     const activeTopUp = await prisma.userTopUp.findFirst({
//       where: {
//         userId: driverId,
//         planStatus: "active",
//         planType: isZoneRide ? "special" : "normal",
//         OR: [{ endDate: null }, { endDate: { gte: now.toISOString() } }],
//       },
//     });

//     const isTopupApplicable =
//       !isGiftApplicable &&
//       !!activeTopUp &&
//       ride.serviceType === "ride" &&
//       activeTopUp.usedRideCount < activeTopUp.rideCount;

//     /* =====================================================
//        5️⃣ WAITING CHARGES
//     ===================================================== */
//     let waitingChargesNum = 0;

//     if (ride.arrivedAt && ride.rideStartedAt) {
//       const waitSeconds = dayjs(ride.rideStartedAt).diff(
//         dayjs(ride.arrivedAt),
//         "second",
//       );

//       if (waitSeconds > ALLOWED_WAITING_TIME) {
//         const extra = waitSeconds - ALLOWED_WAITING_TIME;
//         const rate = Number(ride.vehicleType.VehiclePricing.waitingCharge || 0);

//         waitingChargesNum =
//           ride.vehicleType.VehiclePricing.waitingUnit === "min"
//             ? (extra / 60) * rate
//             : extra * rate;
//       }
//     }

//     /* =====================================================
//        6️⃣ TAX EXTRACTION (TAX-INCLUSIVE)
//     ===================================================== */
//     const estimateFare = Number(ride.fare || 0);

//     const taxAmountNum =
//       taxRate > 0 ? (estimateFare * taxRate) / (100 + taxRate) : 0;

//     const fareWithoutTax = estimateFare - taxAmountNum;

//     /* =====================================================
//        7️⃣ BASE FARE (REVERSE MULTIPLIERS)
//     ===================================================== */
//     let reverseMultiplier = 1;

//     if (isZoneRide && zoneMultiplier > 1) reverseMultiplier *= zoneMultiplier;
//     if (isSurgeRide && surgeMultiplier > 1)
//       reverseMultiplier *= surgeMultiplier;

//     if (!Number.isFinite(reverseMultiplier) || reverseMultiplier <= 0)
//       reverseMultiplier = 1;

//     const grossFareNum = fareWithoutTax / reverseMultiplier;

//     /* =====================================================
//        8️⃣ ZONE & SURGE BREAKUP
//     ===================================================== */
//     let zoneAmountNum = 0;

//     if (isZoneRide && zoneMultiplier > 1) {
//       zoneAmountNum = grossFareNum * (zoneMultiplier - 1);
//     }

//     const surgeChargesNum = fareWithoutTax - (grossFareNum + zoneAmountNum);

//     /* =====================================================
//        9️⃣ DISCOUNT & TOTAL
//     ===================================================== */
//     let discountNum = 0;

//     if (ride.discountCode) {
//       if (ride.discountType === "percentage") {
//         discountNum = (estimateFare * Number(ride.discountValue || 0)) / 100;
//       } else if (ride.discountType === "flat") {
//         discountNum = Number(ride.discountValue || 0);
//       }

//       if (ride.maxDiscount) {
//         discountNum = Math.min(discountNum, Number(ride.maxDiscount));
//       }

//       discountNum = Math.min(discountNum, estimateFare);
//     }

//     const totalFareNum = Math.max(
//       0,
//       estimateFare - discountNum + waitingChargesNum,
//     );

//     /* =====================================================
//        🔟 COMMISSION
//     ===================================================== */
//     let commissionRate = 0;
//     let commissionFromTopup = false;

//     if (isGiftApplicable || isTopupApplicable) {
//       commissionFromTopup = true;
//     } else {
//       commissionRate = getCommissionRate({
//         rideType: ride.type,
//         isZoneRide,
//         isSurgeRide,
//         commissionMaster,
//         zoneCommission: ride.zone?.commission,
//       });
//     }

//     const platformCommissionNum = (totalFareNum * commissionRate) / 100;

//     const driverEarningsNum = totalFareNum - platformCommissionNum;

//     /* =====================================================
//        🔟 TRANSACTION (DB = SOURCE OF TRUTH)
//     ===================================================== */
//     let txResult = {};
//     let updatedTopup;

//     const result = await prisma.$transaction(async (tx) => {
//       /* ---------- GIFT UPDATE ---------- */
//       if (isGiftApplicable) {
//         const updatedGift = await tx.captainGiftPackage.update({
//           where: { id: activeGift.id },
//           data: { remainingRides: { decrement: 1 } },
//         });

//         if (updatedGift.remainingRides <= 0) {
//           await tx.captainGiftPackage.update({
//             where: { id: activeGift.id },
//             data: { isActive: false },
//           });
//         }
//       }

//       // ▶️ TOPUP UPDATE
//       if (isTopupApplicable) {
//         updatedTopup = await tx.userTopUp.update({
//           where: { id: activeTopUp.id },
//           data: { usedRideCount: { increment: 1 } },
//         });

//         if (updatedTopup.usedRideCount >= updatedTopup.rideCount) {
//           await tx.userTopUp.update({
//             where: { id: activeTopUp.id },
//             data: { planStatus: "expired", isActive: false },
//           });
//         }
//       }

//       // ▶️ END RIDE + PAYMENT
//       const rideDetail = await tx.rides.update({
//         where: { id: rideId },
//         data: {
//           status: "ended",
//           rideEndedAt: now.toDate(),
//           ride_status: { create: { status: "ended" } },
//           ride_payment: {
//             create: {
//               baseFare: d2(grossFareNum),
//               grossFare: d2(grossFareNum),
//               zoneAmount: d2(zoneAmountNum),
//               surgeCharges: d2(surgeChargesNum),
//               waitingCharges: d2(waitingChargesNum),
//               taxRate,
//               taxAmount: d2(taxAmountNum),
//               discountAmount: d2(discountNum),
//               totalFare: d2(totalFareNum),
//               userPaidFare: d2(totalFareNum),
//               platformCommissionRate: commissionRate,
//               platformCommission: d2(platformCommissionNum),
//               driverEarnings: d2(driverEarningsNum),
//               paymentMethod: ride.paymentMethod,
//               status: "pending",
//               commisionFromTopup: commissionFromTopup,
//               zoneMultiplier,
//               surgeMultiplier,
//             },
//           },
//         },
//         include: {
//           ride_payment: true,
//           vehicle: true,
//           user: true,
//           driver: true,
//         },
//       });

//       // ▶️ DURATION
//       const duration = Math.max(
//         0,
//         dayjs(rideDetail.rideEndedAt).diff(
//           dayjs(rideDetail.rideStartedAt),
//           "minute",
//         ),
//       );

//       await tx.rides.update({
//         where: { id: rideId },
//         data: { duration },
//       });

//       // ▶️ DRIVER SESSION (SEATS CALCULATED ONCE)
//       const session = await tx.driverSession.findUnique({
//         where: { driverId },
//       });

//       const newAvailableSeats = Math.min(
//         Number(session?.availableSeats || 0) + Number(rideDetail.seats),
//         Number(rideDetail.vehicle.maxRiders),
//       );

//       await tx.driverSession.update({
//         where: { driverId },
//         data: {
//           availableSeats: newAvailableSeats.toString(),
//           status: "available",
//           currentRideType: "",
//         },
//       });

//       txResult.rideDetail = rideDetail;
//       txResult.newAvailableSeats = newAvailableSeats;
//       txResult.updatedTopup = updatedTopup;

//       return rideDetail;
//     });

//     /* =====================================================
//        🔔 SOCKET (AFTER COMMIT)
//     ===================================================== */
//     io.to(result.id.toString()).emit("ride:end", {
//       rideId: result.id,
//       status: "ended",
//     });

//     io.to(result.id.toString()).emit("ride:payment:waiting", {
//       rideId: result.id.toString(),
//       PaymentStatus: result.ride_payment.status,
//       grossFare: result.ride_payment.grossFare,
//       userPaidFare: result.ride_payment.totalFare,
//     });

//     if (txResult.updatedTopup) {
//       // emit after commit
//       io.to(driverId.toString()).emit("plan:usage", {
//         ...txResult.updatedTopup,
//       });
//     }

//     /* =====================================================
//        🔔 USER NOTIFICATION (NON-MANUAL RIDES)
//     ===================================================== */
//     if (!ride.isManual) {
//       try {
//         const userFcmToken = await getFcmToken(txResult.rideDetail.userId);

//         await notificationQueue.add(
//           "fcm-ride-notification",
//           {
//             fcmToken: userFcmToken,
//             language: txResult.rideDetail.user?.language || "en",
//             rideId: txResult.rideDetail.id,
//             status: txResult.rideDetail.status,
//             pickupLocation: txResult.rideDetail.pickup,
//             dropLocation: txResult.rideDetail.dropoff,
//             driverName: `${txResult.rideDetail.driver.firstName} ${txResult.rideDetail.driver.lastName}`,
//             cancelledBy: txResult.rideDetail.cancelledBy,
//           },
//           { jobId: `ride-end-${txResult.rideDetail.id}-${Date.now()}` },
//         );
//       } catch (err) {
//         console.warn("FCM queue error:", err.message);
//       }
//     }

//     /* =====================================================
//        🔁 REDIS SYNC (MIRROR DB ONLY)
//     ===================================================== */
//     try {
//       await redis.hset(driverId.toString(), {
//         status: "available",
//         currentRideType: "",
//         available_seats: txResult.newAvailableSeats.toString(),
//       });
//     } catch (redisErr) {
//       console.error("Redis update failed:", redisErr.message);
//     }

//     return responseHandler.success(res, result, successCodes.RIDE_COMPLETED);
//   } catch (error) {
//     console.error("End Ride Error:", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };

//************************************************  END RIDE CODE ****************************************/

const endRide = async (req, res) => {
  try {
    const driverId = BigInt(req.user.id);
    const rideId = BigInt(req.params.id);
    const now = dayjs.utc();

    /* =====================================================
        1️⃣ FETCH RIDE
      ===================================================== */
    const ride = await prisma.rides.findUnique({
      where: { id: rideId },
      include: {
        vehicleType: { include: { VehiclePricing: true } },
        zone: true,
        vehicle: true,
        user: true,
        driver: true,
      },
    });

    if (!ride) return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);
    if (ride.driverId !== driverId)
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    if (ride.status !== "started")
      return responseHandler.error(res, errorCodes.INVALID_RIDE_STATE);

    /* =====================================================
        2️⃣ FLAGS
      ===================================================== */
    const isZoneRide = ride.isZoneApplied === true;
    const isSurgeRide = ride.isSurgeApplied === true;

    const zoneMultiplier = Number(ride.zoneMultiplier || 1);
    const surgeMultiplier = Number(ride.surgeMultiplier || 1);

    /* =====================================================
        3️⃣ COMMISSION + TAX
      ===================================================== */
    const commissionMaster = (await prisma.commission.findFirst()) ?? {
      standard: 0,
      scheduled: 0,
      sharing: 0,
      manual: 0,
      normalPeakCommision: 0,
      specialPeakCommision: 0,
      taxRate: 0,
    };

    const taxRate = Number(commissionMaster.taxRate || 0);

    /* =====================================================
   🎯 DRIVER RIDE CONSUMPTION RESOLVER
===================================================== */

    const ridePlanType = isZoneRide ? "special" : "normal";

    let rideConsumption = {
      source: "commission",
      gift: null,
      topup: null,
    };

    // ✅ CHECK GIFT FIRST
    const activeGift = await prisma.captainGiftPackage.findFirst({
      where: {
        captainId: driverId,
        isActive: true,
        remainingRides: { gt: 0 },
        planType: ridePlanType,
        OR: [{ expiryDate: null }, { expiryDate: { gte: now.toDate() } }],
      },
      orderBy: { expiryDate: "asc" },
    });

    if (activeGift) {
      rideConsumption.source = "gift";
      rideConsumption.gift = activeGift;
    } else {
      const activeTopUp = await prisma.userTopUp.findFirst({
        where: {
          userId: driverId,
          planStatus: "active",
          planType: ridePlanType,
          OR: [{ endDate: null }, { endDate: { gte: now.toDate() } }],
        },
      });

      if (activeTopUp && activeTopUp.usedRideCount < activeTopUp.rideCount) {
        rideConsumption.source = "topup";
        rideConsumption.topup = activeTopUp;
      }
    }

    /* =====================================================
        5️⃣ WAITING CHARGES
      ===================================================== */
    let waitingChargesNum = 0;

    if (ride.arrivedAt && ride.rideStartedAt) {
      const waitSeconds = dayjs(ride.rideStartedAt).diff(
        dayjs(ride.arrivedAt),
        "second",
      );

      if (waitSeconds > ALLOWED_WAITING_TIME) {
        const extra = waitSeconds - ALLOWED_WAITING_TIME;
        const rate = Number(ride.vehicleType.VehiclePricing.waitingCharge || 0);

        waitingChargesNum =
          ride.vehicleType.VehiclePricing.waitingUnit === "min"
            ? (extra / 60) * rate
            : extra * rate;
      }
    }

    /* =====================================================
        6️⃣ TAX EXTRACTION (TAX-INCLUSIVE)
      ===================================================== */
    const estimateFare = Number(ride.fare || 0);

    const taxAmountNum =
      taxRate > 0 ? (estimateFare * taxRate) / (100 + taxRate) : 0;

    const fareWithoutTax = estimateFare - taxAmountNum;

    /* =====================================================
        7️⃣ BASE FARE (REVERSE MULTIPLIERS)
      ===================================================== */
    let reverseMultiplier = 1;

    if (isZoneRide && zoneMultiplier > 1) reverseMultiplier *= zoneMultiplier;
    if (isSurgeRide && surgeMultiplier > 1)
      reverseMultiplier *= surgeMultiplier;

    if (!Number.isFinite(reverseMultiplier) || reverseMultiplier <= 0)
      reverseMultiplier = 1;

    const grossFareNum = fareWithoutTax / reverseMultiplier;

    /* =====================================================
        8️⃣ ZONE & SURGE BREAKUP
      ===================================================== */
    let zoneAmountNum = 0;

    if (isZoneRide && zoneMultiplier > 1) {
      zoneAmountNum = grossFareNum * (zoneMultiplier - 1);
    }

    const surgeChargesNum = fareWithoutTax - (grossFareNum + zoneAmountNum);

    /* =====================================================
        9️⃣ DISCOUNT & TOTAL
      ===================================================== */

    let discountNum = 0;
    let isFreeRide = false;

    console.log("---------- DISCOUNT DEBUG START ----------");
    console.log("Ride ID:", rideId.toString());
    console.log("discountType:", ride.discountType);
    console.log("estimateFare:", estimateFare);
    console.log("waitingChargesNum:", waitingChargesNum);

    if (ride.discountType === "free_ride") {
      isFreeRide = true;
      discountNum = estimateFare;

      console.log("✅ FREE RIDE APPLIED");
    } else if (ride.discountType === "percentage") {
      discountNum = (estimateFare * Number(ride.discountValue || 0)) / 100;

      if (ride.maxDiscount) {
        discountNum = Math.min(discountNum, Number(ride.maxDiscount));
      }
    } else if (ride.discountType === "flat") {
      discountNum = Number(ride.discountValue || 0);
    }

    discountNum = Math.min(discountNum, estimateFare);

    const totalFareNum = isFreeRide
      ? 0.0
      : Math.max(0, estimateFare - discountNum + waitingChargesNum);

    console.log({
      isFreeRide,
      discountNum,
      totalFareNum,
    });
    console.log("---------- DISCOUNT DEBUG END ----------");

    console.log("isFreeRide:", isFreeRide);
    console.log("Final discountNum:", discountNum);
    console.log("Final totalFareNum:", totalFareNum);
    console.log("---------- DISCOUNT DEBUG END ----------");

    let commissionRate = 0;
    let commissionFromTopup = false;

    if (rideConsumption.source === "commission") {
      commissionRate = getCommissionRate({
        rideType: ride.type,
        isZoneRide,
        isSurgeRide,
        commissionMaster,
        zoneCommission: ride.zone?.commission,
      });
    } else {
      commissionFromTopup = true;
    }

    const platformCommissionNum = (totalFareNum * commissionRate) / 100;

    const driverEarningsNum = totalFareNum - platformCommissionNum;

    /* =====================================================
        🔟 TRANSACTION (DB = SOURCE OF TRUTH)
      ===================================================== */
    let txResult = {};
    let updatedTopup;

    const result = await prisma.$transaction(async (tx) => {
      /* ---------- GIFT UPDATE ---------- */

      if (rideConsumption.source === "gift") {
        const updatedGift = await tx.captainGiftPackage.update({
          where: { id: rideConsumption.gift.id },
          data: { remainingRides: { decrement: 1 } },
        });

        if (updatedGift.remainingRides <= 0) {
          await tx.captainGiftPackage.update({
            where: { id: updatedGift.id },
            data: { isActive: false },
          });
        }
      }

      // ▶️ TOPUP UPDATE
      if (rideConsumption.source === "topup") {
        updatedTopup = await tx.userTopUp.update({
          where: { id: rideConsumption.topup.id },
          data: { usedRideCount: { increment: 1 } },
        });

        if (updatedTopup.usedRideCount >= updatedTopup.rideCount) {
          await tx.userTopUp.update({
            where: { id: rideConsumption.topup.id },
            data: { planStatus: "expired", isActive: false },
          });
        }
      }

      console.log("RIDE CONSUMPTION RESULT:", {
        source: rideConsumption.source,
        gift: rideConsumption.gift?.id,
        topup: rideConsumption.topup?.id,
        serviceType: ride.serviceType,
      });

      // ▶️ END RIDE + PAYMENT
      const rideDetail = await tx.rides.update({
        where: { id: rideId },

        data: {
          status: "ended",
          rideEndedAt: now.toDate(),
          // ✅ ADD THIS
          isGifted: rideConsumption.source === "gift",
          ride_status: { create: { status: "ended" } },
          ride_payment: {
            create: {
              baseFare: d2(grossFareNum),
              grossFare: d2(grossFareNum),
              zoneAmount: d2(zoneAmountNum),
              surgeCharges: d2(surgeChargesNum),
              waitingCharges: d2(waitingChargesNum),
              taxRate,
              taxAmount: d2(taxAmountNum),
              discountAmount: d2(discountNum),
              totalFare: d2(totalFareNum),
              userPaidFare: d2(totalFareNum),
              platformCommissionRate: commissionRate,
              platformCommission: d2(platformCommissionNum),
              driverEarnings: d2(driverEarningsNum),
              paymentMethod: ride.paymentMethod,
              status: "pending",
              commisionFromTopup: commissionFromTopup,
              zoneMultiplier,
              surgeMultiplier,
            },
          },
        },
        include: {
          ride_payment: true,
          vehicle: true,
          user: true,
          driver: true,
        },
      });

      // ▶️ DURATION
      const duration = Math.max(
        0,
        dayjs(rideDetail.rideEndedAt).diff(
          dayjs(rideDetail.rideStartedAt),
          "minute",
        ),
      );

      await tx.rides.update({
        where: { id: rideId },
        data: { duration },
      });

      // ▶️ DRIVER SESSION (SEATS CALCULATED ONCE)
      const session = await tx.driverSession.findUnique({
        where: { driverId },
      });

      const newAvailableSeats = Math.min(
        Number(session?.availableSeats || 0) + Number(rideDetail.seats),
        Number(rideDetail.vehicle.maxRiders),
      );

      await tx.driverSession.update({
        where: { driverId },
        data: {
          availableSeats: newAvailableSeats.toString(),
          status: "available",
          currentRideType: "",
        },
      });

      txResult.rideDetail = rideDetail;
      txResult.newAvailableSeats = newAvailableSeats;
      txResult.updatedTopup = updatedTopup;

      return rideDetail;
    });

    /* =====================================================
        🔔 SOCKET (AFTER COMMIT)
      ===================================================== */
    io.to(result.id.toString()).emit("ride:end", {
      rideId: result.id,
      status: "ended",
    });

    io.to(result.id.toString()).emit("ride:payment:waiting", {
      rideId: result.id.toString(),
      PaymentStatus: result.ride_payment.status,
      grossFare: result.ride_payment.grossFare,
      userPaidFare: totalFareNum,
    });

    if (txResult.updatedTopup) {
      // emit after commit
      io.to(driverId.toString()).emit("plan:usage", {
        ...txResult.updatedTopup,
      });
    }

    /* =====================================================
        🔔 USER NOTIFICATION (NON-MANUAL RIDES)
      ===================================================== */
    if (!ride.isManual) {
      try {
        const userFcmToken = await getFcmToken(txResult.rideDetail.userId);

        await notificationQueue.add(
          "fcm-ride-notification",
          {
            fcmToken: userFcmToken,
            language: txResult.rideDetail.user?.language || "en",
            rideId: txResult.rideDetail.id,
            status: txResult.rideDetail.status,
            pickupLocation: txResult.rideDetail.pickup,
            dropLocation: txResult.rideDetail.dropoff,
            driverName: `${txResult.rideDetail.driver.firstName} ${txResult.rideDetail.driver.lastName}`,
            cancelledBy: txResult.rideDetail.cancelledBy,
          },
          { jobId: `ride-end-${txResult.rideDetail.id}-${Date.now()}` },
        );
      } catch (err) {
        console.warn("FCM queue error:", err.message);
      }
    }

    /* =====================================================
        🔁 REDIS SYNC (MIRROR DB ONLY)
      ===================================================== */
    try {
      await redis.hset(driverId.toString(), {
        status: "available",
        currentRideType: "",
        available_seats: txResult.newAvailableSeats.toString(),
      });
    } catch (redisErr) {
      console.error("Redis update failed:", redisErr.message);
    }

    return responseHandler.success(res, result, successCodes.RIDE_COMPLETED);
  } catch (error) {
    console.error("End Ride Error:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const cashCollected = async (req, res) => {
  try {
    const { id: driverId } = req.user;
    const { id } = req.params;

    console.log("driverId:", driverId, id);

    const ride = await prisma.rides.findUnique({
      where: { id: BigInt(id) },
      include: {
        ride_payment: true,
        user: true,
        driver: true,
      },
    });

    if (!ride) return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);
    if (BigInt(ride.driverId) !== BigInt(driverId))
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    if (ride.status !== "ended")
      return responseHandler.error(res, errorCodes.RIDE_NOT_ENDED);

    const ridePayment = ride.ride_payment;

    if (!ridePayment)
      return responseHandler.error(res, errorCodes.RIDE_PAYMENT_NOT_FOUND);
    if (ridePayment.paymentMethod !== "cash") {
      return responseHandler.error(res, errorCodes.INVALID_PAYMENT_METHOD);
    }

    if (ridePayment.status === "paid") {
      return responseHandler.error(res, errorCodes.PAYMENT_ALREADY_RECEIVED);
    }

    console.log("ridePayment : ", ridePayment);

    // const [ride_payment, rideDetail] = await prisma.$transaction([

    //   prisma.ridePayments.update({
    //     where: { id: ridePayment.id },
    //     data: { status: 'paid' }
    //   }),

    //   prisma.rides.update({
    //     where: { id: ride.id },
    //     data: {
    //       status: 'completed', ride_status: {
    //         create: { status: 'completed' }
    //       }
    //     }
    //   }),

    //   const wallet = prisma.wallets.update({
    //     where: {
    //       userId: BigInt(ride.driverId)
    //     },
    //     data: {
    //       balance: {
    //         decrement: parseFloat(ride.ride_payment.platformCommission)
    //       },
    //       totalInflow: {
    //         increment: parseFloat(ride.ride_payment.driverEarnings)
    //       },
    //       WalletTransactions: {
    //         create: {
    //           rideId: BigInt(ride.id),
    //           amount: ride.ride_payment.platformCommission,
    //           transactionType: 'debit',
    //           source: 'admin_commission',
    //           status: 'completed'
    //         }
    //       }
    //     }
    //   }),

    //   const profile = prisma.profiles.update({
    //     where: {
    //       id: BigInt(ride.driverId)
    //     },
    //     data: {
    //       totaTrips: {
    //         increment: 1
    //       }
    //     }
    //   })

    //   if(wallet.balance <= 0 ){
    //     prisma.auth.update({
    //       where:{
    //         id:profile.authId
    //       },
    //       data:{
    //         isWalletBalanceLow:true
    //       }
    //     })
    //   }
    // ]);

    const { ride_payment, rideDetail } = await prisma.$transaction(
      async (tx) => {
        // 1️⃣ Mark ride payment as paid
        const ride_payment = await tx.ridePayments.update({
          where: { id: ridePayment.id },
          data: { status: "paid" },
        });

        // 2️⃣ Complete ride + status history
        const rideDetail = await tx.rides.update({
          where: { id: ride.id },
          data: {
            status: "completed",
            ride_status: {
              create: { status: "completed" },
            },
          },
        });

        // 3️⃣ Update driver wallet
        const wallet = await tx.wallets.update({
          where: {
            userId: BigInt(ride.driverId),
          },
          data: {
            balance: {
              decrement: Number(ride.ride_payment.platformCommission),
            },
            totalInflow: {
              increment: Number(ride.ride_payment.driverEarnings),
            },
            WalletTransactions: {
              create: {
                rideId: BigInt(ride.id),
                amount: Number(ride.ride_payment.platformCommission),
                transactionType: "debit",
                source: "admin_commission",
                status: "completed",
              },
            },
          },
        });

        // 4️⃣ Increment total trips
        const profile = await tx.profiles.update({
          where: {
            id: BigInt(ride.driverId),
          },
          data: {
            totaTrips: {
              increment: 1,
            },
          },
          select: {
            id: true,
            authId: true,
          },
        });

        // 5️⃣ Wallet low-balance check
        if (wallet.balance <= 0) {
          await tx.auth.update({
            where: {
              id: profile.authId,
            },
            data: {
              isWalletBalanceLow: true,
            },
          });
        }

        return {
          ride_payment,
          rideDetail,
          wallet,
        };
      },
    );

    console.log("ride_payment:", ride_payment, rideDetail);

    

    if (ride_payment) {
      console.log("ride_payment inner:", ride_payment, rideDetail);

      io.to(rideDetail.id.toString()).emit("ride:payment:success", {
        rideId: rideDetail.id.toString(),
        isManual: rideDetail.isManual,
        status: ride_payment.status,
        PaymentStatus: ride_payment.status,
        grossFare: ride_payment.grossFare,
        userPaidFare: ride_payment.userPaidFare,
      });

     

      io.to(rideDetail.id.toString()).emit("ride:completed", {
        rideId: rideDetail.id.toString(),
        isManual: rideDetail.isManual,
        status: rideDetail.status,
        rideEndedAt: rideDetail.rideEndedAt,
      });

      if (!ride.isManual) {
        try {
          const driverfcmToken = await getFcmToken(rideDetail.driverId);
          const userfcmToken = await getFcmToken(rideDetail.userId);

          await notificationQueue.add(
            "fcm-ride-notification",
            {
              fcmToken: userfcmToken,
              language: rideDetail.user.language,
              rideId: rideDetail.id,
              status: rideDetail.status,
              pickupLocation: rideDetail.pickup,
              dropLocation: rideDetail.dropoff,
              driverName: "",
              cancelledBy: null,
            },
            {
              jobId: `rp-${rideDetail.id}-${Date.now()}`, // Unique job ID
            },
          );

          await notificationQueue.add(
            "fcm-ride-notification",
            {
              fcmToken: driverfcmToken,
              language: rideDetail.driver.language,
              rideId: rideDetail.id,
              status: rideDetail.status,
              pickupLocation: rideDetail.pickup,
              dropLocation: rideDetail.dropoff,
              driverName: "",
              cancelledBy: null,
            },
            {
              jobId: `rp-${rideDetail.id}-${Date.now()}`, // Unique job ID
            },
          );
        } catch (notifyErr) {
          console.warn("FCM queue error:", notifyErr.message);
        }
      }

      // await waslQueue.add("submit-wasl-trip",
      //   {
      //     tripId: ride.id, // BigInt or number
      //   },
      //   {
      //     attempts: 5,
      //     backoff: { type: "exponential", delay: 30_000 },
      //     removeOnComplete: true,
      //     removeOnFail: false,
      //   }
      // );
    } else {
      console.log("No cash payment found :", updatedRide.id.toString());
    }

    return responseHandler.success(res, null, successCodes.RIDE_COMPLETED);
  } catch (error) {
    console.error("Cash Collection Error:", error);
    return handleZodErrors(res, error);
  }
};

// const acceptRideRequest = async (req, res) => {
//   const { id: driverId, role } = req.user;
//   const { id: rideId } = req.params;

//   if (role !== 'driver') return responseHandler.error(res, errorCodes.UNAUTHORIZED);

//   const usage = await prisma.driverPlanUsage.findUnique({
//     where: { driverId: BigInt(driverId) },
//     select: { ridesRemaining: true }
//   });

//   if (!usage || usage.ridesRemaining <= 0) {
//     return responseHandler.error(res, errorCodes.INSUFFICIENT_PLAN_RIDES)
//   }

//   const lockKey = `ride:lock:${rideId}`;
//   const lockResult = await redis.set(lockKey, driverId, 'NX', 'PX', 15000); // Lock for 15s

//   if (!lockResult) {
//     return responseHandler.error(res, errorCodes.RIDE_ALREADY_ASSIGNED);
//   }

//   await redis.set(`ride:${rideId}:status`, 'accepted'); // Optimistic caching

//   try {
//     const now = utcTime();

//     const result = await prisma.$transaction(async (txn) => {
//       const ride = await txn.rides.findUnique({
//         where: { id: BigInt(rideId) },
//         select: { id: true, status: true, driverId: true, userId: true }
//       });

//       if (!ride || !['requested', 'not_found', 'retry'].includes(ride.status) || ride.driverId !== null) {
//         return responseHandler.error(res, errorCodes.RIDE_ALREADY_ASSIGNED);
//       }

//       const driverVehicle = await txn.vehicles.findUnique({ where: { driverId } });

//       const updatedRide = await txn.rides.update({
//         where: { id: BigInt(rideId) },
//         data: {
//           driverId,
//           status: 'accepted',
//           acceptedAt: now,
//           vehicleId: driverVehicle?.id || null,
//           ride_status: {
//             create: { status: 'accepted', createdAt: now }
//           }
//         },
//         select: {
//           id: true,
//           seats: true,
//           type: true,
//           userId: true,
//           driverId: true,
//           status: true,
//           vehicle: { select: { maxRiders: true } }
//         }
//       });

//       // Emit event: ride accepted
//       io.to([ride.userId.toString(), driverId.toString()]).emit('ride:accepted', {
//         driverId,
//         rideType: updatedRide.type
//       });

//       // Update available seats & driver redis cache
//       if (updatedRide.type !== 'scheduled') {
//         const currentAvailableSeats = parseInt(await redis.hget(`${driverId}`, 'available_seats')) || 0;
//         const requiredSeats = parseInt(updatedRide.seats);

//         if (currentAvailableSeats >= requiredSeats) {
//           const newAvailableSeats = Math.max(currentAvailableSeats - requiredSeats, 0);

//           await redis.hset(`${driverId}`, {
//             status: updatedRide.type === 'shared' ? 'available' : 'busy',
//             currentRideType: updatedRide.type,
//             available_seats: newAvailableSeats.toString()
//           });

//           await prisma.driverSession.update({
//             where: { driverId: BigInt(updatedRide.driverId) },
//             data: {
//               availableSeats: newAvailableSeats.toString(),
//               status: updatedRide.type === 'shared' ? 'available' : 'busy',
//               currentRideType: updatedRide.type
//             }
//           });
//         } else {
//           return responseHandler.error(res, {}, "Not enough available seats", 400);
//         }
//       }

//       // Step: Fetch full ride detail
//       const rideDetail = await txn.rides.findUnique({
//         where: { id: BigInt(rideId) },
//         select: {
//           id: true,
//           type: true,
//           pickup: true,
//           pickupLat: true,
//           pickupLng: true,
//           dropoff: true,
//           dropoffLat: true,
//           dropoffLng: true,
//           polyline: true,
//           fare: true,
//           isManual: true,
//           distance: true,
//           seats: true,
//           status: true,
//           acceptedAt: true,
//           createdAt: true,
//           updatedAt: true,
//           scheduledAt: true,
//           scheduledBy: true,
//           arrivedAt: true,
//           rideStartedAt: true,
//           rideEndedAt: true,
//           rideCancelledAt: true,
//           cancelledBy: true,
//           discountCode: true,
//           discountType: true,
//           discountValue: true,
//           maxDiscount: true,
//           user: {
//             select: {
//               id: true,
//               firstName: true,
//               lastName: true,
//               profileImg: true,
//               language: true,
//               rating: true,
//               auth: {
//                 select: {
//                   countryCode: true,
//                   phoneNumber: true
//                 }
//               }
//             }
//           },
//           driver: {
//             select: {
//               id: true,
//               firstName: true,
//               lastName: true,
//               profileImg: true,
//               rating: true,
//               totaTrips: true,
//               auth: {
//                 select: {
//                   countryCode: true,
//                   phoneNumber: true
//                 }
//               }
//             }
//           },
//           vehicle: {
//             select: {
//               model: true,
//               licensePlate: true,
//               company: {
//                 select: {
//                   translations: {
//                     where: { languageCode: req.user?.language || "en" },
//                     select: { name: true },
//                     take: 1,
//                   },
//                 },
//               },
//             }
//           }
//         }
//       });

//       // Flatten vehicle.company → vehicle.make
//       const transformedRide = {
//         ...rideDetail,
//         vehicle: rideDetail.vehicle
//           ? {
//             make: rideDetail.vehicle.company?.translations?.[0]?.name || null,
//             model: rideDetail.vehicle.model,
//             licensePlate: rideDetail.vehicle.licensePlate
//           }
//           : null
//       };

//       return transformedRide;
//     });

//     const discountedPrice = getDiscountedPrice(result);

//     // Emit ride detail if not scheduled
//     if (result.type !== 'scheduled') {
//       io.to([result.user.id.toString(), driverId.toString()]).emit('ride:detail', {
//         ...result,
//         discountedPrice
//       });
//     } else if (result.type === 'scheduled' && !result.isManual) {
//       await schedule20MinNotification(result);
//     }

//     // Add to notification queue
//     const fcmToken = await getFcmToken(result.user.id);

//     if (fcmToken) {
//       await notificationQueue.add(
//         'fcm-ride-notification',
//         {
//           fcmToken,
//           language: result.user.language,
//           rideId: result.id,
//           status: result.status,
//           pickupLocation: result.pickup,
//           dropLocation: result.dropoff,
//           driverName: `${result.driver.firstName} ${result.driver.lastName}`,
//           cancelledBy: result.cancelledBy
//         },
//         { jobId: `rp-${result.id}-${Date.now()}` }
//       );
//     }

//     return responseHandler.success(res, result, successCodes.RIDE_STATUS_UPDATED);
//   } catch (error) {
//     console.error('acceptRideRequest error:', error.message);
//     return handleZodErrors(res, error);
//   } finally {
//     const currentLock = await redis.get(lockKey);
//     if (currentLock === driverId.toString()) {
//       await redis.del(lockKey);
//     }
//   }
// };

// working

// const acceptRideRequest = async (req, res) => {
//   const { id: driverId, role } = req.user;
//   const { id: rideId } = req.params;

//   const userLang = req.user?.language || "en"
//   if (role !== 'driver') return responseHandler.error(res, errorCodes.UNAUTHORIZED);

//   const lockKey = `ride:lock:${rideId}`;
//   const lockResult = await redis.set(lockKey, driverId, 'NX', 'PX', 15000); // Lock for 15s

//   if (!lockResult) {
//     return responseHandler.error(res, errorCodes.RIDE_ALREADY_ASSIGNED);
//   }

//   await redis.set(`ride:${rideId}:status`, 'accepted'); // Optimistic caching

//   try {
//     const now = utcTime();

//     const result = await prisma.$transaction(async (txn) => {
//       const ride = await txn.rides.findUnique({
//         where: { id: BigInt(rideId) },
//         select: { id: true, status: true, driverId: true, userId: true }
//       });

//       if (!ride || !['requested', 'not_found', 'retry'].includes(ride.status) || ride.driverId !== null) {
//         return responseHandler.error(res, errorCodes.RIDE_ALREADY_ASSIGNED);
//       }

//       const driverVehicle = await txn.vehicles.findUnique({ where: { driverId } });

//       const updatedRide = await txn.rides.update({
//         where: { id: BigInt(rideId) },
//         data: {
//           driverId,
//           status: 'accepted',
//           acceptedAt: now,
//           vehicleId: driverVehicle?.id || null,
//           ride_status: {
//             create: { status: 'accepted', createdAt: now }
//           }
//         },
//         select: {
//           id: true,
//           seats: true,
//           type: true,
//           userId: true,
//           driverId: true,
//           status: true,
//           vehicle: { select: { maxRiders: true } }
//         }
//       });

//       // Emit event: ride accepted
//       io.to([ride.userId.toString(), driverId.toString()]).emit('ride:accepted', {
//         driverId,
//         rideType: updatedRide.type
//       });

//       // Update available seats & driver redis cache
//       if (updatedRide.type !== 'scheduled') {
//         const currentAvailableSeats = parseInt(await redis.hget(`${driverId}`, 'available_seats')) || 0;
//         const requiredSeats = parseInt(updatedRide.seats);

//         if (currentAvailableSeats >= requiredSeats) {
//           const newAvailableSeats = Math.max(currentAvailableSeats - requiredSeats, 0);

//           await redis.hset(`${driverId}`, {
//             status: updatedRide.type === 'shared' ? 'available' : 'busy',
//             currentRideType: updatedRide.type,
//             available_seats: newAvailableSeats.toString()
//           });

//           await prisma.driverSession.update({
//             where: { driverId: BigInt(updatedRide.driverId) },
//             data: {
//               availableSeats: newAvailableSeats.toString(),
//               status: updatedRide.type === 'shared' ? 'available' : 'busy',
//               currentRideType: updatedRide.type
//             }
//           });
//         } else {
//           return responseHandler.error(res, {}, "Not enough available seats", 400);
//         }
//       }

//       // Step: Fetch full ride detail
//       const rideDetail = await txn.rides.findUnique({
//         where: { id: BigInt(rideId) },
//         select: {
//           id: true,
//           type: true,
//           pickup: true,
//           pickupLat: true,
//           pickupLng: true,
//           dropoff: true,
//           dropoffLat: true,
//           dropoffLng: true,
//           polyline: true,
//           fare: true,
//           isManual: true,
//           distance: true,
//           seats: true,
//           status: true,
//           acceptedAt: true,
//           createdAt: true,
//           updatedAt: true,
//           scheduledAt: true,
//           scheduledBy: true,
//           arrivedAt: true,
//           rideStartedAt: true,
//           rideEndedAt: true,
//           rideCancelledAt: true,
//           cancelledBy: true,
//           discountCode: true,
//           discountType: true,
//           discountValue: true,
//           maxDiscount: true,
//           user: {
//             select: {
//               id: true,
//               firstName: true,
//               lastName: true,
//               profileImg: true,
//               language: true,
//               rating: true,
//               auth: {
//                 select: {
//                   countryCode: true,
//                   phoneNumber: true
//                 }
//               }
//             }
//           },
//           driver: {
//             select: {
//               id: true,
//               firstName: true,
//               lastName: true,
//               profileImg: true,
//               rating: true,
//               totaTrips: true,
//               auth: {
//                 select: {
//                   countryCode: true,
//                   phoneNumber: true
//                 }
//               }
//             }
//           },
//           vehicle: {
//             select: {
//               // model: true,
//               licensePlate: true,
//               licensePlateLeft: true,
//               licensePlateMiddle: true,
//               licensePlateNumber: true,
//               licensePlateRight: true,
//               year: true,
//               company: {
//                 select: {
//                   translations: {
//                     where: { languageCode: userLang },
//                     select: { name: true },
//                     take: 1,
//                   },
//                 },
//               },
//               model: {
//                 select: {
//                   id: true,
//                   translations: {
//                     where: { languageCode: userLang },
//                     select: { name: true },
//                     take: 1,
//                   },
//                 },
//               },
//               color: {
//                 select: {
//                   id: true,
//                   translations: {
//                     where: { languageCode: userLang },
//                     select: { name: true },
//                     take: 1,
//                   },
//                 },
//               },
//             }
//           }
//         }
//       });

//       // Flatten vehicle.company → vehicle.make
//       const transformedRide = {
//         ...rideDetail,
//         vehicle: rideDetail.vehicle
//           ? {
//             make: rideDetail.vehicle.company?.translations?.[0]?.name || null,
//             model: rideDetail.vehicle.model?.translations?.[0]?.name || null,
//             color: rideDetail.vehicle.color?.translations?.[0]?.name || null,
//             licensePlate: rideDetail.vehicle.licensePlate,
//             licensePlateLeft: rideDetail.vehicle.licensePlateLeft,
//             licensePlateMiddle: rideDetail.vehicle.licensePlateMiddle,
//             licensePlateNumber: rideDetail.vehicle.licensePlateNumber,
//             licensePlateRight: rideDetail.vehicle.licensePlateRight,
//             year: rideDetail.vehicle.year
//           }
//           : null
//       };

//       return transformedRide;
//     });

//     const discountedPrice = getDiscountedPrice(result);

//     // Emit ride detail if not scheduled
//     if (result.type !== 'scheduled') {
//       io.to([result.user.id.toString(), driverId.toString()]).emit('ride:detail', {
//         ...result,
//         discountedPrice
//       });
//     }
//     else if (result.type === 'scheduled' && !result.isManual) {
//       await schedule20MinNotification(result);
//     }

//     // Add to notification queue
//     const fcmToken = await getFcmToken(result.user.id);

//     if (fcmToken) {
//       await notificationQueue.add(
//         'fcm-ride-notification',
//         {
//           fcmToken,
//           language: result.user.language,
//           rideId: result.id,
//           status: result.status,
//           pickupLocation: result.pickup,
//           dropLocation: result.dropoff,
//           driverName: `${result.driver.firstName} ${result.driver.lastName}`,
//           cancelledBy: result.cancelledBy
//         },
//         { jobId: `rp-${result.id}-${Date.now()}` }
//       );
//     }

//     return responseHandler.success(res, result, successCodes.RIDE_STATUS_UPDATED);
//   } catch (error) {
//     console.error('acceptRideRequest error:', error.message);
//     return handleZodErrors(res, error);
//   } finally {
//     const currentLock = await redis.get(lockKey);
//     if (currentLock === driverId.toString()) {
//       await redis.del(lockKey);
//     }
//   }
// };

const acceptRideRequest = async (req, res) => {
  const { id: driverId, role } = req.user;
  const { id: rideId } = req.params;

  const userLang = req.user?.language || "en";
  console.log("check_language_accept_ride", userLang);

  if (role !== "driver")
    return responseHandler.error(res, errorCodes.UNAUTHORIZED);

  const lockKey = `ride:lock:${rideId}`;
  const lockResult = await redis.set(lockKey, driverId, "NX", "PX", 15000);

  if (!lockResult) {
    return responseHandler.error(res, errorCodes.RIDE_ALREADY_ASSIGNED);
  }

  await redis.set(`ride:${rideId}:status`, "accepted"); // Optimistic cache

  try {
    const now = utcTime();

    const result = await prisma.$transaction(async (txn) => {
      /* ===============================
         1️⃣ FETCH RIDE (ADD pickupH3)
      =============================== */
      const ride = await txn.rides.findUnique({
        where: { id: BigInt(rideId) },
        select: {
          id: true,
          status: true,
          driverId: true,
          userId: true,
          pickupH3: true, // ✅ needed for surge
        },
      });

      if (
        !ride ||
        !["requested", "not_found", "retry"].includes(ride.status) ||
        ride.driverId !== null
      ) {
        return responseHandler.error(res, errorCodes.RIDE_ALREADY_ASSIGNED);
      }

      const driverVehicle = await txn.vehicles.findUnique({
        where: { driverId },
      });

      console.log("driverVehicle", driverVehicle);

      const updatedRide = await txn.rides.update({
        where: { id: BigInt(rideId) },
        data: {
          driverId,
          status: "accepted",
          acceptedAt: now,
          vehicleId: driverVehicle?.id || null,
          licensePlate: driverVehicle?.licensePlate,
          licensePlateLeft: driverVehicle.licensePlateLeft,
          licensePlateMiddle: driverVehicle.licensePlateMiddle,
          licensePlateNumber: driverVehicle.licensePlateNumber,
          licensePlateRight: driverVehicle.licensePlateRight,
          colorId: driverVehicle.colorId,
          modelId: driverVehicle.modelId,
          makeId: driverVehicle.make,
          ride_status: {
            create: { status: "accepted", createdAt: now },
          },
        },
        select: {
          id: true,
          seats: true,
          type: true,
          userId: true,
          driverId: true,
          status: true,
          vehicle: { select: { maxRiders: true } },
        },
      });

      // Emit event: ride accepted
      io.to([ride.userId.toString(), driverId.toString()]).emit(
        "ride:accepted",
        {
          driverId,
          rideType: updatedRide.type,
        },
      );

      /* ===============================
         2️⃣ SEAT & DRIVER STATUS (UNCHANGED)
      =============================== */
      if (updatedRide.type !== "scheduled") {
        const currentAvailableSeats =
          parseInt(await redis.hget(`${driverId}`, "available_seats")) || 0;

        const requiredSeats = parseInt(updatedRide.seats);

        if (currentAvailableSeats >= requiredSeats) {
          const newAvailableSeats = Math.max(
            currentAvailableSeats - requiredSeats,
            0,
          );

          await redis.hset(`${driverId}`, {
            status: updatedRide.type === "shared" ? "available" : "busy",
            currentRideType: updatedRide.type,
            available_seats: newAvailableSeats.toString(),
          });

          await prisma.driverSession.update({
            where: { driverId: BigInt(updatedRide.driverId) },
            data: {
              availableSeats: newAvailableSeats.toString(),
              status: updatedRide.type === "shared" ? "available" : "busy",
              currentRideType: updatedRide.type,
            },
          });
        } else {
          return responseHandler.error(
            res,
            {},
            "Not enough available seats",
            400,
          );
        }
      }

      /* ===============================
         3️⃣ 🔻 SURGE LOGIC (SAFE ADDITION)
      =============================== */

      try {
        // 🔻 DEMAND −1 (ride accepted)
        if (ride.pickupH3) {
          await decreaseDemand(ride.pickupH3);
        }

        // 🔻 SUPPLY −1 (driver busy)
        const driverSession = await txn.driverSession.findUnique({
          where: { driverId: BigInt(driverId) },
          select: { h3: true },
        });

        if (driverSession?.h3) {
          await decreaseSupply(driverSession.h3);
        }
      } catch (err) {
        // ❗ surge failure must NEVER break ride
        console.error("SURGE UPDATE FAILED:", err);
      }

      /* ===============================
         4️⃣ FETCH FULL RIDE DETAIL (UNCHANGED)
      =============================== */
      const rideDetail = await txn.rides.findUnique({
        where: { id: BigInt(rideId) },
        select: {
          id: true,
          type: true,
          pickup: true,
          pickupLat: true,
          pickupLng: true,
          dropoff: true,
          dropoffLat: true,
          dropoffLng: true,
          polyline: true,
          fare: true,
          isManual: true,
          distance: true,
          seats: true,
          status: true,
          acceptedAt: true,
          createdAt: true,
          updatedAt: true,
          scheduledAt: true,
          scheduledBy: true,
          arrivedAt: true,
          rideStartedAt: true,
          rideEndedAt: true,
          rideCancelledAt: true,
          cancelledBy: true,
          discountCode: true,
          discountType: true,
          discountValue: true,
          maxDiscount: true,
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              profileImg: true,
              language: true,
              rating: true,
              auth: {
                select: {
                  countryCode: true,
                  phoneNumber: true,
                },
              },
            },
          },
          driver: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              profileImg: true,
              rating: true,
              totaTrips: true,
              auth: {
                select: {
                  countryCode: true,
                  phoneNumber: true,
                },
              },
            },
          },
          vehicle: {
            select: {
              licensePlate: true,
              licensePlateLeft: true,
              licensePlateMiddle: true,
              licensePlateNumber: true,
              licensePlateRight: true,
              year: true,
              company: {
                select: {
                  translations: {
                    // where: { languageCode: userLang },
                    select: { name: true, languageCode: true },
                    // take: 1
                  },
                },
              },
              model: {
                select: {
                  translations: {
                    // where: { languageCode: userLang },
                    select: { name: true, languageCode: true },
                    // take: 1
                  },
                },
              },
              color: {
                select: {
                  translations: {
                    // where: { languageCode: userLang },
                    select: { name: true, languageCode: true },
                    // take: 1
                  },
                },
              },
            },
          },
        },
      });

      // Flatten vehicle (UNCHANGED)
      return {
        ...rideDetail,
        vehicle: rideDetail.vehicle
          ? {
              make: rideDetail.vehicle.company?.translations || null,
              model: rideDetail.vehicle.model?.translations || null,
              color: rideDetail.vehicle.color?.translations || null,
              licensePlate: rideDetail.vehicle.licensePlate,
              licensePlateLeft: rideDetail.vehicle.licensePlateLeft,
              licensePlateMiddle: rideDetail.vehicle.licensePlateMiddle,
              licensePlateNumber: rideDetail.vehicle.licensePlateNumber,
              licensePlateRight: rideDetail.vehicle.licensePlateRight,
              year: rideDetail.vehicle.year,
            }
          : null,
      };
    });

    /* ===============================
       RESPONSE / SOCKET / NOTIFICATION
       ❗ COMPLETELY UNCHANGED
    =============================== */

    const discountedPrice = getDiscountedPrice(result);

    if (result.type !== "scheduled") {
      io.to([result.user.id.toString(), driverId.toString()]).emit(
        "ride:detail",
        { ...result, discountedPrice },
      );
    } else if (result.type === "scheduled" && !result.isManual) {
      await schedule20MinNotification(result);
    }

    const fcmToken = await getFcmToken(result.user.id);

    if (fcmToken) {
      await notificationQueue.add(
        "fcm-ride-notification",
        {
          fcmToken,
          language: result.user.language,
          rideId: result.id,
          status: result.status,
          pickupLocation: result.pickup,
          dropLocation: result.dropoff,
          driverName: `${result.driver.firstName} ${result.driver.lastName}`,
          cancelledBy: result.cancelledBy,
        },
        { jobId: `rp-${result.id}-${Date.now()}` },
      );
    }

    return responseHandler.success(
      res,
      result,
      successCodes.RIDE_STATUS_UPDATED,
    );
  } catch (error) {
    console.error("acceptRideRequest error:", error.message);
    return handleZodErrors(res, error);
  } finally {
    const currentLock = await redis.get(lockKey);
    if (currentLock === driverId.toString()) {
      await redis.del(lockKey);
    }
  }
};

const calculateRideFare = async ({ ride, now = dayjs.utc() }) => {
  console.log("========== FARE CALCULATION START ==========");
  console.log("Ride ID:", ride.id?.toString());

  /* =====================================================
      1️⃣ FLAGS
  ===================================================== */
  const isZoneRide = ride.isZoneApplied === true;
  const isSurgeRide = ride.isSurgeApplied === true;

  const zoneMultiplier = Number(ride.zoneMultiplier || 1);
  const surgeMultiplier = Number(ride.surgeMultiplier || 1);

  console.log("FLAGS:", {
    isZoneRide,
    isSurgeRide,
    zoneMultiplier,
    surgeMultiplier,
  });

  /* =====================================================
      2️⃣ COMMISSION + TAX
  ===================================================== */
  const commissionMaster = (await prisma.commission.findFirst()) ?? {
    standard: 0,
    scheduled: 0,
    sharing: 0,
    manual: 0,
    normalPeakCommision: 0,
    specialPeakCommision: 0,
    taxRate: 0,
  };

  const taxRate = Number(commissionMaster.taxRate || 0);

  console.log("COMMISSION MASTER:", commissionMaster);
  console.log("TAX RATE:", taxRate);

  /* =====================================================
      3️⃣ WAITING CHARGES
  ===================================================== */
  let waitingChargesNum = 0;

  if (ride.arrivedAt && ride.rideStartedAt) {
    const waitSeconds = dayjs(ride.rideStartedAt).diff(
      dayjs(ride.arrivedAt),
      "second",
    );

    console.log("WAIT TIME (sec):", waitSeconds);

    if (waitSeconds > ALLOWED_WAITING_TIME) {
      const extra = waitSeconds - ALLOWED_WAITING_TIME;
      const rate = Number(ride.vehicleType.VehiclePricing.waitingCharge || 0);

      waitingChargesNum =
        ride.vehicleType.VehiclePricing.waitingUnit === "min"
          ? (extra / 60) * rate
          : extra * rate;

      console.log("WAITING CHARGE APPLIED:", {
        extra,
        rate,
        waitingChargesNum,
      });
    }
  }

  /* =====================================================
      4️⃣ TAX EXTRACTION
  ===================================================== */
  const estimateFare = Number(ride.fare || 0);

  const taxAmountNum =
    taxRate > 0 ? (estimateFare * taxRate) / (100 + taxRate) : 0;

  const fareWithoutTax = estimateFare - taxAmountNum;

  console.log("FARE:", {
    estimateFare,
    taxAmountNum,
    fareWithoutTax,
  });

  /* =====================================================
      5️⃣ BASE FARE
  ===================================================== */
  let reverseMultiplier = 1;

  if (isZoneRide && zoneMultiplier > 1) reverseMultiplier *= zoneMultiplier;
  if (isSurgeRide && surgeMultiplier > 1) reverseMultiplier *= surgeMultiplier;

  if (!Number.isFinite(reverseMultiplier) || reverseMultiplier <= 0)
    reverseMultiplier = 1;

  const grossFareNum = fareWithoutTax / reverseMultiplier;

  console.log("BASE FARE:", {
    reverseMultiplier,
    grossFareNum,
  });

  /* =====================================================
      6️⃣ ZONE & SURGE
  ===================================================== */
  let zoneAmountNum = 0;

  if (isZoneRide && zoneMultiplier > 1) {
    zoneAmountNum = grossFareNum * (zoneMultiplier - 1);
  }

  const surgeChargesNum = fareWithoutTax - (grossFareNum + zoneAmountNum);

  console.log("ZONE & SURGE:", {
    zoneAmountNum,
    surgeChargesNum,
  });

  /* =====================================================
      7️⃣ DISCOUNT
  ===================================================== */
  let discountNum = 0;
  let isFreeRide = false;

  console.log("DISCOUNT INPUT:", {
    discountType: ride.discountType,
    discountValue: ride.discountValue,
    maxDiscount: ride.maxDiscount,
  });

  if (ride.discountType === "free_ride") {
    isFreeRide = true;
    discountNum = estimateFare;
  } else if (ride.discountType === "percentage") {
    discountNum = (estimateFare * Number(ride.discountValue || 0)) / 100;

    if (ride.maxDiscount) {
      discountNum = Math.min(discountNum, Number(ride.maxDiscount));
    }
  } else if (ride.discountType === "flat") {
    discountNum = Number(ride.discountValue || 0);
  }

  discountNum = Math.min(discountNum, estimateFare);

  const totalFareNum = isFreeRide
    ? 0
    : Math.max(0, estimateFare - discountNum + waitingChargesNum);

  console.log("DISCOUNT RESULT:", {
    isFreeRide,
    discountNum,
    totalFareNum,
  });

  /* =====================================================
      8️⃣ COMMISSION
  ===================================================== */
  const commissionRate = getCommissionRate({
    rideType: ride.type,
    isZoneRide,
    isSurgeRide,
    commissionMaster,
    zoneCommission: ride.zone?.commission,
  });

  const platformCommissionNum = (totalFareNum * commissionRate) / 100;
  const driverEarningsNum = totalFareNum - platformCommissionNum;

  console.log("COMMISSION RESULT:", {
    commissionRate,
    platformCommissionNum,
    driverEarningsNum,
  });

  console.log("========== FARE CALCULATION END ==========");

  /* =====================================================
      ✅ FINAL RESPONSE
  ===================================================== */
  return {
    estimateFare,
    grossFare: d2(grossFareNum),
    zoneAmount: d2(zoneAmountNum),
    surgeCharges: d2(surgeChargesNum),
    waitingCharges: d2(waitingChargesNum),
    taxRate,
    taxAmount: d2(taxAmountNum),
    discountAmount: d2(discountNum),
    totalFare: d2(totalFareNum),
    platformCommissionRate: commissionRate,
    platformCommission: d2(platformCommissionNum),
    driverEarnings: d2(driverEarningsNum),
  };
};

// const getAllRides = async (req, res) => {
//   try {
//     const { id: userId, role } = req.user;
//     const { from, to, type } = req.query;

//     let whereCondition = {
//       status: {
//         notIn: ["not_found", "requested", "retry", "no_show"],
//       },
//     };

//     // Role-based filtering
//     if (role === "user") {
//       whereCondition.userId = userId;
//     } else if (role === "driver") {
//       whereCondition.driverId = userId;
//     }

//     // Support comma-separated ride type filters
//     if (type) {
//       const types = type.split(",").map((t) => t.trim());
//       whereCondition.type = { in: types };
//     }

//     // Optional from-to date filtering
//     if (from || to) {
//       whereCondition.createdAt = {};

//       if (from) {
//         whereCondition.createdAt.gte = new Date(from);
//       }

//       if (to) {
//         const toDate = new Date(to);
//         toDate.setDate(toDate.getDate() + 1); // include full "to" day
//         whereCondition.createdAt.lt = toDate;
//       }
//     }

//     const page = parseInt(req.query.page) || 1;
//     const limit = parseInt(req.query.limit) || 10;
//     const skip = (page - 1) * limit;

//     const [rides, totalCount] = await Promise.all([
//       prisma.rides.findMany({
//         where: whereCondition,
//         select: {
//           id: true,
//           userId: true,
//           driverId: true,
//           type: true,
//           status: true,
//           paymentMethod: true,
//           pickup: true,
//           dropoff: true,
//           distance: true,
//           scheduledAt: true,
//           cancelledBy: true,
//           rideCancelledAt: true,
//           createdAt: true,
//           discountType:true,
//           updatedAt: true,
//           fare: true,
//           isManual: true,
//           note: true,
//           ride_payment: {
//             select: {
//               baseFare: true,
//               grossFare: true,
//               totalFare: true,
//               userPaidFare: true,
//               platformCommission: true,
//               commisionFromTopup: true,
//               platformEarnings: true,
//               driverEarnings: true,
//               discountAmount: true,
//               status: true,
//             },
//           },
//           vehicle: {
//             select: {
//               // model: true,
//               licensePlate: true,
//               licensePlateLeft: true,
//               licensePlateMiddle: true,
//               licensePlateNumber: true,
//               licensePlateRight: true,
//               year: true,
//               company: {
//                 select: {
//                   translations: {
//                     // where: { languageCode: userLang },
//                     select: { name: true, languageCode: true },
//                     // take: 1,
//                   },
//                 },
//               },
//               model: {
//                 select: {
//                   id: true,
//                   translations: {
//                     // where: { languageCode: userLang },
//                     select: { name: true, languageCode: true },
//                     // take: 1,
//                   },
//                 },
//               },
//               color: {
//                 select: {
//                   id: true,
//                   translations: {
//                     // where: { languageCode: userLang },
//                     select: { name: true, languageCode: true },
//                     // take: 1,
//                   },
//                 },
//               },
//             },
//           },
//         },
//         orderBy: { createdAt: "desc" },
//         skip,
//         take: limit,
//       }),
//       prisma.rides.count({ where: whereCondition }),
//     ]);

//     return responseHandler.success(
//       res,
//       {
//         rides,
//         total: totalCount,
//         page,
//         limit,
//         totalPages: Math.ceil(totalCount / limit),
//       },
//       successCodes.RIDE_FETCHED,
//     );
//   } catch (error) {
//     console.log("error :", error);
//     return handleZodErrors(res, error);
//   }
// };

const getAllRides = async (req, res) => {
  try {
    const { id: userId, role } = req.user;
    const { from, to, type } = req.query;

    let whereCondition = {
      status: {
        notIn: ["not_found", "requested", "retry", "no_show"],
      },
    };

    // Role-based filtering
    if (role === "user") {
      whereCondition.userId = userId;
    } else if (role === "driver") {
      whereCondition.driverId = userId;
    }

    // Type filter
    if (type) {
      const types = type.split(",").map((t) => t.trim());
      whereCondition.type = { in: types };
    }

    // Date filter
    if (from || to) {
      whereCondition.createdAt = {};

      if (from) whereCondition.createdAt.gte = new Date(from);

      if (to) {
        const toDate = new Date(to);
        toDate.setDate(toDate.getDate() + 1);
        whereCondition.createdAt.lt = toDate;
      }
    }

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const [rides, totalCount] = await Promise.all([
      prisma.rides.findMany({
        where: whereCondition,
        include: {
          ride_payment: true,
          zone: true,
          vehicleType: { include: { VehiclePricing: true } }, // ✅ REQUIRED
          vehicle: {
            select: {
              licensePlate: true,
              licensePlateLeft: true,
              licensePlateMiddle: true,
              licensePlateNumber: true,
              licensePlateRight: true,
              year: true,
              company: {
                select: {
                  translations: {
                    select: { name: true, languageCode: true },
                  },
                },
              },
              model: {
                select: {
                  id: true,
                  translations: {
                    select: { name: true, languageCode: true },
                  },
                },
              },
              color: {
                select: {
                  id: true,
                  translations: {
                    select: { name: true, languageCode: true },
                  },
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.rides.count({ where: whereCondition }),
    ]);

    /* =====================================================
        🔥 CALCULATE FARE FOR EACH RIDE
    ===================================================== */
    const ridesWithCalculatedFare = await Promise.all(
      rides.map(async (ride) => {
        let calculatedFare = null;

        try {
          calculatedFare = await calculateRideFare({ ride });
        } catch (err) {
          console.error(`Fare calc failed for ride ${ride.id}:`, err.message);
        }

        return {
          ...ride,
          discountedFare: calculatedFare.totalFare, // ✅ ADD THIS
        };
      }),
    );

    return responseHandler.success(
      res,
      {
        rides: ridesWithCalculatedFare,
        total: totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit),
      },
      successCodes.RIDE_FETCHED,
    );
  } catch (error) {
    console.log("error :", error);
    return handleZodErrors(res, error);
  }
};
const getAllRidesByUserId = async (req, res) => {
  try {
    const { userId } = req.params;
    const { from, to, type } = req.query;

    let whereCondition = {};

    whereCondition.userId = userId;

    // Optional type filter
    if (type) {
      whereCondition.type = type;
    }

    // Optional from-to date filtering
    if (from || to) {
      whereCondition.createdAt = {};

      if (from) {
        whereCondition.createdAt.gte = new Date(from);
      }

      if (to) {
        const toDate = new Date(to);
        toDate.setDate(toDate.getDate() + 1); // Include entire "to" day
        whereCondition.createdAt.lt = toDate;
      }
    }

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const [rides, totalCount] = await Promise.all([
      prisma.rides.findMany({
        where: whereCondition,
        select: {
          id: true,
          userId: true,
          driverId: true,
          type: true,
          status: true,
          paymentMethod: true,
          pickup: true,
          dropoff: true,
          distance: true,
          scheduledAt: true,
          cancelledBy: true,
          rideCancelledAt: true,
          createdAt: true,
          updatedAt: true,
          fare: true,
          isManual: true,
          ride_payment: {
            select: {
              totalFare: true,
            },
          },
          vehicleType: {
            select: {
              for: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.rides.count({ where: whereCondition }),
    ]);

    return responseHandler.success(
      res,
      {
        rides,
        total: totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit),
      },
      successCodes.RIDE_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getAllRidesByDriverId = async (req, res) => {
  try {
    const { driverId } = req.params;
    const { from, to, type } = req.query;

    let whereCondition = {};

    whereCondition.driverId = driverId;

    // Optional type filter
    if (type) {
      whereCondition.type = type;
    }

    // Optional from-to date filtering
    if (from || to) {
      whereCondition.createdAt = {};

      if (from) {
        whereCondition.createdAt.gte = new Date(from);
      }

      if (to) {
        const toDate = new Date(to);
        toDate.setDate(toDate.getDate() + 1); // Include entire "to" day
        whereCondition.createdAt.lt = toDate;
      }
    }

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const [rides, totalCount] = await Promise.all([
      prisma.rides.findMany({
        where: whereCondition,
        select: {
          id: true,
          userId: true,
          driverId: true,
          type: true,
          status: true,
          paymentMethod: true,
          pickup: true,
          dropoff: true,
          distance: true,
          scheduledAt: true,
          cancelledBy: true,
          rideCancelledAt: true,
          createdAt: true,
          updatedAt: true,
          fare: true,
          isManual: true,
          ride_payment: {
            select: {
              totalFare: true,
            },
          },
          vehicleType: {
            select: {
              for: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.rides.count({ where: whereCondition }),
    ]);

    return responseHandler.success(
      res,
      {
        rides,
        total: totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit),
      },
      successCodes.RIDE_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// const getRideDetailsById = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const userLang = res.locals.lang || "en";

//     const ride = await prisma.rides.findUnique({
//       where: { id: BigInt(id) },
//       select: {
//         id: true,
//         userId: true,
//         driverId: true,
//         type: true,
//         status: true,
//         paymentMethod: true,
//         pickup: true,
//         dropoff: true,
//         pickupLat: true,
//         pickupLng: true,
//         dropoffLat: true,
//         dropoffLng: true,
//         fare: true,
//         distance: true,
//         duration: true,
//         scheduledAt: true,
//         acceptedAt: true,
//         discountType: true,
//         arrivedAt: true,
//         rideStartedAt: true,
//         rideEndedAt: true,
//         rideCancelledAt: true,
//         cancelledBy: true,
//         cancellationCharge: true,
//         createdAt: true,
//         updatedAt: true,
//         polyline: true,
//         isManual: true,
//         note: true,
//         isZoneApplied: true,
//         zoneId: true,
//         zoneName: true,
//         zoneMultiplier: true,
//         isSurgeApplied: true,
//         surgeMultiplier: true,
//         surgeReason: true,
//         licensePlate: true,
//         licensePlateLeft: true,
//         licensePlateMiddle: true,
//         licensePlateNumber: true,
//         licensePlateRight: true,
//         colorId: true,
//         modelId: true,
//         makeId: true,

//         company: {
//           select: {
//             id: true,
//             translations: {
//               where: { languageCode: userLang },
//               select: { name: true },
//               take: 1,
//             },
//           },
//         },

//         model: {
//           select: {
//             id: true,
//             translations: {
//               where: { languageCode: userLang },
//               select: { name: true },
//               take: 1,
//             },
//           },
//         },

//         color: {
//           select: {
//             id: true,
//             translations: {
//               where: { languageCode: userLang },
//               select: { name: true },
//               take: 1,
//             },
//           },
//         },

//         ride_status: {
//           select: {
//             id: true,
//             status: true,
//             createdAt: true,
//           },
//         },
//         ride_payment: {
//           select: {
//             id: true,
//             baseFare: true,
//             waitingCharges: true,
//             durationCharges: true,
//             grossFare: true,
//             discountAmount: true,
//             taxAmount: true,
//             taxRate: true,
//             totalFare: true,
//             userPaidFare: true,
//             paymentMethod: true,
//             status: true,
//             zoneMultiplier: true,
//             zoneAmount: true,
//             surgeMultiplier: true,
//             surgeCharges: true,
//             platformEarnings: true,
//             driverEarnings: true,
//             platformCommission: true,
//             platformCommissionRate: true,
//           },
//         },
//         driver: {
//           select: {
//             id: true,
//             firstName: true,
//             lastName: true,
//             profileImg: true,
//             rating: true,
//           },
//         },
//         user: {
//           select: {
//             id: true,
//             firstName: true,
//             lastName: true,
//             profileImg: true,
//             rating: true,
//           },
//         },
//         ride_passengers: {
//           select: {
//             id: true,
//             firstName: true,
//             lastName: true,
//             email: true,
//             countryCode: true,
//             phoneNumber: true,
//             documentType: true,
//             documentId: true,
//           },
//         },

//         rating: {
//           select: {
//             id: true,
//             userRating: true,
//             driverRating: true,
//             userReview: true,
//             driverReview: true,
//           },
//         },
//       },
//     });

//     if (!ride) {
//       return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);
//     }

//     /* ===============================
//        VEHICLE NORMALIZATION
//     =============================== */
//     if (ride.vehicle) {
//       ride.vehicle.make = ride.vehicle.company?.translations?.[0]?.name ?? null;
//       ride.vehicle.model = ride.vehicle.model?.translations?.[0]?.name ?? null;
//       ride.vehicle.color = ride.vehicle.color?.translations?.[0]?.name ?? null;
//     }

//     /* ===============================
//        🔹 EXTENDED PRICING BREAKDOWN
//        (NO EXISTING FIELD TOUCHED)
//     =============================== */
//     const payment = ride.ride_payment || {};

//     ride.pricingBreakdown = {
//       zone: {
//         applied: ride.isZoneApplied ?? false,
//         zoneId: ride.zoneId ?? null,
//         zoneName: ride.zoneName ?? null,
//         multiplier: ride.zoneMultiplier ?? "1",
//         amount: payment.zoneAmount ?? "0",
//       },
//       surge: {
//         applied: ride.isSurgeApplied ?? false,
//         multiplier: ride.surgeMultiplier ?? "1",
//         charges: payment.surgeCharges ?? "0",
//         reason: ride.surgeReason ?? null,
//       },
//       summary: {
//         grossFare: payment.grossFare ?? "0",
//         waitingCharges: payment.waitingCharges ?? "0",
//         zoneAmount: payment.zoneAmount ?? "0",
//         surgeCharges: payment.surgeCharges ?? "0",
//         discountAmount: payment.discountAmount ?? "0",
//         taxRate: payment.taxRate ?? "0",
//         taxAmount: payment.taxAmount ?? "0",
//         totalFare: payment.totalFare ?? "0",
//         userPaidFare: payment.userPaidFare ?? payment.totalFare ?? "0",
//         adminCommision:
//           payment.platformCommission ?? payment.platformCommission ?? "0",
//         adminCommisionRate:
//           payment.platformCommissionRate ??
//           payment.platformCommissionRate ??
//           "0",
//         driverEarnings: payment.driverEarnings ?? payment.driverEarnings ?? "0",
//       },
//     };

//     /* =====================================================
//       🧾 BREAKUP RECEIPT (pricingBreakdown)
//    ===================================================== */
//     const pb = ride.pricingBreakdown;

//     console.log("🧾 RIDE FARE BREAKUP RECEIPT (pricingBreakdown)");
//     console.log("────────────────────────────────");

//     console.log("Ride ID:", ride.id.toString());

//     console.log("────────────────────────────────");
//     console.log("Zone Applied:", pb.zone.applied);
//     console.log("Zone ID:", pb.zone.zoneId);
//     console.log("Zone Name:", pb.zone.zoneName);
//     console.log("Zone Multiplier:", pb.zone.multiplier);
//     console.log("Zone Amount:", Number(pb.zone.amount).toFixed(2));

//     console.log("────────────────────────────────");
//     console.log("Surge Applied:", pb.surge.applied);
//     console.log("Surge Multiplier:", pb.surge.multiplier);
//     console.log("Surge Charges:", Number(pb.surge.charges).toFixed(2));
//     console.log("Surge Reason:", pb.surge.reason);

//     console.log("────────────────────────────────");
//     console.log("Gross Fare:", Number(pb.summary.grossFare).toFixed(2));
//     console.log(
//       "Waiting Charges:",
//       Number(pb.summary.waitingCharges).toFixed(2),
//     );
//     console.log("Zone Charges:", Number(pb.summary.zoneAmount).toFixed(2));
//     console.log("Surge Charges:", Number(pb.summary.surgeCharges).toFixed(2));
//     console.log(
//       "Discount Amount:",
//       Number(pb.summary.discountAmount).toFixed(2),
//     );
//     console.log("Tax Amount:", Number(pb.summary.taxAmount).toFixed(2));
//     console.log("Tax Rate:", Number(pb.summary.taxRate).toFixed(2));

//     console.log("────────────────────────────────");
//     console.log("TOTAL FARE:", Number(pb.summary.totalFare).toFixed(2));
//     console.log("USER PAID:", Number(pb.summary.userPaidFare).toFixed(2));

//     console.log("────────────────────────────────");
//     console.log("Platform Commission Rate (%):", pb.summary.adminCommisionRate);
//     console.log(
//       "Platform Commission:",
//       Number(pb.summary.adminCommision).toFixed(2),
//     );
//     console.log(
//       "Driver Earnings:",
//       Number(pb.summary.driverEarnings).toFixed(2),
//     );

//     console.log("────────────────────────────────");
//     console.log("Reconciliation Check:");

//     const reconstructedFare =
//       Number(pb.summary.grossFare) +
//       Number(pb.summary.zoneAmount) +
//       Number(pb.summary.surgeCharges);

//     console.log(
//       "Gross + Zone + Surge == Fare (before tax)?",
//       Math.abs(
//         reconstructedFare -
//           (Number(ride.fare || 0) - Number(pb.summary.taxAmount || 0)),
//       ) < 0.01,
//     );

//     console.log("────────────────────────────────\n");

//     return responseHandler.success(res, ride, successCodes.RIDE_FETCHED);
//   } catch (error) {
//     return handleZodErrors(res, error);
//   }
// };

const getRideDetailsById = async (req, res) => {
  try {
    const { id } = req.params;
    const userLang = res.locals.lang || "en";

    const ride = await prisma.rides.findUnique({
      where: { id: BigInt(id) },
      select: {
        id: true,
        userId: true,
        driverId: true,
        type: true,
        status: true,
        paymentMethod: true,
        pickup: true,
        dropoff: true,
        pickupLat: true,
        pickupLng: true,
        dropoffLat: true,
        dropoffLng: true,
        fare: true,
        distance: true,
        duration: true,
        scheduledAt: true,
        acceptedAt: true,
        discountType: true,
        arrivedAt: true,
        rideStartedAt: true,
        rideEndedAt: true,
        rideCancelledAt: true,
        cancelledBy: true,
        cancellationCharge: true,
        createdAt: true,
        updatedAt: true,
        polyline: true,
        isManual: true,
        note: true,
        isZoneApplied: true,
        zoneId: true,
        zoneName: true,
        zoneMultiplier: true,
        isSurgeApplied: true,
        surgeMultiplier: true,
        surgeReason: true,
        licensePlate: true,
        licensePlateLeft: true,
        licensePlateMiddle: true,
        licensePlateNumber: true,
        licensePlateRight: true,
        colorId: true,
        modelId: true,
        makeId: true,

        color: {
          select: {
            translations: true,
          },
        },
        company: {
          select: {
            translations: true,
          },
        },
        model: {
          select: {
            translations: true,
          },
        },

        ride_status: {
          select: {
            id: true,
            status: true,
            createdAt: true,
          },
        },
        ride_payment: {
          select: {
            id: true,
            baseFare: true,
            waitingCharges: true,
            durationCharges: true,
            grossFare: true,
            discountAmount: true,
            taxAmount: true,
            taxRate: true,
            totalFare: true,
            userPaidFare: true,
            paymentMethod: true,
            status: true,
            zoneMultiplier: true,
            zoneAmount: true,
            surgeMultiplier: true,
            surgeCharges: true,
            platformEarnings: true,
            driverEarnings: true,
            platformCommission: true,
            platformCommissionRate: true,
          },
        },
        driver: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profileImg: true,
            rating: true,
          },
        },
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profileImg: true,
            rating: true,
          },
        },
        ride_passengers: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            countryCode: true,
            phoneNumber: true,
            documentType: true,
            documentId: true,
          },
        },

        vehicle: {
          select: {
            id: true,
            licensePlate: true,
            licensePlateLeft: true,
            licensePlateMiddle: true,
            licensePlateNumber: true,
            licensePlateRight: true,
            licensePlateType: true,
            year: true,
            company: {
              select: {
                translations: {
                  where: { languageCode: userLang },
                  select: { name: true },
                  take: 1,
                },
              },
            },
            model: {
              select: {
                translations: {
                  where: { languageCode: userLang },
                  select: { name: true },
                  take: 1,
                },
              },
            },
            color: {
              select: {
                translations: {
                  where: { languageCode: userLang },
                  select: { name: true },
                  take: 1,
                },
              },
            },
          },
        },

        rating: {
          select: {
            id: true,
            userRating: true,
            driverRating: true,
            userReview: true,
            driverReview: true,
          },
        },
      },
    });

    console.log("rrrrrrrrride", ride);

    if (!ride) {
      return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);
    }

    /* ===============================
       VEHICLE NORMALIZATION
    =============================== */
    // if (ride.vehicle) {
    //   ride.vehicle.make = ride.vehicle.company?.translations?.[0]?.name ?? null;
    //   ride.vehicle.model = ride.vehicle.model?.translations?.[0]?.name ?? null;
    //   ride.vehicle.color = ride.vehicle.color?.translations?.[0]?.name ?? null;
    // }

    /* ===============================
   VEHICLE DATA FROM RIDE TABLE
=============================== */

    const vehicleRel = ride.vehicle || {};
    // console.log("rideLicensePlate", ride.licensePlate);
    // console.log("vichleLicensePlate", vehicleRel.licensePlate);

    ride.vehicle = {
      // 🚗 License Plate (priority: ride → fallback: vehicle)
      licensePlate: ride.licensePlate ?? vehicleRel.licensePlate ?? null,

      licensePlateLeft:
        ride.licensePlateLeft ?? vehicleRel.licensePlateLeft ?? null,

      licensePlateMiddle:
        ride.licensePlateMiddle ?? vehicleRel.licensePlateMiddle ?? null,

      licensePlateNumber:
        ride.licensePlateNumber ?? vehicleRel.licensePlateNumber ?? null,

      licensePlateRight:
        ride.licensePlateRight ?? vehicleRel.licensePlateRight ?? null,

      // 🏷 IDs (priority: ride → fallback: vehicle)
      makeId: ride.makeId ?? vehicleRel.companyId ?? null,
      modelId: ride.modelId ?? vehicleRel.modelId ?? null,
      colorId: ride.colorId ?? vehicleRel.colorId ?? null,

      // 🧾 Names (priority: ride translations → fallback: vehicle translations)
      make:
        ride.company?.translations?.[0]?.name ??
        vehicleRel.company?.translations?.[0]?.name ??
        null,

      model:
        ride.model?.translations?.[0]?.name ??
        vehicleRel.model?.translations?.[0]?.name ??
        null,

      color:
        ride.color?.translations?.[0]?.name ??
        vehicleRel.color?.translations?.[0]?.name ??
        null,

      // optional extras
      year: vehicleRel.year ?? null,
    };

    /* ===============================
       🔹 EXTENDED PRICING BREAKDOWN
       (NO EXISTING FIELD TOUCHED)
    =============================== */
    const payment = ride.ride_payment || {};

    console.log("rideVichle", ride.vehicle);

    ride.pricingBreakdown = {
      zone: {
        applied: ride.isZoneApplied ?? false,
        zoneId: ride.zoneId ?? null,
        zoneName: ride.zoneName ?? null,
        multiplier: ride.zoneMultiplier ?? "1",
        amount: payment.zoneAmount ?? "0",
      },
      surge: {
        applied: ride.isSurgeApplied ?? false,
        multiplier: ride.surgeMultiplier ?? "1",
        charges: payment.surgeCharges ?? "0",
        reason: ride.surgeReason ?? null,
      },
      summary: {
        grossFare: payment.grossFare ?? "0",
        waitingCharges: payment.waitingCharges ?? "0",
        zoneAmount: payment.zoneAmount ?? "0",
        surgeCharges: payment.surgeCharges ?? "0",
        discountAmount: payment.discountAmount ?? "0",
        taxRate: payment.taxRate ?? "0",
        taxAmount: payment.taxAmount ?? "0",
        totalFare: payment.totalFare ?? "0",
        userPaidFare: payment.userPaidFare ?? payment.totalFare ?? "0",
        adminCommision:
          payment.platformCommission ?? payment.platformCommission ?? "0",
        adminCommisionRate:
          payment.platformCommissionRate ??
          payment.platformCommissionRate ??
          "0",
        driverEarnings: payment.driverEarnings ?? payment.driverEarnings ?? "0",
      },
    };

    /* =====================================================
      🧾 BREAKUP RECEIPT (pricingBreakdown)
   ===================================================== */
    const pb = ride.pricingBreakdown;

    console.log("🧾 RIDE FARE BREAKUP RECEIPT (pricingBreakdown)");
    console.log("────────────────────────────────");

    console.log("Ride ID:", ride.id.toString());

    console.log("────────────────────────────────");
    console.log("Zone Applied:", pb.zone.applied);
    console.log("Zone ID:", pb.zone.zoneId);
    console.log("Zone Name:", pb.zone.zoneName);
    console.log("Zone Multiplier:", pb.zone.multiplier);
    console.log("Zone Amount:", Number(pb.zone.amount).toFixed(2));

    console.log("────────────────────────────────");
    console.log("Surge Applied:", pb.surge.applied);
    console.log("Surge Multiplier:", pb.surge.multiplier);
    console.log("Surge Charges:", Number(pb.surge.charges).toFixed(2));
    console.log("Surge Reason:", pb.surge.reason);

    console.log("────────────────────────────────");
    console.log("Gross Fare:", Number(pb.summary.grossFare).toFixed(2));
    console.log(
      "Waiting Charges:",
      Number(pb.summary.waitingCharges).toFixed(2),
    );
    console.log("Zone Charges:", Number(pb.summary.zoneAmount).toFixed(2));
    console.log("Surge Charges:", Number(pb.summary.surgeCharges).toFixed(2));
    console.log(
      "Discount Amount:",
      Number(pb.summary.discountAmount).toFixed(2),
    );
    console.log("Tax Amount:", Number(pb.summary.taxAmount).toFixed(2));
    console.log("Tax Rate:", Number(pb.summary.taxRate).toFixed(2));

    console.log("────────────────────────────────");
    console.log("TOTAL FARE:", Number(pb.summary.totalFare).toFixed(2));
    console.log("USER PAID:", Number(pb.summary.userPaidFare).toFixed(2));

    console.log("────────────────────────────────");
    console.log("Platform Commission Rate (%):", pb.summary.adminCommisionRate);
    console.log(
      "Platform Commission:",
      Number(pb.summary.adminCommision).toFixed(2),
    );
    console.log(
      "Driver Earnings:",
      Number(pb.summary.driverEarnings).toFixed(2),
    );

    console.log("────────────────────────────────");
    console.log("Reconciliation Check:");

    const reconstructedFare =
      Number(pb.summary.grossFare) +
      Number(pb.summary.zoneAmount) +
      Number(pb.summary.surgeCharges);

    console.log(
      "Gross + Zone + Surge == Fare (before tax)?",
      Math.abs(
        reconstructedFare -
          (Number(ride.fare || 0) - Number(pb.summary.taxAmount || 0)),
      ) < 0.01,
    );

    console.log("────────────────────────────────\n");

    return responseHandler.success(res, ride, successCodes.RIDE_FETCHED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const startOrStopAcceptingRides = async (req, res) => {
  try {
    const { id } = req.user;
    const { status, rideMode, vehicleTypeId } = req.body; // rideMode can be 'normal', 'shared', or 'food'
    const userLang = res.locals.lang || "en";

    if (status === undefined || status === null || status === "") {
      return responseHandler.error(res, errorCodes.BAD_REQUEST, "Status is required");
    }

    if (typeof status !== "boolean") {
      return responseHandler.error(res, errorCodes.BAD_REQUEST);
    }

    const activeSub = await prisma.userSubscription.findFirst({
      where: {
        userId: BigInt(id),
        isActive: true,
        planStatus: "active",
        endDate: { gte: dayjs().toDate() },
      },
      select: { id: true },
    });

    if (!activeSub && status === true) {
      return responseHandler.error(res, successCodes.SUBSCRIPTION_NOT_ACTIVE);
    }

    if (status === true && !rideMode) {
      return responseHandler.error(res, errorCodes.BAD_REQUEST, "Ride mode is required when going online");
    }

    const normalizedRideMode = String(rideMode).toLowerCase(); // 'normal', 'shared', or 'food'
    const isSharingMode = normalizedRideMode === "shared";

    /* =================================================================
       🟢 FLOW A: GOING ONLINE (status === true)
    ================================================================= */
    if (status) {
      // Fetch details including driver services setup matrix
      const detail = await prisma.profiles.findUnique({
        where: { id: BigInt(id) },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          profileImg: true,
          driverServices: true, // Read approved array from DB
          Vehicles: {
            where: vehicleTypeId ? { vehicleTypeId: BigInt(vehicleTypeId) } : {},
            select: {
              id: true,
              maxRiders: true,
              licensePlate: true,
              company: {
                select: {
                  translations: { where: { languageCode: userLang }, select: { name: true }, take: 1 },
                },
              },
              vehicleType: {
                select: {
                  id: true,
                  for: true,
                  translations: { where: { languageCode: userLang }, select: { name: true }, take: 1 },
                },
              },
              model: {
                select: {
                  translations: { where: { languageCode: userLang }, select: { name: true }, take: 1 },
                },
              },
              color: {
                select: {
                  translations: { where: { languageCode: userLang }, select: { name: true }, take: 1 },
                },
              },
            },
          },
        },
      });

      if (!detail || !detail.Vehicles || detail.Vehicles.length === 0) {
        return responseHandler.error(res, errorCodes.VEHICLE_NOT_FOUND);
      }

      const vehicle = Array.isArray(detail.Vehicles) ? detail.Vehicles[0] : detail.Vehicles;
      
      const vehicleTypeName = vehicle.vehicleType?.translations?.[0]?.name || null;
      const vehicleMakeName = vehicle.company?.translations?.[0]?.name || null;
      const vehicleModelName = vehicle.model?.translations?.[0]?.name || null;
      const vehicleColorName = vehicle.color?.translations?.[0]?.name || null;

      // Map the selection to what the georadius background workers expect
      let mappedWorkerRideType = "normal";
      if (normalizedRideMode === "food") mappedWorkerRideType = "food";
      if (normalizedRideMode === "shared") mappedWorkerRideType = "shared";
      if (normalizedRideMode === "normal") mappedWorkerRideType = "standard"; // Pure taxi match routing

      // Update approved services array to ensure current selection exists inside it
      let updatedServicesArray = [...(detail.driverServices || [])];
      // Map 'normal'/'shared' back to standard "taxi" array key descriptor
      const approvedKeyWord = normalizedRideMode === "food" ? "food" : "taxi";
      if (!updatedServicesArray.includes(approvedKeyWord)) {
        updatedServicesArray.push(approvedKeyWord);
      }

      /* 1. PERSIST INTEGRATED DB PROFILES STATE */
      await prisma.profiles.update({
        where: { id: BigInt(id) },
        data: {
          currentMode: approvedKeyWord, // e.g. "food" or "taxi"
          driverServices: { set: updatedServicesArray }
        }
      });

      const sessionPayload = {
        driverId: BigInt(detail.id),
        fullName: `${detail.firstName} ${detail.lastName}`,
        profileImage: detail.profileImg,
        vehicleId: BigInt(vehicle.id),
        vehicleTypeId: BigInt(vehicle.vehicleType.id),
        vehicleType: vehicleTypeName,
        vehicleNumber: vehicle.licensePlate,
        vehicleTypeFor: vehicle.vehicleType.for,
        vehicleModel: vehicleModelName,
        vehicleColor: vehicleColorName,
        vehicleMake: vehicleMakeName,
        status: "available",
        currentRideType: mappedWorkerRideType, 
        availableSeats: normalizedRideMode === "food" ? "0" : `${vehicle.maxRiders}`,
        isLocked: false,
        isSharingRideMode: isSharingMode,
      };

      await prisma.driverSession.upsert({
        where: { driverId: BigInt(detail.id) },
        update: sessionPayload,
        create: sessionPayload,
      });

      /* 2. PERSIST LIVE REDIS DISPATCH FLAGS */
      const redisPayload = {
        driverId: String(detail.id),
        fullName: `${detail.firstName} ${detail.lastName}`,
        profile: detail.profileImg || "",
        vehicleId: `${vehicle.id}`,
        vehicleTypeId: `${vehicle.vehicleType.id}`,
        vehicleType: vehicleTypeName || "",
        vehicleNumber: vehicle.licensePlate || "",
        vehicleTypeFor: vehicle.vehicleType.for || "",
        status: "available",
        currentRideType: mappedWorkerRideType, // Evaluated by background queue worker
        currentMode: approvedKeyWord,         // String tracking reference
        rideMode: normalizedRideMode,
        available_seats: normalizedRideMode === "food" ? "0" : String(vehicle.maxRiders),
        isLocked: "false",
        isSharingRideMode: String(isSharingMode),
      };

      await redis.hset(`${id}`, redisPayload);
      await redis.hset(`driver:${id}`, redisPayload); // Set safety duplicate copy layout

      return responseHandler.success(res, {}, successCodes.DRIVER_STARTED_ACCEPTING_RIDES);
    } 
    
    /* =================================================================
       🔴 FLOW B: GOING OFFLINE (status === false)
    ================================================================= */
    else {
      const detail = await prisma.profiles.findUnique({
        where: { id: BigInt(id) },
        select: {
          id: true,
          Vehicles: { select: { vehicleTypeId: true } },
        },
      });

      if (!detail || !detail.Vehicles) {
        return responseHandler.error(res, errorCodes.VEHICLE_NOT_FOUND);
      }

      const vehicle = Array.isArray(detail.Vehicles) ? detail.Vehicles[0] : detail.Vehicles;
      const cachedVehicleTypeId = vehicle.vehicleTypeId;

      // Read state directly from Redis hash BEFORE flushing out references
      const currentActiveRideType = (await redis.hget(`${id}`, "currentRideType")) || "normal";

      // Dynamically target exactly what Geo Spatial key needs removal cleanup 
      const geoKey = currentActiveRideType === "food" 
        ? `vehicle:food` 
        : `vehicle:${currentActiveRideType === "shared" ? "shared" : "normal"}:${cachedVehicleTypeId}`;

      // Purge driver from active geospatial indexes and sessions parallelly
      await Promise.all([
        redis.zrem(geoKey, `${id}`),
        redis.del(`${id}`),
        redis.del(`driver:${id}`),
        redis.del(`driver:locked:${id}`),
        redis.del(`driver:prev_h3:${id}`),
      ]);

      await prisma.driverSession.deleteMany({
        where: { driverId: BigInt(detail.id) },
      });

      return responseHandler.success(res, {}, successCodes.DRIVER_STOPPED_ACCEPTING_RIDES);
    }
  } catch (error) {
    console.error("Error in startOrStopAcceptingRides:", error);
    return handleZodErrors(res, error);
  }
};
// const startOrStopAcceptingRides = async (req, res) => {
//   try {
//     const { id } = req.user;
//     const { status, rideMode, vehicleTypeId } = req.body;
//     const userLang = res.locals.lang || "en";

//     if (status === undefined || status === null || status === "") {
//       return responseHandler.error(
//         res,
//         errorCodes.BAD_REQUEST,
//         "Status is required",
//       );
//     }

//     const activeSub = await prisma.userSubscription.findFirst({
//       where: {
//         userId: BigInt(id),
//         isActive: true,
//         planStatus: "active",
//         endDate: { gte: dayjs().toDate() },
//       },
//       select: {
//         id: true,
//         planName: true,
//         planPrice: true,
//         durationType: true,
//         duration: true,
//         startDate: true,
//         endDate: true,
//       },
//     });

//     if (!activeSub && status == true) {
//       return responseHandler.error(res, successCodes.SUBSCRIPTION_NOT_ACTIVE);
//     }

//     if (status === true && !rideMode) {
//       return responseHandler.error(res, errorCodes.BAD_REQUEST);
//     }

//     if (typeof status !== "boolean") {
//       return responseHandler.error(res, errorCodes.BAD_REQUEST);
//     }

//     // const isSharingMode = rideMode === "shared";
//     const isSharingMode = rideMode === "shared";

//     if (status) {
//       // ✅ Fetch driver + vehicles
//       const detail = await prisma.profiles.findUnique({
//         where: { id: BigInt(id) },
//         select: {
//           id: true,
//           firstName: true,
//           lastName: true,
//           profileImg: true,
//           Vehicles: {
//             where: vehicleTypeId
//               ? { vehicleTypeId: BigInt(vehicleTypeId) }
//               : {},
//             select: {
//               id: true,
//               // model: true,
//               maxRiders: true,
//               licensePlate: true,
//               company: {
//                 select: {
//                   translations: {
//                     where: { languageCode: userLang },
//                     select: { name: true },
//                     take: 1,
//                   },
//                 },
//               },
//               vehicleType: {
//                 select: {
//                   id: true,
//                   for: true,
//                   translations: {
//                     where: { languageCode: userLang },
//                     select: { name: true },
//                     take: 1,
//                   },
//                 },
//               },
//               model: {
//                 select: {
//                   id: true,
//                   translations: {
//                     where: { languageCode: userLang },
//                     select: { name: true },
//                     take: 1,
//                   },
//                 },
//               },
//               color: {
//                 select: {
//                   id: true,
//                   translations: {
//                     where: { languageCode: userLang },
//                     select: { name: true },
//                     take: 1,
//                   },
//                 },
//               },
//             },
//           },
//         },
//       });

//       console.log("vehicle : ", detail);

//       if (!detail || !detail?.Vehicles) {
//         return responseHandler.error(res, errorCodes.VEHICLE_NOT_FOUND);
//       }

//       const vehicle = detail.Vehicles; // pick the first vehicle (or apply selection logic)
//       const vehicleTypeName =
//         vehicle.vehicleType.translations?.[0]?.name || null;
//       const vehicleMakeName = vehicle.company?.translations?.[0]?.name || null;
//       const vehicleModelName = vehicle.model?.translations?.[0]?.name || null;
//       const vehicleColorName = vehicle.color?.translations?.[0]?.name || null;

//       console.log("vehicleMakeName", vehicleMakeName);
//       console.log("vehicleTypeName", vehicleTypeName);

//       // ✅ Upsert driver session
//       const driverSession = await prisma.driverSession.upsert({
//         where: { driverId: BigInt(detail.id) },
//         update: {
//           driverId: BigInt(detail.id),
//           fullName: `${detail.firstName} ${detail.lastName}`,
//           profileImage: detail.profileImg,
//           vehicleId: BigInt(vehicle.id),
//           vehicleTypeId: BigInt(vehicle.vehicleType.id),
//           vehicleType: vehicleTypeName,
//           vehicleNumber: vehicle.licensePlate,
//           vehicleTypeFor: vehicle.vehicleType.for,
//           vehicleModel: vehicleModelName,
//           vehicleColor: vehicleColorName,
//           vehicleMake: vehicleMakeName,
//           status: "available",
//           currentRideType: `${rideMode}`,
//           availableSeats: `${vehicle.maxRiders}`,
//           isLocked: false,
//           isSharingRideMode: isSharingMode,
//         },
//         create: {
//           driverId: BigInt(detail.id),
//           fullName: `${detail.firstName} ${detail.lastName}`,
//           profileImage: detail.profileImg,
//           vehicleId: BigInt(vehicle.id),
//           vehicleTypeId: BigInt(vehicle.vehicleType.id),
//           vehicleType: vehicleTypeName,
//           vehicleNumber: vehicle.licensePlate,
//           vehicleTypeFor: vehicle.vehicleType.for,
//           vehicleModel: vehicleModelName,
//           vehicleColor: vehicleColorName,
//           vehicleMake: vehicleMakeName,
//           status: "available",
//           currentRideType: `${rideMode}`,
//           availableSeats: `${vehicle.maxRiders}`,
//           isLocked: false,
//           isSharingRideMode: isSharingMode,
//         },
//       });

//       // ✅ Cache in Redis
//       const redisPayload = {
//         driverId: String(detail.id),
//         fullName: `${detail.firstName} ${detail.lastName}`,
//         profile: detail.profileImg,
//         vehicleId: `${vehicle.id}`,
//         vehicleTypeId: `${vehicle.vehicleType.id}`,
//         vehicleType: vehicleTypeName,
//         vehicleNumber: vehicle.licensePlate,
//         vehicleTypeFor: vehicle.vehicleType.for,
//         vehicleModel: vehicleModelName,
//         vehicleColor: vehicleColorName,
//         vehicleMake: vehicleMakeName,
//         status: "available",
//         currentRideType: `${rideMode}`,
//         available_seats: String(vehicle.maxRiders),
//         isLocked: "false",
//         isSharingRideMode: String(isSharingMode),
//       };

//       console.log("driverSession : ", driverSession);

//       await redis.hset(`${id}`, redisPayload);

//       return responseHandler.success(
//         res,
//         {},
//         successCodes.DRIVER_STARTED_ACCEPTING_RIDES,
//       );
//     } else {
//       // ✅ Stop accepting rides
//       const detail = await prisma.profiles.findUnique({
//         where: { id: BigInt(id) },
//         select: {
//           id: true,
//           Vehicles: {
//             select: { vehicleTypeId: true },
//           },
//         },
//       });

//       if (!detail || !detail?.Vehicles) {
//         return responseHandler.error(res, errorCodes.VEHICLE_NOT_FOUND);
//       }

//       const vehicleTypeId = detail.Vehicles.vehicleTypeId;

//       await Promise.all([
//         redis.zrem(`vehicle:${rideMode}:${vehicleTypeId}`, `${id}`),
//         redis.del(`${id}`),
//       ]);

//       await prisma.driverSession.deleteMany({
//         where: { driverId: BigInt(detail.id) },
//       });

//       return responseHandler.success(
//         res,
//         {},
//         successCodes.DRIVER_STOPPED_ACCEPTING_RIDES,
//       );
//     }
//   } catch (error) {
//     console.error("Error in startOrStopAcceptingRides:", error);
//     return handleZodErrors(res, error);
//   }
// };

const getDriverSession = async (req, res) => {
  try {
    const { id } = req.user;

    if (!id) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const driverSession = await prisma.driverSession.findUnique({
      where: { driverId: id },
    });

    if (!driverSession) {
      return responseHandler.success(
        res,
        {},
        errorCodes.DRIVER_SESSION_NOT_FOUND,
      );
    }

    /* ===============================
       🔍 CHECK PREVIOUS REDIS STATE
    =============================== */
    const previousStatus = await redis.hget(`${id}`, "status");
    const previousH3 = await redis.hget(`${id}`, "h3");

    /* ===============================
       🔥 SUPPLY INCREASE (ONLINE)
       Only when driver becomes available
    =============================== */
    if (
      driverSession.status === "available" &&
      driverSession.h3 &&
      previousStatus !== "available"
    ) {
      await increaseSupply(driverSession.h3);
    }

    /* ===============================
       REDIS SESSION PAYLOAD
    =============================== */
    const redisPayload = {
      driverId: `${driverSession.id}`,
      fullName: `${driverSession.fullName}`,
      profile: `${driverSession.profileImage}`,
      vehicleId: `${driverSession.vehicleId}`,
      vehicleTypeId: `${driverSession.vehicleTypeId}`,
      vehicleType: `${driverSession.vehicleType}`,
      vehicleNumber: `${driverSession.vehicleNumber}`,
      vehicleTypeFor: `${driverSession.vehicleTypeFor}`,
      vehicleModel: `${driverSession.vehicleModel}`,
      vehicleMake: `${driverSession.vehicleMake}`,
      status: `${driverSession.status}`,
      currentRideType: `${driverSession.currentRideType}`,
      available_seats: `${driverSession.availableSeats}`,
      isLocked: String(driverSession.isLocked),
      isSharingRideMode: `${driverSession.isSharingRideMode}`,
      h3: `${driverSession.h3 || ""}`,
    };

    await redis.hset(`${id}`, redisPayload);

    return responseHandler.success(
      res,
      redisPayload,
      successCodes.DRIVER_SESSION_FETCHED,
    );
  } catch (error) {
    console.error("getDriverSession error:", error);
    return handleZodErrors(res, error);
  }
};

const saveRideRating = async (req, res) => {
  try {
    const { id, role } = req.user;
    const { rideId } = req.params;
    const { rating, review } = req.body;

    if (!["user", "driver"].includes(role)) {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    if (!rating || rating < 1 || rating > 5) {
      return responseHandler.error(res, errorCodes.INVALID_RATING);
    }

    return prisma.$transaction(async (txn) => {
      // 1️⃣ Fetch ride (SOURCE OF TRUTH)
      const ride = await txn.rides.findUnique({
        where: { id: BigInt(rideId) },
        select: {
          userId: true,
          driverId: true,
        },
      });

      if (!ride) {
        return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);
      }

      // 2️⃣ Determine who is being rated
      const ratedProfileId = role === "user" ? ride.driverId : ride.userId;

      // 3️⃣ Build payload (ALWAYS store BOTH ids)
      const ratingPayload =
        role === "user"
          ? {
              rideId: BigInt(rideId),
              userId: ride.userId,
              driverId: ride.driverId,
              driverRating: rating,
              driverReview: review ?? null,
            }
          : {
              rideId: BigInt(rideId),
              userId: ride.userId,
              driverId: ride.driverId,
              userRating: rating,
              userReview: review ?? null,
            };

      // 4️⃣ Save / Update rating
      await txn.rideRatings.upsert({
        where: { rideId: BigInt(rideId) },
        create: ratingPayload,
        update: ratingPayload,
      });

      // 5️⃣ Select correct column for avg calculation
      const ratingField = role === "user" ? "driverRating" : "userRating";
      const userField = role === "user" ? "driverId" : "userId";

      // 6️⃣ Fetch last 100 ratings
      const ratings = await txn.rideRatings.findMany({
        where: { [userField]: ratedProfileId },
        orderBy: { updatedAt: "desc" },
        take: 100,
        select: { [ratingField]: true },
      });

      // 7️⃣ Calculate average
      const validRatings = ratings
        .map((r) => r[ratingField])
        .filter((v) => v !== null && v !== undefined);

      const avgRating =
        validRatings.length > 0
          ? (
              validRatings.reduce((a, b) => a + Number(b), 0) /
              validRatings.length
            ).toFixed(1)
          : "0.0";

      // 8️⃣ Update profile rating
      await txn.profiles.update({
        where: { id: ratedProfileId },
        data: {
          rating: new Prisma.Decimal(avgRating),
        },
      });

      // 9️⃣ Response
      return responseHandler.success(
        res,
        { rating: avgRating },
        successCodes.RATING_DONE,
      );
    });
  } catch (error) {
    console.error("Save rating error:", error);
    return handleZodErrors(res, error);
  }
};

const payRideFare = async (req, res) => {
  try {
    const { id, role } = req.user;
    const { rideId, paymentMethod } = req.body;

    if (role != "user")
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    if (!rideId) return responseHandler.error(res, errorCodes.RIDE_ID_REQUIRED);
    if (!paymentMethod)
      return responseHandler.error(res, errorCodes.PAYMENT_REQUIRED);

    const rideDetail = await prisma.rides.update({
      where: {
        id: BigInt(rideId),
        userId: BigInt(id),
      },
      data: {
        paymentMethod: paymentMethod,
        ride_payment: {
          update: {
            paymentMethod: paymentMethod,
          },
        },
      },
      select: {
        id: true,
        status: true,
        paymentMethod: true,
        fare: true,
        userId: true,
        driverId: true,
        isGifted: true,
        discountType: true,
        ride_payment: {
          select: {
            id: true,
            status: true,
            paymentMethod: true,
            baseFare: true,
            waitingCharges: true,
            grossFare: true,
            driverEarnings: true,
            platformEarnings: true,
            userPaidFare: true,
            user: {
              select: {
                language: true,
              },
            },
          },
        },
      },
    });

    if (!rideDetail)
      return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);

    if (rideDetail.ride_payment.status == "paid")
      return responseHandler.error(res, errorCodes.RIDE_PAYMENT_ALREADY_PAID);

    // Ride Payment Initiated

    const ridePaymentInitiated = await prisma.ridePayments.update({
      where: {
        rideId: BigInt(rideDetail.id),
      },
      data: {
        status: "initiated",
      },
    });

    if (ridePaymentInitiated) {
      io.to(rideId.toString()).emit("ride:payment:initiated", {
        rideId: rideDetail.id.toString(),
        PaymentStatus: "initiated",
        message: "Ride fare payment initiated",
      });
    }

    /* =====================================================
   🎁 FREE RIDE AUTO PAYMENT
===================================================== */

    let isFreeRide = rideDetail.discountType === "free_ride";

    if (isFreeRide) {
      const updatedRide = await prisma.$transaction(async (txn) => {
        await txn.ridePayments.update({
          where: { rideId: BigInt(rideDetail.id) },
          data: { status: "paid" },
        });

        await txn.profiles.update({
          where: { id: BigInt(rideDetail.driverId) },
          data: {
            totaTrips: { increment: 1 },
          },
        });

        return txn.rides.update({
          where: { id: BigInt(rideDetail.id) },
          data: {
            status: "completed",
            ride_status: {
              create: { status: "completed" },
            },
          },
          include: {
            ride_payment: true,
          },
        });
      });


      io.to(rideId.toString()).emit("ride:payment:success", {
        rideId: updatedRide.id.toString(),
        PaymentStatus: "paid",
        message: "Free ride completed",
        status: "paid",
        grossFare: updatedRide.grossFare,
        userPaidFare: 0,
      });

 
      //    rideId: updatedRideDetail.id.toString(),
      // message: "Payment success",
      // PaymentStatus: updatedRideDetail.ride_payment.status,
      // grossFare: updatedRideDetail.ride_payment.grossFare,
      // userPaidFare: updatedRideDetail.ride_payment.userPaidFare,

      io.to(rideId.toString()).emit("ride:completed", {
        rideId: updatedRide.id.toString(),
        status: updatedRide.status,
        // isManual: updatedRide.isManual,
        rideEndedAt: updatedRide.rideEndedAt,
      });

      return responseHandler.success(
        res,
        updatedRide,
        successCodes.RIDE_FARE_PAID,
      );
    }

    /* =====================================================
   🎁  END FREE RIDE AUTO PAYMENT
      ===================================================== */

    // Check Ride Payment Method

    if (rideDetail.paymentMethod == "cash") {
      console.log("ridePaymentInitiated", ridePaymentInitiated);

      io.to(rideId.toString()).emit("ride:payment:cash", {
        rideId: rideDetail.id.toString(),
        PaymentStatus: ridePaymentInitiated.status,
        grossFare: ridePaymentInitiated.totalFare,
      });

      const driverfcmToken = await getFcmToken(rideDetail.driverId);
      const userfcmToken = await getFcmToken(rideDetail.userId);

      try {
        await notificationQueue.add(
          "fcm-ridepayment-notification",
          {
            fcmToken: driverfcmToken,
            language: rideDetail.user.language,
            rideId: rideDetail.id,
            status: ridePaymentInitiated.status,
            totalFare: ridePaymentInitiated.totalFare,
            paymentMethod: ridePaymentInitiated.paymentMethod,
          },
          {
            jobId: `rp-${ridePaymentInitiated.id}-${Date.now()}`, // Unique job ID
          },
        );
      } catch (notifyErr) {
        console.warn("FCM queue error:", notifyErr.message);
      }
    } else if (rideDetail.paymentMethod == "wallet") {
      prisma.$transaction(async (txn) => {
        // fetch user and driver wallet balance
        const userWallet = await txn.wallets.findUnique({
          where: {
            userId: id,
          },
          select: {
            id: true,
            balance: true,
          },
        });

        const driverWallet = await txn.wallets.findUnique({
          where: {
            userId: rideDetail.driverId,
          },
          select: {
            id: true,
            balance: true,
          },
        });

        if (!userWallet)
          return responseHandler.error(res, errorCodes.WALLET_NOT_FOUND);
        if (!driverWallet)
          return responseHandler.error(res, errorCodes.WALLET_NOT_FOUND);

        // console.log(
        //   "userWallet",
        //   rideDetail.ride_payment.grossFare,
        //   userWallet.balance,
        //   parseFloat(userWallet.balance) <
        //     parseFloat(rideDetail.ride_payment.grossFare),
        //   userWallet.balance < rideDetail.ride_payment.grossFare,
        // );

        console.log(
          "userWallet",
          rideDetail.ride_payment.userPaidFare,
          userWallet.balance,
          parseFloat(userWallet.balance) <
            parseFloat(rideDetail.ride_payment.userPaidFare),
          userWallet.balance < rideDetail.ride_payment.userPaidFare,
        );

        if (
          parseFloat(userWallet.balance) <
          parseFloat(rideDetail.ride_payment.userPaidFare)
        ) {
          const updatedRideDetail = await txn.ridePayments.update({
            where: {
              rideId: BigInt(rideDetail.id),
            },
            data: {
              status: "failed",
            },
          });

          // if (
          //   parseFloat(userWallet.balance) <
          //   parseFloat(rideDetail.ride_payment.grossFare)
          // ) {
          //   const updatedRideDetail = await txn.ridePayments.update({
          //     where: {
          //       rideId: BigInt(rideDetail.id),
          //     },
          //     data: {
          //       status: "failed",
          //     },
          //   });

          io.to(rideId.toString()).emit("ride:payment:failed", {
            rideId: rideDetail.id.toString(),
            PaymentStatus: updatedRideDetail.status,
            message: "Insufficient balance in wallet",
            grossFare: updatedRideDetail.totalFare,
            userPaidFare: updatedRideDetail.userPaidFare,
          });

          return responseHandler.error(res, errorCodes.INSUFFICIENT_FUNDS);
        }

        if (rideDetail.ride_payment.status == "paid")
          return responseHandler.error(
            res,
            errorCodes.RIDE_PAYMENT_ALREADY_PAID,
          );

        // deduct from user wallet

        io.to(rideId.toString()).emit("ride:payment:processing", {
          rideId: rideDetail.id.toString(),
          PaymentStatus: "processing",
          message: "Ride payment processing",
        });

        await txn.wallets.update({
          where: {
            userId: id,
          },
          data: {
            balance: {
              decrement: parseFloat(rideDetail.ride_payment.userPaidFare),
            },
            totalOutflow: {
              decrement: parseFloat(rideDetail.ride_payment.userPaidFare),
            },
            WalletTransactions: {
              create: {
                rideId: rideDetail.id,
                amount: parseFloat(rideDetail.ride_payment.userPaidFare),
                transactionType: "debit",
                source: "ride",
                status: "completed",
              },
            },
          },
        });

        // add to driver wallet
        await txn.wallets.update({
          where: {
            userId: rideDetail.driverId,
          },
          data: {
            balance: {
              increment: rideDetail.ride_payment.driverEarnings,
            },
            totalInflow: {
              increment: rideDetail.ride_payment.driverEarnings,
            },
            WalletTransactions: {
              create: {
                rideId: rideDetail.id,
                amount: rideDetail.ride_payment.driverEarnings,
                transactionType: "credit",
                source: "ride_earning",
                status: "completed",
              },
            },
          },
        });

        await txn.ridePayments.update({
          where: {
            rideId: BigInt(rideDetail.id),
          },
          data: {
            status: "paid",
          },
        });

        await txn.profiles.update({
          where: {
            id: BigInt(rideDetail.driverId),
          },
          data: {
            totaTrips: {
              increment: 1,
            },
          },
        });

        const updatedRideDetail = await txn.rides.update({
          where: { id: BigInt(rideDetail.id) },
          data: {
            status: "completed",
            ride_status: {
              create: { status: "completed" },
            },
          },
          select: {
            id: true,
            rideEndedAt: true,
            status: true,
            ride_payment: true,
          },
        });


        io.to(rideId.toString()).emit("ride:payment:success", {
          rideId: updatedRideDetail.id.toString(),
          message: "Payment success",
          PaymentStatus: updatedRideDetail.ride_payment.status,
          grossFare: updatedRideDetail.ride_payment.grossFare,
          userPaidFare: updatedRideDetail.ride_payment.userPaidFare,
         
        });

        io.to(updatedRideDetail.id.toString()).emit("ride:completed", {
          rideId: updatedRideDetail.id.toString(),
          status: updatedRideDetail.status,
          rideEndedAt: updatedRideDetail.rideEndedAt,
        });
      });
    } else if (rideDetail.paymentMethod == "card") {
      console.log("stc_pay");
    } else {
      console.log("Invalid Payment Method");
      return responseHandler.error(res, errorCodes.INVALID_PAYMENT_METHOD);
    }

    // await paymentQueue.add('payment',{
    //       rideId:rideDetail.id,
    //       driverId:rideDetail.driverId,
    //       userId:rideDetail.userId,
    //       paymentMethod:rideDetail.paymentMethod,
    //       totalFare:rideDetail.fare
    // })

    return responseHandler.success(
      res,
      rideDetail,
      successCodes.RIDE_FARE_PAID,
    );
  } catch (error) {
    console.log("Pay Error : ", error);
    return handleZodErrors(res, error);
  }
};

const getGiftRideData = async (driverId) => {
  const giftPackages = await prisma.captainGiftPackage.groupBy({
    by: ["captainId", "planType"],
    _sum: {
      totalRides: true,
      remainingRides: true,
    },
    where: {
      captainId: driverId,
    },
  });

  const giftData = {
    special: { totalRides: 0, remainingRides: 0 },
    normal: { totalRides: 0, remainingRides: 0 },
  };

  giftPackages.forEach((pkg) => {
    if (pkg.planType === "special") {
      giftData.special.totalRides = pkg._sum.totalRides || 0;
      giftData.special.remainingRides = pkg._sum.remainingRides || 0;
    }

    if (pkg.planType === "normal") {
      giftData.normal.totalRides = pkg._sum.totalRides || 0;
      giftData.normal.remainingRides = pkg._sum.remainingRides || 0;
    }
  });

  return giftData;
};

const handleRideCardPayment = async (data) => {
  const { rideId: rId, userId, tran_status, transactionId } = data;

  const rideDetail = await prisma.rides.findUnique({
    where: {
      id: BigInt(rId),
    },
    include: {
      ride_payment: true,
    },
  });

  if (!rideDetail) {
    throw new CustomError(400, errorCodes.RIDE_DETAIL_NOT_FOUND);
  }

  if (rideDetail.ride_payment.status == "paid") {
    return "ok";
  }

  return await prisma.$transaction(async (txn) => {
    if (tran_status == "A" || tran_status == "paid") {
      // add to driver wallet
      await txn.wallets.update({
        where: {
          userId: rideDetail.driverId,
        },
        data: {
          balance: {
            increment: rideDetail.ride_payment.driverEarnings,
          },
          totalInflow: {
            increment: rideDetail.ride_payment.driverEarnings,
          },
          WalletTransactions: {
            create: {
              rideId: rideDetail.id,
              amount: rideDetail.ride_payment.driverEarnings,
              transactionType: "credit",
              source: "ride_earning",
              status: "completed",
            },
          },
        },
      });

      const updatedRideDetail = await txn.rides.update({
        where: { id: BigInt(rideDetail.id) },
        data: {
          status: "completed",
          ride_status: {
            create: { status: "completed" },
          },
          ride_payment: {
            update: {
              status: "paid",
              transactionId: transactionId,
            },
          },
          driver: {
            update: {
              totaTrips: {
                increment: 1,
              },
            },
          },
        },
        select: {
          id: true,
          rideEndedAt: true,
          status: true,
          ride_payment: true,
        },
      });


      if (updatedRideDetail) {
        io.to(updatedRideDetail.id.toString()).emit("ride:payment:success", {
          rideId: updatedRideDetail.id.toString(),
          message: "Payment Success",
          PaymentStatus: updatedRideDetail.ride_payment.status,
          grossFare: updatedRideDetail.ride_payment.grossFare,
          userPaidFare: updatedRideDetail.ride_payment.userPaidFare,
        });


        io.to(updatedRideDetail.id.toString()).emit("ride:completed", {
          rideId: updatedRideDetail.id.toString(),
          status: updatedRideDetail.status,
          rideEndedAt: updatedRideDetail.rideEndedAt,
        });
      }
    } else {
      const ridePaymentDetail = await txn.ridePayments.update({
        where: {
          id: BigInt(rideDetail.ride_payment.id),
        },
        data: {
          status: "failed",
          transactionId: transactionId,
        },
      });

      if (ridePaymentDetail) {
        io.to(rideDetail.id.toString()).emit("ride:payment:failed", {
          rideId: rideDetail.id.toString(),
          PaymentStatus: ridePaymentDetail.status,
          message: "Failed card transaction",
          grossFare: ridePaymentDetail.grossFare,
          userPaidFare: ridePaymentDetail.userPaidFare,
        });
      }
    }

    return "ok";
  });
};

const changePaymentMethod = async (req, res) => {
  try {
    const { id, role } = req.user;
    const { rideId } = req.params;
    const { paymentMethod } = req.body;

    if (role != "user")
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    if (!rideId) return responseHandler.error(res, errorCodes.RIDE_ID_REQUIRED);

    const rideDetail = await prisma.rides.findUnique({
      where: {
        id: BigInt(rideId),
      },
      select: {
        id: true,
        status: true,
        paymentMethod: true,
        fare: true,
        userId: true,
        driverId: true,
      },
    });

    if (!rideDetail)
      return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);

    await prisma.rides.update({
      where: {
        id: BigInt(rideDetail.id),
        userId: BigInt(id),
      },
      data: {
        paymentMethod: paymentMethod,
        ride_payment: {
          update: {
            paymentMethod: paymentMethod,
          },
        },
      },
    });

    return responseHandler.success(
      res,
      {},
      successCodes.PAYMENT_METHOD_CHANGED,
    );
  } catch (error) {
    console.log(`Change Payment Method Error : `, error);
    return handleZodErrors(res, error);
  }
};

function transformEarnings(data, type) {
  const chartMap = new Map();
  let totalRides = 0n;
  let totalDistance = 0;
  let totalDuration = 0;

  data.forEach(
    ({
      date,
      earning,
      totalRides: rides,
      totalDistance: dist,
      totalDuration: duration,
    }) => {
      const day = dayjs(date);
      let key;

      if (type === "daily") {
        key = day.format("DD-MM-YYYY");
      } else if (type === "weekly") {
        // Align with standard week (starting Monday)
        const startOfWeek = day.startOf("week"); // default Sunday, use .startOf('isoWeek') for Monday
        const endOfWeek = day.endOf("week");
        key = `${startOfWeek.format("DD-MM-YYYY")} - ${endOfWeek.format("DD-MM-YYYY")}`;
      } else if (type === "monthly") {
        key = day.format("YYYY-MM");
      } else {
        key = day.format("YYYY-MM-DD"); // fallback
      }

      if (!chartMap.has(key)) {
        chartMap.set(key, { date: key, earning: 0 });
      }

      chartMap.get(key).earning += parseFloat(earning);
      totalRides += BigInt(rides);
      totalDistance += parseFloat(dist);
      totalDuration += parseInt(duration);
    },
  );

  const chart = Array.from(chartMap.values()).sort((a, b) => {
    const dateA = a.date.includes(" - ") ? a.date.split(" - ")[0] : a.date;
    const dateB = b.date.includes(" - ") ? b.date.split(" - ")[0] : b.date;
    return (
      dayjs(dateA, "DD-MM-YYYY").unix() - dayjs(dateB, "DD-MM-YYYY").unix()
    );
  });

  return {
    chart,
    totalRides: Number(totalRides),
    totalDistance: Number(totalDistance.toFixed(2)),
    totalDuration: Number(totalDuration.toFixed(2)),
  };
}

const getDriverEarningsOptimized = async (
  type,
  startDate,
  endDate,
  driverId,
  isDateRange,
) => {
  // let start = dayjs(startDate || new Date()).startOf('day');
  // let end

  if (!endDate || ["undefined", "null", ""].includes(endDate)) {
    endDate = startDate;
  }

  let start, end;

  console.log("isDateRange1", isDateRange, startDate, endDate);

  if (!isDateRange) {
    if (type === "weekly") {
      start = getStartDate("monthly", startDate);
      end = getEndDate("monthly", endDate);

      // start = dayjs(startDate).startOf('month').toDate();
      // end = dayjs(endDate).endOf('month').toDate();
    } else if (type === "monthly") {
      start = getStartDate("yearly", startDate);
      end = getEndDate("yearly", endDate);

      // start = dayjs(startDate).startOf('year').toDate();
      // end = dayjs(endDate).endOf('year').toDate();
    } else if (type === "daily") {
      start = getStartDate("daily", startDate);
      end = getEndDate("daily", endDate);

      // start = dayjs(startDate).startOf('week').toDate();
      // end = dayjs(endDate).endOf('week').toDate();
      // console.log('startDate',startDate)
      // console.log('endDate',endDate)
    }
  } else {
    start = getStartDate("daily", startDate);
    end = getEndDate("daily", endDate);
  }

  console.log("startDate1", start);
  console.log("endDate1", end);
  console.log("type1", type);

  const payments = await prisma.$queryRaw`
  SELECT 
    DATE(rp."createdAt") AS date,
    SUM(rp."driverEarnings") AS "earning",
    COUNT(r.id) AS "totalRides",
    SUM(r.distance) AS "totalDistance",
    SUM(r.duration) As "totalDuration"
  FROM "RidePayments" AS rp
  JOIN "Rides" AS r ON r.id = rp."rideId"
  WHERE r."driverId" = ${BigInt(driverId)}
    AND r.status = 'completed'
    AND rp.status = 'paid'
    AND r."rideStartedAt" BETWEEN ${new Date(start)} AND ${new Date(end)}
  GROUP BY DATE(rp."createdAt")
  ORDER BY DATE(rp."createdAt")
`;

  const driverWallet = await prisma.wallets.findUnique({
    where: {
      userId: driverId,
    },
    select: {
      id: true,
      totalInflow: true,
    },
  });

  const earnings = transformEarnings(payments, type);

  console.log("payments***************", payments, driverId, start, end);

  return { ...earnings, totalEarning: parseFloat(driverWallet.totalInflow) };
};

const getDriverEarnings = async (req, res) => {
  try {
    const { id } = req.user;
    const { type } = req.query;

    let allowedTypes = ["daily", "weekly", "monthly"];
    let startDate, endDate;
    let isDateRange = false;
    if (!allowedTypes.includes(type)) {
      return responseHandler.error(res, errorCodes.INVALID_TYPE);
    }
    if (!req.query.startDate || !req.query.endDate) {
      startDate = utcTime();
      endDate = utcTime();
    } else {
      isDateRange = true;
      startDate = req.query.startDate;
      endDate = req.query.endDate;
    }
    const earnings = await getDriverEarningsOptimized(
      type,
      startDate,
      endDate,
      id,
      isDateRange,
    );
    return responseHandler.success(
      res,
      earnings.length == 0 ? [] : earnings,
      successCodes.RIDE_EARNINGS_FETCHED,
    );
  } catch (error) {
    console.log("Error fetching driver earnings:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getDriverRidesPaymentHistory = async (req, res) => {
  try {
    const { id, role } = req.user;
    const { from, to, page = 1, limit = 10 } = req.query;

    if (role !== "driver") {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    // Date filter using dayjs
    const createdAtFilter = {};
    // if (from) createdAtFilter.gte = dayjs(from).startOf('day').toDate();
    // if (to) createdAtFilter.lte = dayjs(to).endOf('day').toDate();

    if (from) createdAtFilter.gte = getStartDate("daily", from);
    if (to) createdAtFilter.lte = getEndDate("daily", to);

    const whereClause = {
      driverId: id,
      status: "completed",
      ...(Object.keys(createdAtFilter).length > 0 && {
        ride_payment: {
          is: {
            createdAt: createdAtFilter,
          },
        },
      }),
    };

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    // Run count and data fetch in parallel
    const [rides, totalCount] = await Promise.all([
      prisma.rides.findMany({
        where: whereClause,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          createdAt: true,
          updatedAt: true,
          ride_payment: {
            select: {
              id: true,
              paymentMethod: true,
              grossFare: true,
              totalFare: true,
              driverEarnings: true,
              status: true,
              createdAt: true,
              updatedAt: true,
            },
          },
        },
      }),
      prisma.rides.count({ where: whereClause }),
    ]);

    console.log("Ride PAyment History : ", rides);

    return responseHandler.success(
      res,
      {
        data: rides,
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / limit),
      },
      successCodes.RIDE_EARNINGS_FETCHED,
    );
  } catch (error) {
    console.error("Error fetching driver earnings:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const sendRideMessage = async (req, res) => {
  try {
    const { id } = req.user;
    const validatedBody = rideChatSchema.parse({ ...req.body, senderId: id });
    const message = await prisma.rideChat.create({
      data: validatedBody,
    });
    console.log("rideID Chat", validatedBody.rideId.toString());
    io.to(validatedBody.rideId.toString()).emit(
      "ride:message:receive",
      message,
    );

    responseHandler.success(res, {}, successCodes.MESSAGE_SENT);
  } catch (error) {
    console.log("error : ", error);
    return responseHandler.error(res, error);
  }
};

const getRideMessages = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const { rideId } = req.params;

    if (!rideId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const rideIdBigInt = BigInt(rideId);
    const pageNumber = parseInt(page);
    const limitNumber = parseInt(limit);
    const skip = (pageNumber - 1) * limitNumber;

    const [messages, totalCount] = await Promise.all([
      prisma.rideChat.findMany({
        where: { rideId: rideIdBigInt },
        orderBy: { createdAt: "desc" },
        skip,
        take: limitNumber,
      }),
      prisma.rideChat.count({
        where: { rideId: rideIdBigInt },
      }),
    ]);

    return responseHandler.success(res, {
      data: messages,
      total: totalCount,
      page: pageNumber,
      limit: limitNumber,
      totalPages: Math.ceil(totalCount / limitNumber),
    });
  } catch (error) {
    console.error("getRideMessages error:", error);
    return responseHandler.error(res, error);
  }
};

const getRidesEarningsSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    let start, end;

    if (startDate && endDate) {
      // Validate and parse dates
      if (
        !dayjs(startDate, "YYYY-MM-DD", true).isValid() ||
        !dayjs(endDate, "YYYY-MM-DD", true).isValid()
      ) {
        return res
          .status(400)
          .json({ message: "Invalid date format. Use YYYY-MM-DD." });
      }

      start = dayjs.utc(startDate).startOf("day").toDate();
      end = dayjs.utc(endDate).endOf("day").toDate();
    } else {
      // Default: current month
      start = dayjs.utc().startOf("month").toDate(); // → 2025-07-01T00:00:00.000Z
      end = dayjs.utc().endOf("month").toDate(); // → 2025-07-31T23:59:59.999Z
    }

    const data = await prisma.rideDailyEarnings.findMany({
      where: {
        summaryDate: {
          gte: start,
          lte: end,
        },
      },
      orderBy: {
        summaryDate: "asc",
      },
    });

    return responseHandler.success(
      res,
      {
        range: {
          from: dayjs(start).format("YYYY-MM-DD"),
          to: dayjs(end).format("YYYY-MM-DD"),
        },
        totalDays: data.length,
        data,
      },
      successCodes.RIDE_SUMMARY_FETCHED,
    );
  } catch (error) {
    console.error("❌ Error in getRideSummary:", error);
    return responseHandler.error(res, errorCodes.RIDE_SUMMARY_FETCH_FAILED);
  }
};

const expireRide = async (req, res) => {
  try {
    const { rides } = req.body;
    const now = utcTime();

    await prisma.rides.updateMany({
      where: {
        id: { in: rides },
      },
      data: {
        status: "expired",
        cancelledBy: "system",
        rideCancelledAt: now,
      },
    });

    return responseHandler.success(res, {}, successCodes.RIDES_EXPIRED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const generateLiveTrackingURL = async (req, res) => {
  try {
    const { rideId } = req.params;

    const payload = {
      rideId: BigInt(rideId),
      role: "guest",
    };
    const shortLivToken = generateShortToken(payload);

    let liveTracking = `${process.env.LIVE_TRACKING_URL}/${rideId}?token=${shortLivToken}`;

    return responseHandler.success(
      res,
      { url: liveTracking },
      successCodes.LIVE_TRACKING,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const giftRideDetailByRideID = async (req, res) => {
  try {
    const { rideId } = req.params;

    /* ===============================
       1️⃣ FETCH RIDE (NO UPDATE)
    =============================== */
    const rideDetail = await prisma.rides.findUnique({
      where: {
        id: BigInt(rideId),
      },
      select: {
        id: true,
        status: true,
        paymentMethod: true,
        fare: true,
        userId: true,
        driverId: true,
        isGifted: true,
        discountType: true,
        ride_payment: {
          select: {
            id: true,
            status: true,
            paymentMethod: true,
            baseFare: true,
            waitingCharges: true,
            grossFare: true,
            driverEarnings: true,
            platformEarnings: true,
            userPaidFare: true,
            user: {
              select: {
                language: true,
              },
            },
          },
        },
      },
    });

    /* ===============================
       2️⃣ VALIDATION
    =============================== */
    if (!rideDetail) {
      return responseHandler.error(res, errorCodes.RIDE_NOT_FOUND);
    }

    /* ===============================
       3️⃣ GET GIFT DATA
    =============================== */
    const giftData = await getGiftRideData(rideDetail.driverId);

    /* ===============================
       4️⃣ RESPONSE
    =============================== */
    const rideData = {
      rideId: rideDetail.id.toString(),
      isGiftedRideUsed: rideDetail.isGifted,
      giftData: giftData,
    };

    return responseHandler.success(
      res,
      rideData,
      successCodes.GIFT_RIDE_DETAILS_FETCHED // better code
    );

  } catch (error) {
    console.error("giftRideDetailByRideID error:", error);
    return handleZodErrors(res, error);
  }
};

export default {
  createManualRide,
  driverArriving,
  driverArrived,
  startRide,
  cancelByUser,
  cancelByDriver,
  endRide,
  cashCollected,
  createRideRequest,
  acceptRideRequest,
  getAllRides,
  getActiveRide,
  getRideDetailsById,
  startOrStopAcceptingRides,
  getAllRidesByUserId,
  getAllRidesByDriverId,
  cancleRequestedRide,
  saveRideRating,
  payRideFare,
  changePaymentMethod,
  getDriverEarnings,
  getDriverRidesPaymentHistory,
  sendRideMessage,
  getRideMessages,
  retryRideRequest,
  getDriverSession,
  getRidesEarningsSummary,
  expireRide,
  handleRideCardPayment,
  generateLiveTrackingURL,
  getManualRideEstimate,
  giftRideDetailByRideID,
};
