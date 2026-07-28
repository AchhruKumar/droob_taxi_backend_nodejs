import dayjs from "dayjs";
// cron/waslEligibilityRunner.js
import prisma from "../database/db.js";
import waslAxios from "../utils/waslAxios.js";
import { sendWaslVerificationPushNotification } from "../utils/firebaseFunction.js";
import { notificationQueue } from "../queues/index.js";
import utc from "dayjs/plugin/utc.js";

dayjs.extend(utc); // :point_left: ADD THIS LINE HERE
const BATCH_SIZE = 50; // Safe & scalable

const parseWaslDate = (val) => {
  if (!val) return null;
  return new Date(val.replaceAll("/", "-"));
};

export const runWaslEligibilityCron = async ({ mode }) => {
  const baseWhere = {
    roleName: "driver",
    waslSubmission: true,
    nationalId: { not: null },
    auth: {
      deletedAt: null,
      isDeleted: false,
      isBlocked: false,
    },
    Vehicles: {
      sequenceNumber: { not: null },
    },
  }; // :new: INITIAL CHECK (new drivers)

  if (mode === "initial") {
    baseWhere.waslEligibilityExpiry = null;
  } // :new: EXPIRY CHECK (≤ 30 days)

  if (mode === "expiry") {
    baseWhere.waslEligibilityExpiry = {
      lte: dayjs.utc().add(30, "day").toDate(),
    };
  }

  const drivers = await prisma.profiles.findMany({
    where: baseWhere,
    select: {
      id: true,
      nationalId: true,
      firstName: true,
      lastName: true,
      language: true,
      Vehicles: {
        select: {
          id: true,
          sequenceNumber: true,
        },
      },
      FCMToken: {
        select: {
          token: true,
        },
      },
    },
  });

  if (!drivers.length) {
    console.log(`:information_source: No drivers found (mode=${mode})`);
    return;
  }

  for (let i = 0; i < drivers.length; i += BATCH_SIZE) {
    await processEligibilityBatch(drivers.slice(i, i + BATCH_SIZE));
  }
};

const processEligibilityBatch = async (drivers) => {
  if (drivers.length === 0) return;

  try {
    const payload = {
      driverIds: drivers.map((d) => ({ id: d.nationalId })),
    };

    const response = await waslAxios.post("/drivers/eligibility", payload); // Success! Update all drivers in this current subset

    await applyEligibilityUpdates(response.data, drivers);
    console.log(
      `:white_check_mark: Successfully processed batch of ${drivers.length}`,
    );
  } catch (err) {
    const errorMsg = err.response?.data?.resultMsg || ""; // Check if the error specifies an index, e.g., "driverIds[12].id invalid"

    const indexMatch = errorMsg.match(/driverIds\[(\d+)\]/);

    if (err.response?.status === 400 && indexMatch) {
      const failedIndex = parseInt(indexMatch[1], 10);
      const failedDriver = drivers[failedIndex];

      console.warn(
        `:warning: Driver at index ${failedIndex} (${failedDriver.nationalId}) is invalid. Removing and retrying remaining ${drivers.length - 1}...`,
      ); // 1. Remove the specific failed driver from the array

      const remainingDrivers = drivers.filter(
        (_, index) => index !== failedIndex,
      ); // 2. Log the failure for the specific driver (you might want to save this to a DB)

      console.error(
        `:x: Driver ${failedDriver.nationalId} rejected: ${errorMsg}`,
      ); // 3. Recurse with the cleaned list

      return processEligibilityBatch(remainingDrivers);
    } else {
      // If it's a different error (500, Network, etc.), don't retry automatically
      console.error(":x: Critical WASL Error:", errorMsg || err.message);
    }
  }
};

// const processEligibilityBatch = async (drivers) => {
//   try {

//     console.log('drivers : ',drivers)

//     const payload = {
//       driverIds: drivers.map(d => ({ id: d.nationalId })),
//     };

//     const { data } = await waslAxios.post("/drivers/eligibility", payload);

//     if (!Array.isArray(data)) {
//       console.error(":x: Invalid WASL response");
//       return;
//     }

//     await applyEligibilityUpdates(data, drivers);
//   } catch (err) {
//     console.error(":x: WASL Error:", err.message);
//   }
// };

const applyEligibilityUpdates = async (results, drivers) => {
  if (!results?.length || !drivers?.length) return; // Map drivers by nationalId for O(1) lookup

  const profileMap = new Map();
  drivers.forEach((d) => profileMap.set(d.nationalId, d)); // :bell: Notification queue buffer

  const notificationJobs = [];

  for (const item of results) {
    const profile = profileMap.get(item.identityNumber);
    if (!profile) continue; // :no_entry_sign: Skip pending driver

    if (item.driverEligibility === "PENDING") continue; // Normalize DB vehicles

    const dbVehicles = profile.Vehicles
      ? Array.isArray(profile.Vehicles)
        ? profile.Vehicles
        : [profile.Vehicles]
      : []; // Match WASL vehicles with DB vehicles

    const matchedWaslVehicles = Array.isArray(item.vehicles)
      ? item.vehicles.filter((v) =>
          dbVehicles.some((dv) => dv.sequenceNumber === v.sequenceNumber),
        )
      : []; // :no_entry_sign: Skip if any vehicle is pending

    if (matchedWaslVehicles.some((v) => v.vehicleEligibility === "PENDING")) {
      continue;
    }

    const isDriverValid = item.driverEligibility === "VALID";

    try {
      // ============================
      // :white_check_mark: TRANSACTION PER DRIVER
      // ============================
      await prisma.$transaction(async (tx) => {
        // ----------------------------
        // :bust_in_silhouette: DRIVER UPDATE
        // ----------------------------
        await tx.profiles.update({
          where: { id: profile.id },
          data: {
            waslEligibility: isDriverValid ? "approved" : "rejected",
            waslEligibilityExpiry: parseWaslDate(item.eligibilityExpiryDate),
            waslSubmissionError: !isDriverValid
              ? normalize(item.driverRejectionReason)
              : null,
          },
        }); // ----------------------------
        // :car: VEHICLE UPDATE
        // ----------------------------

        for (const v of matchedWaslVehicles) {
          const isVehicleValid = v.vehicleEligibility === "VALID";

          await tx.vehicles.updateMany({
            where: {
              driverId: profile.id,
              sequenceNumber: v.sequenceNumber,
            },
            data: {
              waslEligibility: isVehicleValid ? "approved" : "rejected",
              waslEligibilityExpiry: parseWaslDate(v.eligibilityExpiryDate),
              approvalStatus: isVehicleValid ? "approved" : "rejected",
              isApproved: isVehicleValid,
              waslRejectionReason: !isVehicleValid
                ? normalize(v.vehicleRejectionReason)
                : null,
            },
          });
        } // ----------------------------
        // :page_facing_up: DOCUMENT UPDATE
        // ----------------------------

        if (isDriverValid) {
          await tx.documents.updateMany({
            where: { driverId: profile.id },
            data: {
              status: "approved",
              isApproved: true,
            },
          });
        }
      }); // ============================
      // :bell: QUEUE NOTIFICATION (AFTER COMMIT)
      // ============================

      if (isDriverValid && profile?.FCMToken?.token) {
        console.log(":bell: QUEUE NOTIFICATION (AFTER COMMIT)", {
          fcmToken: profile.FCMToken.token,
          language: profile.language || "en",
          driverName: `${profile.firstName} ${profile.lastName}`,
        });
        notificationJobs.push({
          name: "fcm-wasl-verification",
          data: {
            fcmToken: profile.FCMToken.token,
            language: profile.language || "en",
            driverName: `${profile.firstName} ${profile.lastName}`,
          },
          opts: {
            jobId: `wasl-verification:${profile.id}`, // :no_entry_sign: no duplicates
            attempts: 3,
            backoff: {
              type: "exponential",
              delay: 5000,
            },
            removeOnComplete: true,
          },
        });
      }

      console.log(
        `:white_check_mark: WASL eligibility updated for driver ${profile.id}`,
      );
    } catch (error) {
      // :x: This driver failed, others continue
      console.error(
        `:x: WASL update failed for driver ${profile.id}`,
        error.message,
      );
    }
  } // ============================
  // :rocket: BULK ENQUEUE NOTIFICATIONS
  // ============================

  if (notificationJobs.length) {
    await notificationQueue.addBulk(notificationJobs);
    console.log(`:bell: ${notificationJobs.length} WASL notifications queued`);
  } else {
    console.log(":information_source: No notifications to send");
  }
};
