import prisma from "../database/db.js";
import waslAxios from "./waslAxios.js";

// const registerDriverToWASL = async (data) => {
//   try {
//     const payload = {
//       driver: {
//         identityNumber: data.driver.identityNumber,
//         dateOfBirthHijri: data.driver.dateOfBirthHijri,
//         dateOfBirthGregorian: data.driver.dateOfBirthGregorian,
//         emailAddress: data.driver.emailAddress,
//         mobileNumber: data.driver.mobileNumber,
//       },
//       vehicle: {
//         sequenceNumber: data.vehicle.sequenceNumber,
//         plateLetterRight: data.vehicle.plateLetterRight,
//         plateLetterMiddle: data.vehicle.plateLetterMiddle,
//         plateLetterLeft: data.vehicle.plateLetterLeft,
//         plateNumber: data.vehicle.plateNumber,
//         plateType: data.vehicle.plateType,
//       },
//     };

//     const response = await waslAxios.post("/drivers", payload);

//     // WASL business response (success OR failure)
//     return {
//       success: response.data.success === true,
//       resultCode: response.data.resultCode || "UNKNOWN_WASL_RESULT",
//       result: response.data.result || null,
//     };

//   } catch (error) {
//     // ❌ Network / Axios / 5xx errors
//     return {
//       success: false,
//       resultCode:
//         error?.response?.data?.resultCode ||
//         "WASL_SERVICE_UNAVAILABLE",
//       error:
//         error?.response?.data ||
//         error.message ||
//         "WASL request failed",
//     };
//   }
// };

const registerDriverToWASL = async (data) => {
  try {
    const payload = {
      driver: {
        identityNumber: data.driver.identityNumber,
        dateOfBirthHijri: data.driver.dateOfBirthHijri,
        dateOfBirthGregorian: data.driver.dateOfBirthGregorian,
        emailAddress: data.driver.emailAddress,
        mobileNumber: data.driver.mobileNumber,
      },
      vehicle: {
        sequenceNumber: data.vehicle.sequenceNumber,
        plateLetterRight: data.vehicle.plateLetterRight,
        plateLetterMiddle: data.vehicle.plateLetterMiddle,
        plateLetterLeft: data.vehicle.plateLetterLeft,
        plateNumber: data.vehicle.plateNumber,
        plateType: data.vehicle.plateType,
      },
    };

    const response = await waslAxios.post("/drivers", payload);

    return {
      success: response.data.success === true,
      resultCode: response.data.resultCode || "UNKNOWN_WASL_RESULT",
      result: response.data.result || null,
    };

  } catch (error) {
    console.log('registerDriverToWASL : ', error)
    return {
      success: false,
      resultCode:
        error?.response?.data?.resultCode ||
        "WASL_SERVICE_UNAVAILABLE",
      error:
        error?.response?.data ||
        error.message ||
        "WASL request failed",
    };
  }
};

const registerTripToWASL = async (data) => {
  try {
    const payload = {
      sequenceNumber: data.sequenceNumber,
      driverId: data.driverId,
      tripId: String(data.tripId), // MUST be string
      distanceInMeters: data.distanceInMeters,
      durationInSeconds: data.durationInSeconds,
      customerRating: data.customerRating,
      customerWaitingTimeInSeconds: data.customerWaitingTimeInSeconds,
      originCityNameInArabic: data.originCityNameInArabic,
      destinationCityNameInArabic: data.destinationCityNameInArabic,
      originLatitude: data.originLatitude,
      originLongitude: data.originLongitude,
      destinationLatitude: data.destinationLatitude,
      destinationLongitude: data.destinationLongitude,
      pickupTimestamp: data.pickupTimestamp,   // ISO 8601 (KSA Time)
      dropoffTimestamp: data.dropoffTimestamp, // ISO 8601 (KSA Time)
      startedWhen: data.startedWhen,            // ISO 8601
      tripCost: data.tripCost,                  // mandatory if TGA support initiative
    };

    console.log('payload : ', payload)

    const response = await waslAxios.post("/trips", payload);

    return {
      success: response.data.success,
      resultCode: response.data.resultCode,
    };
  } catch (error) {
    console.log('registerTripToWASL : ', error)
    return {
      success: false,
      resultCode: error?.response?.data?.resultCode || "WASL_TRIP_REG_FAILED",
      error: error?.response?.data || error.message,
    };
  }
};

// const normalizeWaslError = (err) => {
//   if (!err) return null;

//   // Normalize a single code
//   const normalize = (msg) =>
//     msg
//       .replace(/_/g, " ")
//       .replace(/\s+/g, " ")
//       .trim()
//       .toLowerCase();

//   // 🟢 Array input → comma separated
//   if (Array.isArray(err)) {
//     return err.map(normalize).join(", ");
//   }

//   // 🟡 Object input → extract values, then comma separated
//   if (typeof err === "object") {
//     return Object.values(err).map(normalize).join(", ");
//   }

//   // 🔵 String input (handles "|" also)
//   return err
//     .split("|")              // split multiple codes
//     .map(e => normalize(e))  // normalize each
//     .join(", ");
// };

const normalizeWaslError = (err) => {
  if (!err) return null;

  const normalize = (msg) =>
    String(msg)                     // ✅ force to string
      .replace(/[_|]/g, " ")        // "_" and "|" → space
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();

  // 🟢 Array input → comma separated
  if (Array.isArray(err)) {
    return err
      .flatMap(e => String(e).split("|"))
      .map(normalize)
      .join(", ");
  }

  // 🟡 Object input → extract values safely
  if (typeof err === "object") {
    return Object.values(err)
      .flatMap(v => String(v).split("|"))
      .map(normalize)
      .join(", ");
  }

  // 🔵 String / number / other
  return String(err)
    .split("|")
    .map(normalize)
    .join(", ");
};

const logVehicleHistory = async (tx, {
  driverId,
  vehicleId = null,
  action,
  performedBy,
  actorId = null,
  reason = null,
  affectedFields = [],
  snapshot = null
}) => {
  await tx.vehicleApprovalHistory.create({
    data: {
      driverId: BigInt(driverId),
      vehicleId: vehicleId ? BigInt(vehicleId) : null,
      action,
      performedBy,
      actorId: actorId ? BigInt(actorId) : null,
      reason,
      affectedFields,
      snapshot
    }
  });
};

export { registerDriverToWASL, registerTripToWASL,normalizeWaslError,logVehicleHistory };