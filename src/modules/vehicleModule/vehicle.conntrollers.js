import handleZodErrors from "#utils/errorHandler.js";
import responseHandler from "#utils/responseHandler.js";
import successCodes from "#utils/successCodes.js";
import prisma, { d2 } from "../../database/db.js";
import errorCodes from "#utils/errorCodes.js";
import {
  documentSchema,
  vehicleCategorySchema,
  vehicleSchema,
  vehicleTypeSchema,
  vehicleBrandSchema,
  createVehicleModelSchema,
  createVehicleColorSchema,
  updateVehicleColorSchema,
  updateVehicleModelSchema,
} from "./vehicle.validation.js";
import { trimStringsDeep } from "#utils/common.js";
import { notificationQueue } from "../../queues/index.js";
import {
  registerDriverToWASL,
  normalizeWaslError,
  logVehicleHistory,
} from "#utils/wasl.js";
import { parseSaudiPlate } from "#utils/saudiPlate.js";
import {
  generatePresignedDownloadUrl,
  generatePresignedUploadUrl,
  generateViewUrl,
} from "#utils/s3.js";
import { name } from "ejs";
import { redis } from "../../database/redis.js";
import moraGateway from "#utils/moraGateway.js";
import { date } from "zod";
import { detectZoneByH3, getSurgeByH3 } from "#utils/zones.js";

// const createVehicleTypeWithPricing = async (req, res) => {
//     try {
//         const validateBody = vehicleTypeSchema.parse(trimStringsDeep(req.body))
//         const detail = await prisma.vehicleTypes.create({
//             data: {
//                 name: validateBody.name,
//                 categoryId: validateBody.categoryId,
//                 for: validateBody.for,
//                 VehiclePricing: {
//                     create: validateBody.pricing
//                 }
//             },
//             include: {
//                 category: true
//             }
//         })

//         return responseHandler.success(res, detail, successCodes.VEHICLE_TYPE_CREATED)

//     } catch (error) {
//         return handleZodErrors(res, error)
//     }
// }

// const vehicleUpdateWithPricing = async (req, res) => {
//     try {
//         const { id } = req.params
//         const validateBody = vehicleTypeSchema.extend({
//             pricing: vehicleTypeSchema.shape.pricing.partial(),
//         }).partial().parse(req.body)

//         return await prisma.$transaction(async (txn) => {

//             const vehicleType = await txn.vehicleTypes.findUnique({
//                 where: {
//                     id: BigInt(id)
//                 },
//                 select: {
//                     id: true,
//                     name: true
//                 }
//             })

//             if (!vehicleType) {
//                 responseHandler.error(res, errorCodes.VEHICLE_TYPE_NOT_FOUND)
//             }

//             let updatedVehicleType
//             let updatedVehiclePricing

//             updatedVehicleType = await txn.vehicleTypes.update({
//                 where: {
//                     id: BigInt(id)
//                 },
//                 data: {
//                     name: validateBody.name,
//                     for: validateBody.for,
//                     categoryId: validateBody.categoryId
//                 }
//             })

//             if (updatedVehicleType && validateBody.pricing) {
//                 updatedVehiclePricing = await txn.vehiclePricing.update({
//                     where: {
//                         vehicleTypeId: BigInt(id)
//                     },
//                     data: validateBody.pricing
//                 })
//             }

//             return responseHandler.success(res, { ...updatedVehicleType, pricing: updatedVehiclePricing }, `Vehicle Type Updated Successfully`)

//         })
//     } catch (error) {
//         return handleZodErrors(res, error)
//     }
// }

// const getAllVehicleTypesWithPricing = async (req, res) => {
//     try {
//         const { page = 1, limit = 10, search = "" } = req.query;

//         // Convert pagination params to numbers
//         const pageNumber = Math.max(1, parseInt(page, 10));
//         const pageSize = Math.max(1, parseInt(limit, 10));
//         const skip = (pageNumber - 1) * pageSize;

//         // Fetch total count (for frontend pagination)
//         const totalCount = await prisma.vehicleTypes.count({
//             where: {
//                 isActive: true,
//                 name: { contains: search, mode: "insensitive" } // Case-insensitive search
//             }
//         });

//         // Fetch paginated data
//         const detail = await prisma.vehicleTypes.findMany({
//             where: {
//                 isActive: true,
//                 name: { contains: search, mode: "insensitive" }
//             },
//             select: {
//                 id: true,
//                 name: true,
//                 for: true,
//                 maxPassengers: true,
//                 isActive: true,
//                 category: {
//                     select: {
//                         id: true,
//                         name: true,
//                         description: true
//                     }
//                 },
//                 VehiclePricing: true
//             },
//             take: pageSize,
//             skip: skip
//         });

//         return responseHandler.success(res, {
//             data: detail,
//             total: totalCount,
//             page: Number(pageNumber),
//             totalPages: Math.ceil(totalCount / pageSize),
//             limit: Number(limit),
//         }, "Vehicle Types Fetched Successfully");

//     } catch (error) {
//         return handleZodErrors(res, error);
//     }
// };

// const getVehicleTypeByID = async (req, res) => {
//     try {
//         const { id } = req.params
//         const detail = await prisma.vehicleTypes.findUnique({
//             where: {
//                 id: BigInt(id)
//             },
//             select: {
//                 id: true,
//                 name: true,
//                 for: true,
//                 maxPassengers: true,
//                 isActive: true,
//                 category: {
//                     select: {
//                         id: true,
//                         name: true
//                     }
//                 },
//                 VehiclePricing: true
//             }
//         })
//         return responseHandler.success(res, detail, `Vehicle Type Fetched Successfully`)
//     } catch (error) {
//         return handleZodErrors(res, error)
//     }
// }

const deleteVehicleType = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if this vehicle type is in use
    const vehiclesUsingType = await prisma.vehicles.findFirst({
      where: { vehicleTypeId: BigInt(id) },
    });

    if (vehiclesUsingType) {
      return responseHandler.error(res, errorCodes.VEHICLE_TYPE_IN_USE);
    }

    // Proceed with deletion if not in use
    const detail = await prisma.vehicleTypes.delete({
      where: { id: BigInt(id) },
    });

    return responseHandler.success(res, {}, successCodes.VEHICLE_TYPE_DELETED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const vehicleTypeEnable = async (req, res) => {
  try {
    const { id } = req.params;
    const detail = await prisma.vehicleTypes.update({
      where: {
        id: BigInt(id),
      },
      data: {
        isActive: true,
      },
    });
    return responseHandler.success(
      res,
      detail,
      `Vehicle Type Enabled Successfully`,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const vehicleTypeDisable = async (req, res) => {
  try {
    const { id } = req.params;
    const detail = await prisma.vehicleTypes.update({
      where: {
        id: BigInt(id),
      },
      data: {
        isActive: false,
      },
    });
    return responseHandler.success(
      res,
      detail,
      `Vehicle Type Disabled Successfully`,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const createVehicleTypeWithPricing = async (req, res) => {
  try {
    const validateBody = vehicleTypeSchema.parse(trimStringsDeep(req.body));

    // Check if category exists
    const categoryExists = await prisma.vehicleCategory.findUnique({
      where: { id: validateBody.categoryId },
    });

    if (!categoryExists) {
      return responseHandler.error(res, errorCodes.VEHICLE_CATEGORY_NOT_FOUND);
    }

    // Check for duplicate translations
    const existingTranslation = await prisma.vehicleTypesTranslation.findFirst({
      where: {
        OR: validateBody.translation.map((t) => ({ name: t.name })),
      },
    });

    if (existingTranslation) {
      return responseHandler.error(res, errorCodes.VEHICLE_TYPE_ALREADY_EXISTS);
    }

    const vehicleType = await prisma.vehicleTypes.create({
      data: {
        categoryId: validateBody.categoryId,
        for: validateBody.for,
        VehiclePricing: {
          create: validateBody.pricing,
        },
        translations: {
          create: validateBody.translation,
        },
      },
      include: {
        VehiclePricing: true,
        translations: true,
        category: true,
      },
    });

    return responseHandler.success(
      res,
      vehicleType,
      successCodes.VEHICLE_TYPE_CREATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const vehicleUpdateWithPricing = async (req, res) => {
  try {
    const { id } = req.params;
    const validateBody = vehicleTypeSchema
      .extend({ pricing: vehicleTypeSchema.shape.pricing.partial() })
      .partial()
      .parse(req.body);

    const existingVehicleType = await prisma.vehicleTypes.findUnique({
      where: { id: BigInt(id) },
      include: { translations: true },
    });

    if (!existingVehicleType) {
      return responseHandler.error(res, errorCodes.VEHICLE_TYPE_NOT_FOUND);
    }

    await prisma.$transaction(async (txn) => {
      // Update main vehicle type
      await txn.vehicleTypes.update({
        where: { id: BigInt(id) },
        data: {
          categoryId: validateBody.categoryId,
          for: validateBody.for,
        },
      });

      // Update pricing if provided
      if (validateBody.pricing) {
        await txn.vehiclePricing.update({
          where: { vehicleTypeId: BigInt(id) },
          data: validateBody.pricing,
        });
      }

      // Update or create translations
      if (validateBody.translation) {
        for (const t of validateBody.translation) {
          const existingTranslation =
            await txn.vehicleTypesTranslation.findFirst({
              where: {
                vehicleTypeId: BigInt(id),
                languageCode: t.languageCode,
              },
            });

          if (existingTranslation) {
            await txn.vehicleTypesTranslation.update({
              where: { id: existingTranslation.id },
              data: { name: t.name },
            });
          } else {
            await txn.vehicleTypesTranslation.create({
              data: { vehicleTypeId: BigInt(id), ...t },
            });
          }
        }
      }
    });

    // Fetch updated vehicle type
    const updatedVehicleType = await prisma.vehicleTypes.findUnique({
      where: { id: BigInt(id) },
      include: { VehiclePricing: true, translations: true },
    });

    return responseHandler.success(
      res,
      updatedVehicleType,
      successCodes.VEHICLE_TYPE_UPDATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// const getAllVehicleTypesWithPricing = async (req, res) => {
//   try {
//     const { page = 1, limit = 10, search = "" } = req.query;
//     const userLang = res.locals.lang || "en";

//     const pageNumber = Math.max(1, parseInt(page, 10));
//     const pageSize = Math.max(1, parseInt(limit, 10));
//     const skip = (pageNumber - 1) * pageSize;

//     // Build translation filter
//     const translationFilter = {
//       languageCode: userLang,
//       ...(search
//         ? { name: { contains: search.trim(), mode: "insensitive" } }
//         : {})
//     };

//     // Fetch total count
//     const totalCount = await prisma.vehicleTypes.count({
//       where: {
//         isActive: true,
//         translations: { some: translationFilter }
//       }
//     });

//     // Fetch paginated data
//     const vehicleTypes = await prisma.vehicleTypes.findMany({
//       where: {
//         isActive: true,
//         translations: { some: translationFilter }
//       },
//       include: {
//         category: {
//           select: {
//             id: true,
//             translations: {
//               where: { languageCode: userLang },
//               select: { name: true, description: true }
//             }
//           }
//         },
//         VehiclePricing: true,
//         translations: {
//           where: { languageCode: userLang },
//           select: { name: true }
//         }
//       },
//       skip,
//       take: pageSize,
//       orderBy: { createdAt: "desc" }
//     });

//     // Transform response
//     const data = vehicleTypes.map(v => ({
//       id: v.id,
//       name: v.translations[0]?.name || null,
//       for: v.for,
//       maxPassengers: v.maxPassengers,
//       isActive: v.isActive,
//       category: {
//         id: v.category.id,
//         name: v.category.translations[0]?.name || null,
//         description: v.category.translations[0]?.description || null
//       },
//       pricing: v.VehiclePricing || null
//     }));

//     return responseHandler.success(
//       res,
//       {
//         data,
//         total: totalCount,
//         page: pageNumber,
//         limit: pageSize,
//         totalPages: Math.ceil(totalCount / pageSize)
//       },
//       successCodes.VEHICLE_TYPES_FETCHED
//     );
//   } catch (error) {
//     return handleZodErrors(res, error);
//   }
// };

const getAllVehicleTypesWithPricing = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "" } = req.query;
    const userLang = res.locals.lang || "en";
    const userRole = req.user?.role || "user"; // ← ADD THIS

    const pageNumber = Math.max(1, parseInt(page, 10));
    const pageSize = Math.max(1, parseInt(limit, 10));
    const skip = (pageNumber - 1) * pageSize;

    const isAdmin = userRole === "admin"; // ← ROLE CHECK

    const translationFilter = {
      languageCode: userLang,
      ...(search
        ? { name: { contains: search.trim(), mode: "insensitive" } }
        : {}),
    };

    // ----------------------------------------------
    // COUNT QUERY → admin sees all, others only active
    // ----------------------------------------------
    const totalCount = await prisma.vehicleTypes.count({
      where: {
        ...(isAdmin ? {} : { isActive: true }), // ← CONDITIONAL
        translations: { some: translationFilter },
        ...(isAdmin ? {} : { category: { isActive: true } }), // ← CONDITIONAL
      },
    });

    // ----------------------------------------------------
    // FETCH DATA → admin sees all, others only active
    // ----------------------------------------------------
    const vehicleTypes = await prisma.vehicleTypes.findMany({
      where: {
        ...(isAdmin ? {} : { isActive: true }), // ← CONDITIONAL
        translations: { some: translationFilter },
        ...(isAdmin ? {} : { category: { isActive: true } }), // ← CONDITIONAL
      },
      include: {
        category: {
          select: {
            id: true,
            isActive: true,
            translations: {
              where: { languageCode: userLang },
              select: { name: true, description: true },
            },
          },
        },
        VehiclePricing: true,
        translations: {
          where: { languageCode: userLang },
          select: { name: true },
        },
      },
      skip,
      take: pageSize,
      orderBy: { createdAt: "desc" },
    });

    // ----------------------------------------------------
    // RESPONSE → keep same format
    // ----------------------------------------------------
    const data = vehicleTypes.map((v) => ({
      id: v.id,
      name: v.translations[0]?.name || null,
      for: v.for,
      maxPassengers: v.maxPassengers,
      isActive: v.isActive, // ← admin can see false here
      category: {
        id: v.category.id,
        name: v.category.translations[0]?.name || null,
        description: v.category.translations[0]?.description || null,
        isActive: v.category.isActive, // ← admin sees inactive category too
      },
      pricing: v.VehiclePricing || null,
    }));

    return responseHandler.success(
      res,
      {
        data,
        total: totalCount,
        page: pageNumber,
        limit: pageSize,
        totalPages: Math.ceil(totalCount / pageSize),
      },
      successCodes.VEHICLE_TYPES_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// const getEstimatesOfVehicleType = async (req, res) => {
//   try {
//     const {
//       page = 1,
//       limit = 10,
//       distance = 1,
//       duration = 1,
//       pickupLat,
//       pickupLng,
//       dropoffLat,
//       dropoffLng
//     } = req.query;

//     const userLang = res.locals.lang || "en";

//     const pageNumber = Math.max(1, Number(page));
//     const pageSize = Math.min(Math.max(1, Number(limit)), 50);
//     const skip = (pageNumber - 1) * pageSize;

//     /* ===============================
//        1️⃣ ZONE DETECTION
//     =============================== */
//     const pickupZone =
//       pickupLat && pickupLng
//         ? await detectZoneByH3(Number(pickupLat), Number(pickupLng))
//         : null;

//     const dropoffZone =
//       dropoffLat && dropoffLng
//         ? await detectZoneByH3(Number(dropoffLat), Number(dropoffLng))
//         : null;

//     const effectiveZone = pickupZone || dropoffZone || null;

//     /* ===============================
//        2️⃣ SURGE DETECTION
//     =============================== */
//     const surge =
//       pickupLat && pickupLng
//         ? await getSurgeByH3(Number(pickupLat), Number(pickupLng))
//         : null;

//     const surgeMultiplier = surge?.multiplier ?? 1;

//     /* ===============================
//        3️⃣ COMMISSION / TAX MASTER
//     =============================== */
//     const commission = await prisma.commission.findFirst()

//     const taxRate = Number(commission.taxRate || 0);

//     console.log('Tax Rate Applied on Estimate: ', taxRate);

//     /* ===============================
//        4️⃣ VEHICLE FILTER
//     =============================== */
//     const whereClause = {
//       isActive: true,
//       category: { isActive: true },
//       translations: { some: { languageCode: userLang } },
//       ...(effectiveZone?.disableRegularPackages && {
//         for: { not: "regular" }
//       })
//     };

//     const total = await prisma.vehicleTypes.count({ where: whereClause });
//     const totalPages = Math.ceil(total / pageSize);

//     const vehicleTypes = await prisma.vehicleTypes.findMany({
//       where: whereClause,
//       skip,
//       take: pageSize,
//       include: {
//         translations: {
//           where: { languageCode: userLang },
//           select: { name: true }
//         },
//         category: {
//           select: {
//             id: true,
//             translations: {
//               where: { languageCode: userLang },
//               select: { name: true, description: true }
//             }
//           }
//         },
//         VehiclePricing: true
//       }
//     });

//     /* ===============================
//        5️⃣ FARE CALCULATION
//        Base → Zone → Surge → Tax
//     =============================== */
//     const calculateFare = (pricing) => {
//       if (!pricing) return 0;

//       // Base fare
//       let fare =
//         Number(pricing.baseFare || 0) +
//         Number(pricing.perUnitDistance || 0) * Number(distance) +
//         Number(pricing.perUnitTime || 0) * Number(duration);

//       // Zone
//       let zoneMultiplier = 1;
//       if (effectiveZone?.multiplier) {
//         zoneMultiplier = Number(effectiveZone.multiplier);
//       }

//       // Surge
//       let surgeMultiplierX = 1;
//       if (surgeMultiplier > 1) {
//         surgeMultiplierX = surgeMultiplier;
//       }

//       // Apply multipliers
//       fare = fare * zoneMultiplier * surgeMultiplierX;

//       // Apply tax (tax-inclusive estimate)
//       if (taxRate > 0) {
//         fare += (fare * taxRate) / 100;
//       }

//       return Number(fare.toFixed(2));
//     };

//     /* ===============================
//        6️⃣ RESPONSE MAPPING
//     =============================== */
//     const list = vehicleTypes.map(v => ({
//       id: v.id.toString(),
//       name: v.translations[0]?.name ?? null,
//       rideFor: v.for,
//       maxPassengers: v.maxPassengers,
//       estimatedFare: calculateFare(v.VehiclePricing),
//       zoneContext: effectiveZone
//         ? `ZONE_PRICING_APPLIED (${effectiveZone.name})`
//         : "NORMAL_PRICING",
//       surgeContext: surge
//         ? `SURGE_APPLIED (${surgeMultiplier}x)`
//         : "NO_SURGE",
//       isZoneApplied: Boolean(effectiveZone),
//       isSurgeApplied: surgeMultiplier > 1,
//       surgeMultiplier,
//       category: {
//         id: v.category.id.toString(),
//         name: v.category.translations[0]?.name ?? null,
//         description: v.category.translations[0]?.description ?? null
//       }
//     }));

//     /* ===============================
//        7️⃣ RESPONSE
//     =============================== */
//     return responseHandler.success(
//       res,
//       {
//         list,
//         total,
//         page: pageNumber,
//         limit: pageSize,
//         totalPages
//       },
//       successCodes.VEHICLE_TYPES_FETCHED
//     );

//   } catch (error) {
//     console.error("Estimate Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

// const getEstimatesOfVehicleType = async (req, res) => {
//   try {
//     const {
//       page = 1,
//       limit = 10,
//       distance = 1,
//       duration = 1,
//       pickupLat,
//       pickupLng,
//       dropoffLat,
//       dropoffLng
//     } = req.query;

//     const userLang = res.locals.lang || "en";

//     const pageNumber = Math.max(1, Number(page));
//     const pageSize = Math.min(Math.max(1, Number(limit)), 50);
//     const skip = (pageNumber - 1) * pageSize;

//     /* ===============================
//        1️⃣ ZONE DETECTION
//     =============================== */
//     const pickupZone =
//       pickupLat && pickupLng
//         ? await detectZoneByH3(Number(pickupLat), Number(pickupLng))
//         : null;

//     const dropoffZone =
//       dropoffLat && dropoffLng
//         ? await detectZoneByH3(Number(dropoffLat), Number(dropoffLng))
//         : null;

//     const effectiveZone = pickupZone || dropoffZone || null;

//     /* ===============================
//        2️⃣ SURGE DETECTION
//     =============================== */
//     const surge =
//       pickupLat && pickupLng
//         ? await getSurgeByH3(Number(pickupLat), Number(pickupLng))
//         : null;

//     const surgeMultiplier = Number(surge?.multiplier ?? 1);

//     /* ===============================
//        3️⃣ COMMISSION / TAX MASTER
//     =============================== */
//     const commission = await prisma.commission.findFirst();
//     const taxRate = d2(commission?.taxRate || 0);

//     /* ===============================
//        4️⃣ VEHICLE FILTER
//     =============================== */
//     const whereClause = {
//       isActive: true,
//       category: { isActive: true },
//       translations: { some: { languageCode: userLang } },
//       ...(effectiveZone?.disableRegularPackages && {
//         for: { not: "regular" }
//       })
//     };

//     const total = await prisma.vehicleTypes.count({ where: whereClause });
//     const totalPages = Math.ceil(total / pageSize);

//     const vehicleTypes = await prisma.vehicleTypes.findMany({
//       where: whereClause,
//       skip,
//       take: pageSize,
//       include: {
//         translations: {
//           where: { languageCode: userLang },
//           select: { name: true }
//         },
//         category: {
//           select: {
//             id: true,
//             translations: {
//               where: { languageCode: userLang },
//               select: { name: true, description: true }
//             }
//           }
//         },
//         VehiclePricing: true
//       }
//     });

//     /* ===============================
//        5️⃣ FARE CALCULATION (FIXED)
//        Base → Zone → Surge → Tax
//     =============================== */
//     const calculateFare = (pricing) => {
//       if (!pricing) return 0;

//       let fare = new Prisma.Decimal(pricing.baseFare || 0)
//         .plus(new Prisma.Decimal(pricing.perUnitDistance || 0).mul(distance))
//         .plus(new Prisma.Decimal(pricing.perUnitTime || 0).mul(duration));

//       if (effectiveZone?.multiplier) {
//         fare = fare.mul(new Prisma.Decimal(effectiveZone.multiplier));
//       }

//       fare = fare.mul(new Prisma.Decimal(surgeMultiplier));

//       if (taxRate.gt(0)) {
//         fare = fare.plus(fare.mul(taxRate).div(100));
//       }

//       // ⚠️ Convert back to Number → RESPONSE UNCHANGED
//       return Number(fare.toDecimalPlaces(2));
//     };

//     /* ===============================
//        6️⃣ RESPONSE MAPPING (UNCHANGED)
//     =============================== */
//     const list = vehicleTypes.map(v => ({
//       id: v.id.toString(),
//       name: v.translations[0]?.name ?? null,
//       rideFor: v.for,
//       maxPassengers: v.maxPassengers,
//       estimatedFare: calculateFare(v.VehiclePricing),
//       zoneContext: effectiveZone
//         ? `ZONE_PRICING_APPLIED (${effectiveZone.name})`
//         : "NORMAL_PRICING",
//       surgeContext: surge
//         ? `SURGE_APPLIED (${surgeMultiplier}x)`
//         : "NO_SURGE",
//       isZoneApplied: Boolean(effectiveZone),
//       isSurgeApplied: surgeMultiplier > 1,
//       surgeMultiplier,
//       category: {
//         id: v.category.id.toString(),
//         name: v.category.translations[0]?.name ?? null,
//         description: v.category.translations[0]?.description ?? null
//       }
//     }));

//     /* ===============================
//        7️⃣ RESPONSE
//     =============================== */
//     return responseHandler.success(
//       res,
//       {
//         list,
//         total,
//         page: pageNumber,
//         limit: pageSize,
//         totalPages
//       },
//       successCodes.VEHICLE_TYPES_FETCHED
//     );
//   } catch (error) {
//     console.error("Estimate Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

// const getEstimatesOfVehicleType = async (req, res) => {
//   try {
//     const {
//       page = 1,
//       limit = 10,
//       distance = 1,
//       duration = 1,
//       pickupLat,
//       pickupLng,
//       dropoffLat,
//       dropoffLng
//     } = req.query;

//     const userLang = res.locals.lang || "en";

//     const pageNumber = Math.max(1, Number(page));
//     const pageSize = Math.min(Math.max(1, Number(limit)), 50);
//     const skip = (pageNumber - 1) * pageSize;

//     /* ===============================
//        1️⃣ ZONE DETECTION
//     =============================== */
//     const pickupZone =
//       pickupLat && pickupLng
//         ? await detectZoneByH3(Number(pickupLat), Number(pickupLng))
//         : null;

//     const dropoffZone =
//       dropoffLat && dropoffLng
//         ? await detectZoneByH3(Number(dropoffLat), Number(dropoffLng))
//         : null;

//     const effectiveZone = pickupZone || dropoffZone || null;

//     /* ===============================
//        2️⃣ SURGE DETECTION
//     =============================== */
//     const surge =
//       pickupLat && pickupLng
//         ? await getSurgeByH3(Number(pickupLat), Number(pickupLng))
//         : null;

//     // ✅ Decimal, NOT Number
//     const surgeMultiplier = d2(surge?.multiplier ?? 1);

//     /* ===============================
//        3️⃣ COMMISSION / TAX MASTER
//     =============================== */
//     const commission = await prisma.commission.findFirst();

//     // ✅ Decimal
//     const taxRate = d2(commission?.taxRate || 0);

//     /* ===============================
//        4️⃣ VEHICLE FILTER
//     =============================== */
//     const whereClause = {
//       isActive: true,
//       category: { isActive: true },
//       translations: { some: { languageCode: userLang } },
//       ...(effectiveZone?.disableRegularPackages && {
//         for: { not: "regular" }
//       })
//     };

//     const total = await prisma.vehicleTypes.count({ where: whereClause });
//     const totalPages = Math.ceil(total / pageSize);

//     const vehicleTypes = await prisma.vehicleTypes.findMany({
//       where: whereClause,
//       skip,
//       take: pageSize,
//       include: {
//         translations: {
//           where: { languageCode: userLang },
//           select: { name: true }
//         },
//         category: {
//           select: {
//             id: true,
//             translations: {
//               where: { languageCode: userLang },
//               select: { name: true, description: true }
//             }
//           }
//         },
//         VehiclePricing: true
//       }
//     });

//     /* ===============================
//        5️⃣ FARE CALCULATION (DECIMAL SAFE)
//        Base → Zone → Surge → Tax
//     =============================== */
//     const calculateFare = (pricing) => {
//       if (!pricing) return 0;

//       let fare = d2(pricing.baseFare || 0)
//         .plus(d2(pricing.perUnitDistance || 0).mul(distance))
//         .plus(d2(pricing.perUnitTime || 0).mul(duration));

//       if (effectiveZone?.multiplier) {
//         fare = fare.mul(d2(effectiveZone.multiplier));
//       }

//       fare = fare.mul(surgeMultiplier);

//       if (taxRate.gt(0)) {
//         fare = fare.plus(fare.mul(taxRate).div(100));
//       }

//       // ✅ RESPONSE UNCHANGED (Number)
//       return Number(fare.toDecimalPlaces(2));
//     };

//     /* ===============================
//        6️⃣ RESPONSE MAPPING (UNCHANGED)
//     =============================== */
//     const list = vehicleTypes.map(v => ({
//       id: v.id.toString(),
//       name: v.translations[0]?.name ?? null,
//       rideFor: v.for,
//       maxPassengers: v.maxPassengers,
//       estimatedFare: calculateFare(v.VehiclePricing),
//       zoneContext: effectiveZone
//         ? `ZONE_PRICING_APPLIED (${effectiveZone.name})`
//         : "NORMAL_PRICING",
//       surgeContext: surge
//         ? `SURGE_APPLIED (${surgeMultiplier.toNumber()}x)`
//         : "NO_SURGE",
//       isZoneApplied: Boolean(effectiveZone),
//       isSurgeApplied: surgeMultiplier.gt(1),
//       surgeMultiplier: surgeMultiplier.toNumber(),
//       category: {
//         id: v.category.id.toString(),
//         name: v.category.translations[0]?.name ?? null,
//         description: v.category.translations[0]?.description ?? null
//       }
//     }));

//     /* ===============================
//        7️⃣ RESPONSE
//     =============================== */
//     return responseHandler.success(
//       res,
//       {
//         list,
//         total,
//         page: pageNumber,
//         limit: pageSize,
//         totalPages
//       },
//       successCodes.VEHICLE_TYPES_FETCHED
//     );
//   } catch (error) {
//     console.error("Estimate Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

// new

const getEstimatesOfVehicleType = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      distance = 1,
      duration = 1,
      pickupLat,
      pickupLng,
      dropoffLat,
      dropoffLng,
    } = req.query;

    console.log("📥 ESTIMATE REQUEST:", {
      pickupLat,
      pickupLng,
      dropoffLat,
      dropoffLng,
      distance,
      duration,
    });

    const userLang = res.locals.lang || "en";

    const pageNumber = Math.max(1, Number(page));
    const pageSize = Math.min(Math.max(1, Number(limit)), 50);
    const skip = (pageNumber - 1) * pageSize;

    /* ===============================
       1️⃣ ZONE DETECTION
    =============================== */
    const pickupZone =
      pickupLat && pickupLng
        ? await detectZoneByH3(Number(pickupLat), Number(pickupLng))
        : null;

    const dropoffZone =
      dropoffLat && dropoffLng
        ? await detectZoneByH3(Number(dropoffLat), Number(dropoffLng))
        : null;

    const effectiveZone = pickupZone || dropoffZone || null;

    console.log("🗺️ ZONE DETECTION:", {
      pickupZone,
      dropoffZone,
      effectiveZone,
    });

    /* ===============================
       2️⃣ SURGE DETECTION
    =============================== */
    const surge =
      pickupLat && pickupLng
        ? await getSurgeByH3(Number(pickupLat), Number(pickupLng))
        : null;

    const surgeMultiplier = d2(surge?.multiplier ?? 1);

    console.log("🔥 SURGE DETECTION:", {
      surgeRaw: surge,
      surgeMultiplier: surgeMultiplier.toNumber(),
      isSurgeApplied: surgeMultiplier.gt(1),
    });

    /* ===============================
       3️⃣ COMMISSION / TAX MASTER
    =============================== */
    const commission = await prisma.commission.findFirst();
    const taxRate = d2(commission?.taxRate || 0);

    console.log("💰 TAX INFO:", {
      taxRate: taxRate.toNumber(),
    });

    /* ===============================
       4️⃣ VEHICLE FILTER
    =============================== */
    const whereClause = {
      isActive: true,
      category: { isActive: true },
      translations: { some: { languageCode: userLang } },
      ...(effectiveZone?.disableRegularPackages && {
        for: { not: "regular" },
      }),
    };

    const total = await prisma.vehicleTypes.count({ where: whereClause });
    const totalPages = Math.ceil(total / pageSize);

    const vehicleTypes = await prisma.vehicleTypes.findMany({
      where: whereClause,
      skip,
      take: pageSize,
      include: {
        translations: {
          where: { languageCode: userLang },
          select: { name: true },
        },
        category: {
          select: {
            id: true,
            translations: {
              where: { languageCode: userLang },
              select: { name: true, description: true },
            },
          },
        },
        VehiclePricing: true,
      },
    });

    console.log("🚕 VEHICLE TYPES FOUND:", vehicleTypes.length);

    /* ===============================
       5️⃣ FARE CALCULATION
    =============================== */
    const calculateFare = (pricing, vehicleName) => {
      if (!pricing) return 0;

      let fare = d2(pricing.baseFare || 0)
        .plus(d2(pricing.perUnitDistance || 0).mul(distance))
        .plus(d2(pricing.perUnitTime || 0).mul(duration));

      console.log("perUnitDistance", pricing.perUnitDistance);
      console.log("perUnitTime", pricing.perUnitTime);

      console.log("distance", pricing.perUnitDistance);
      console.log("duration", pricing.perUnitTime);

      console.log(`➡️ [${vehicleName}] BASE FARE:`, fare.toNumber());

      console.log(
        [
          "================= CUSTOMER RIDE BILL =================",
          `pickupLat   : ${pickupLat}`,
          `pickupLng   : ${pickupLng}`,
          `dropoffLat  : ${dropoffLat}`,
          `dropoffLng  : ${dropoffLng}`,
          `Distance    : ${distance} km`,
          `Duration    : ${duration} min`,
          `Time x      : ${pricing.perUnitTime} * ${duration}`,
          `Tax Rate    : ${taxRate}%`,
          "---------------------------------------------------",
          `TOTAL       : ${Number(fare).toFixed(2)} SAR`,
          "===================================================",
        ].join("\n"),
      );

      if (effectiveZone?.multiplier) {
        fare = fare.mul(d2(effectiveZone.multiplier));
        console.log(
          `🗺️ [${vehicleName}] AFTER ZONE (${effectiveZone.multiplier}x):`,
          fare.toNumber(),
        );
      }

      fare = fare.mul(surgeMultiplier);
      console.log(
        `🔥 [${vehicleName}] AFTER SURGE (${surgeMultiplier.toNumber()}x):`,
        fare.toNumber(),
      );

      if (taxRate.gt(0)) {
        fare = fare.plus(fare.mul(taxRate).div(100));
        console.log(
          `💰 [${vehicleName}] AFTER TAX (${taxRate.toNumber()}%):`,
          fare.toNumber(),
        );
      }

      const finalFare = Number(fare.toDecimalPlaces(2));
      console.log(`✅ [${vehicleName}] FINAL ESTIMATE:`, finalFare);

      return finalFare;
    };

    /* ===============================
       6️⃣ RESPONSE MAPPING
    =============================== */
    const list = vehicleTypes.map((v) => ({
      id: v.id.toString(),
      name: v.translations[0]?.name ?? null,
      rideFor: v.for,
      maxPassengers: v.maxPassengers,
      estimatedFare: calculateFare(
        v.VehiclePricing,
        v.translations[0]?.name ?? "Unknown",
      ),
      zoneContext: effectiveZone
        ? `ZONE_PRICING_APPLIED (${effectiveZone.name})`
        : "NORMAL_PRICING",
      surgeContext: surge
        ? `SURGE_APPLIED (${surgeMultiplier.toNumber()}x)`
        : "NO_SURGE",
      isZoneApplied: Boolean(effectiveZone),
      isSurgeApplied: surgeMultiplier.gt(1),
      surgeMultiplier: surgeMultiplier.toNumber(),
      category: {
        id: v.category.id.toString(),
        name: v.category.translations[0]?.name ?? null,
        description: v.category.translations[0]?.description ?? null,
      },
    }));

    console.log("📤 FINAL RESPONSE SUMMARY:", {
      total,
      page: pageNumber,
      surgeApplied: surgeMultiplier.gt(1),
      zoneApplied: Boolean(effectiveZone),
    });

    /* ===============================
       7️⃣ RESPONSE
    =============================== */
    return responseHandler.success(
      res,
      {
        list,
        total,
        page: pageNumber,
        limit: pageSize,
        totalPages,
      },
      successCodes.VEHICLE_TYPES_FETCHED,
    );
  } catch (error) {
    console.error("❌ Estimate Error:", error);
    return handleZodErrors(res, error);
  }
};

const getVehicleTypeByID = async (req, res) => {
  try {
    const { id } = req.params;
    const userLang = res.locals.lang || "en";

    const vehicleType = await prisma.vehicleTypes.findUnique({
      where: { id: BigInt(id) },
      include: {
        category: true,
        VehiclePricing: true,
        translations: true,
      },
    });

    if (!vehicleType) {
      return responseHandler.error(res, errorCodes.VEHICLE_TYPE_NOT_FOUND);
    }

    // Pick translation for user's language
    const translation =
      vehicleType.translations.find((t) => t.languageCode === userLang) ||
      vehicleType.translations[0]; // fallback

    const detail = {
      id: vehicleType.id,
      name: translation?.name || "",
      for: vehicleType.for,
      maxPassengers: vehicleType.maxPassengers,
      isActive: vehicleType.isActive,
      category: {
        id: vehicleType.category.id,
        name: vehicleType.category.name,
      },
      VehiclePricing: vehicleType.VehiclePricing || null,
    };

    return responseHandler.success(
      res,
      detail,
      successCodes.VEHICLE_TYPES_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Vehicle

// const createVehicle = async (req, res) => {
//   try {
//     const { id, authId } = req.user;
//     const driverId = BigInt(id);

//     /* ================================
//        1️⃣ Validate Saudi License Plate
//     ================================= */
//     const plate = parseSaudiPlate(req.body.licensePlate);

//     if (!plate) {
//       return responseHandler.error(res, errorCodes.INVALID_LICENSE_PLATE);
//     }

//     req.body.licensePlate = plate.normalized;
//     req.body.licensePlateLeft = plate.letters[2];
//     req.body.licensePlateMiddle = plate.letters[1];
//     req.body.licensePlateRight = plate.letters[0];
//     req.body.licensePlateNumber = plate.number;

//     /* ================================
//        2️⃣ Zod Validation
//     ================================= */
//     const validatedData = vehicleSchema.parse(req.body);

//     /* ================================
//        3️⃣ CHECK EXISTING VEHICLE
//        (driverId is UNIQUE)
//     ================================= */
//     const existingVehicle = await prisma.vehicles.findUnique({
//       where: { driverId },
//     });

//     let vehicle;

//     /* ================================
//        4️⃣ UPDATE or CREATE
//     ================================= */
//     if (existingVehicle) {
//       vehicle = await prisma.vehicles.update({
//         where: { driverId },
//         data: {
//           ...validatedData,
//           isApproved: false,
//           approvalStatus: "pending",
//         },
//       });
//     } else {
//       vehicle = await prisma.vehicles.create({
//         data: {
//           driverId,
//           ...validatedData,
//           isApproved: false,
//           approvalStatus: "pending",
//         },
//       });
//     }

//     /* ================================
//        5️⃣ Update Auth Flag
//     ================================= */
//     await prisma.auth.update({
//       where: { id: BigInt(authId) },
//       data: { isVehicleUploaded: true },
//     });

//     /* ================================
//        6️⃣ Admin Notification
//     ================================= */
//     try {
//       await notificationQueue.add(
//         "notify-admin",
//         {
//           service: "vehicle",
//           translations: [
//             { languageCode: "en", title: "New vehicle onboarding request" },
//             { languageCode: "ar", title: "طلب تسجيل مركبة جديدة" },
//           ],
//         },
//         { jobId: `admin-vehicle-${Date.now()}` }
//       );
//     } catch (err) {
//       console.warn("vehicle notification error:", err.message);
//     }

//     return responseHandler.success(
//       res,
//       vehicle,
//       successCodes.VEHICLE_CREATED
//     );

//   } catch (error) {
//     return handleZodErrors(res, error);
//   }
// };

// const createVehicle = async (req, res) => {
//   try {
//     const { id, authId } = req.user;
//     const driverId = BigInt(id);

//     /* ================================
//        1️⃣ VALIDATE LICENSE PLATE
//     ================================= */
//     const plate = parseSaudiPlate(req.body.licensePlate);

//     if (!plate) {
//       return responseHandler.error(res, errorCodes.INVALID_LICENSE_PLATE);
//     }

//     req.body.licensePlate = plate.normalized;
//     req.body.licensePlateLeft = plate.letters[2];
//     req.body.licensePlateMiddle = plate.letters[1];
//     req.body.licensePlateRight = plate.letters[0];
//     req.body.licensePlateNumber = plate.number;

//     /* ================================
//        2️⃣ VALIDATE PAYLOAD
//     ================================= */
//     const validatedData = vehicleSchema.parse(req.body);

//     /* ================================
//        3️⃣ TRANSACTION (ATOMIC)
//     ================================= */
//     const vehicle = await prisma.$transaction(async (tx) => {
//       /* --- Existing vehicle (driverId is UNIQUE) --- */
//       const existingVehicle = await tx.vehicles.findUnique({
//         where: { driverId },
//         select: { id: true },
//       });

//       /* --- Fetch profile rejection state --- */
//       const profile = await tx.profiles.findUnique({
//         where: { id: driverId },
//         select: {
//           rejectionParts: true,
//           rejectionNote: true,
//         },
//       });

//       const currentRejectionParts = profile?.rejectionParts ?? [];

//       /* ❗ REMOVE ONLY "vehicle" */
//       const updatedRejectionParts = currentRejectionParts.filter(
//         (key) => key !== "vehicle"
//       );

//       /* --- CREATE or UPDATE VEHICLE --- */
//       const vehicleRecord = existingVehicle
//         ? await tx.vehicles.update({
//           where: { driverId },
//           data: {
//             ...validatedData,

//             // 🔁 VEHICLE WASL RESET
//             waslEligibility: "pending",
//             waslRejectionReason: null,
//             waslEligibilityExpiry: null,
//             approvalStatus: "pending",
//             isApproved: false,
//           },
//         })
//         : await tx.vehicles.create({
//           data: {
//             driverId,
//             ...validatedData,

//             // 🔁 VEHICLE WASL RESET
//             waslEligibility: "pending",
//             waslRejectionReason: null,
//             waslEligibilityExpiry: null,
//             approvalStatus: "pending",
//             isApproved: false,
//           },
//         });

//       /* --- PARTIAL PROFILE WASL CLEANUP (ONLY VEHICLE) --- */
//       await tx.profiles.update({
//         where: { id: driverId },
//         data: {
//           waslSubmission: false,
//           waslSubmissionError: null,
//           waslEligibility: null,
//           waslEligibilityExpiry: null,
//           approvalStatus: "pending",

//           rejectionParts: updatedRejectionParts,
//           rejectionNote:
//             updatedRejectionParts.length === 0
//               ? null
//               : profile.rejectionNote,
//         },
//       });

//       /* --- AUTH FLAG --- */
//       await tx.auth.update({
//         where: { id: BigInt(authId) },
//         data: { isVehicleUploaded: true },
//       });

//       return vehicleRecord;
//     });

//     /* ================================
//        4️⃣ ADMIN NOTIFICATION
//     ================================= */
//     try {
//       await notificationQueue.add(
//         "notify-admin",
//         {
//           service: "vehicle",
//           translations: [
//             { languageCode: "en", title: "New vehicle onboarding request" },
//             { languageCode: "ar", title: "طلب تسجيل مركبة جديدة" },
//           ],
//         },
//         { jobId: `admin-vehicle-${Date.now()}` }
//       );
//     } catch (err) {
//       console.warn("vehicle notification error:", err.message);
//     }

//     /* ================================
//        5️⃣ RESPONSE
//     ================================= */
//     return responseHandler.success(
//       res,
//       vehicle,
//       successCodes.VEHICLE_CREATED
//     );
//   } catch (error) {
//     console.error("Create Vehicle Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

const createVehicle = async (req, res) => {
  try {
    const { id, authId } = req.user;
    const driverId = BigInt(id);

    /* ================================
       1️⃣ VALIDATE LICENSE PLATE
    ================================= */
    // const plate = parseSaudiPlate(req.body.licensePlate);

    // if (!plate) {
    //   return responseHandler.error(res, errorCodes.INVALID_LICENSE_PLATE);
    // }

    // req.body.licensePlate = plate.normalized;
    // req.body.licensePlateLeft = plate.letters[2];
    // req.body.licensePlateMiddle = plate.letters[1];
    // req.body.licensePlateRight = plate.letters[0];
    // req.body.licensePlateNumber = plate.number;

    /* ================================
       2️⃣ VALIDATE PAYLOAD
    ================================= */
    const validatedData = vehicleSchema.parse(req.body);


      /* --- Fetch profile rejection state --- */
      // const authLang = await tx.profiles.findUnique({
      //   where: { id: driverId },
      //   select: {
      //     language : true
      //   },
      // });

    /* ================================
   2.5️⃣ CHECK LICENSE PLATE UNIQUENESS
================================= */
    const plateConflict = await prisma.vehicles.findFirst({
      where: {
        licensePlate: validatedData.licensePlate,
        NOT: {
          driverId: driverId, // Ignore if the current driver is just re-saving their own plate
        },
      },
      select: { id: true },
    });

    if (plateConflict) {
      return responseHandler.error(res, errorCodes.VEHICLE_PLATE_NUMBER_DUPLICATE);
    }

    /* ================================
       3️⃣ TRANSACTION (ATOMIC)
    ================================= */
    const vehicle = await prisma.$transaction(async (tx) => {
      /* --- Check existing vehicle (driverId is UNIQUE) --- */
      const existingVehicle = await tx.vehicles.findUnique({
        where: { driverId },
        select: { id: true },
      });

      /* --- Fetch profile rejection state --- */
      const profile = await tx.profiles.findUnique({
        where: { id: driverId },
        select: {
          rejectionParts: true,
          rejectionNote: true,
        },
      });

      const currentRejectionParts = profile?.rejectionParts ?? [];

      /* ❗ Remove ONLY "vehicle" rejection */
      const updatedRejectionParts = currentRejectionParts.filter(
        (key) => key !== "vehicle",
      );

      /* --- CREATE or UPDATE VEHICLE --- */
      const vehicleRecord = existingVehicle
        ? await tx.vehicles.update({
            where: { driverId },
            data: {
              ...validatedData,

              // 🔁 VEHICLE WASL RESET
              // waslEligibility: "pending",
              // waslRejectionReason: null,
              // waslEligibilityExpiry: null,
              // approvalStatus: "pending",
              // isApproved: false,
            },
          })
        : await tx.vehicles.create({
            data: {
              driverId,
              ...validatedData,

              // 🔁 VEHICLE WASL RESET
              waslEligibility: "pending",
              waslRejectionReason: null,
              waslEligibilityExpiry: null,
              approvalStatus: "pending",
              isApproved: false,
            },
          });

      /* ================================
         🧾 HISTORY — ONLY ON UPDATE
      ================================= */
      if (existingVehicle) {
        console.log(
          "existing ::::",
          updatedRejectionParts,
          updatedRejectionParts.length,
        );
        if (updatedRejectionParts.length == 0) {
          console.log("inside the if :", updatedRejectionParts.length);

          await tx.vehicles.update({
            where: { driverId },
            data: {
              waslEligibility: "pending",
              waslRejectionReason: null,
              waslEligibilityExpiry: null,
              approvalStatus: "pending",
              isApproved: false,
            },
          });
        }

        await logVehicleHistory(tx, {
          driverId,
          vehicleId: vehicleRecord.id,
          action: "vehicle_resubmitted",
          performedBy: "driver",
          actorId: driverId,
          affectedFields: ["vehicle"],
        });
      }

      /* --- PARTIAL PROFILE WASL CLEANUP (ONLY VEHICLE) --- */
      await tx.profiles.update({
        where: { id: driverId },
        data: {
          waslSubmission: false,
          waslSubmissionError: null,
          waslEligibility: null,
          waslEligibilityExpiry: null,
          approvalStatus: "pending",

          rejectionParts: updatedRejectionParts,
          rejectionNote:
            updatedRejectionParts.length === 0 ? null : profile.rejectionNote,
        },
      });

      /* --- AUTH FLAG --- */
      await tx.auth.update({
        where: { id: BigInt(authId) },
        data: { isVehicleUploaded: true },
      });

      return vehicleRecord;
    });

    /* ================================
       4️⃣ ADMIN NOTIFICATION
    ================================= */
    try {
      await notificationQueue.add(
        "notify-admin",
        {
          service: "vehicle",
          translations: [
            { languageCode: "en", title: "New vehicle onboarding request" },
            { languageCode: "ar", title: "طلب تسجيل مركبة جديدة" },
          ],
        },
        { jobId: `admin-vehicle-${Date.now()}` },
      );
    } catch (err) {
      console.warn("vehicle notification error:", err.message);
    }

    /* ================================
       5️⃣ RESPONSE
    ================================= */
    return responseHandler.success(res, vehicle, successCodes.VEHICLE_CREATED);
  } catch (error) {
    console.error("Create Vehicle Error:", error);
    return handleZodErrors(res, error);
  }
};

const getUserVehicles = async (req, res) => {
  try {
    const driverId = BigInt(req.user.id);
    const userLang = res.locals.lang || "en"; // default language

    const vehicle = await prisma.vehicles.findUnique({
      where: { driverId },
      select: {
        id: true,
        make: true,
        colorId: true,
        modelId: true,
        isApproved: true,
        vehicleModelName: true,
        year: true,
        approvalStatus: true,
        drivingLicense: true,
        maxRiders: true,
        vehicleModelName: true,
        sequenceNumber: true,
        licensePlate: true,
        licensePlateLeft: true,
        licensePlateMiddle: true,
        licensePlateNumber: true,
        licensePlateRight: true,
        licensePlateType: true,
        vehicleType: {
          select: {
            id: true,
            for: true,
            translations: {
              where: { languageCode: userLang },
              select: { name: true },
              take: 1,
            },
            category: {
              select: {
                id: true,
                translations: {
                  where: { languageCode: userLang },
                  select: { name: true },
                  take: 1,
                },
              },
            },
          },
        },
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
            id: true,
            translations: {
              where: { languageCode: userLang },
              select: { name: true },
              take: 1,
            },
          },
        },
        color: {
          select: {
            id: true,
            translations: {
              where: { languageCode: userLang },
              select: { name: true },
              take: 1,
            },
          },
        },
      },
    });

    if (!vehicle) {
      return responseHandler.success(res, null, successCodes.VEHICLE_NOT_FOUND);
    }

    const formattedVehicle = {
      ...vehicle,
      makeId: vehicle.make,
      make: vehicle.company?.translations?.[0]?.name || null, // ✅ brand name
      model: vehicle.model?.translations?.[0]?.name || null, // ✅ model name
      color: vehicle.color?.translations?.[0]?.name || null, // ✅ color name
      vehicleType: {
        id: vehicle.vehicleType.id,
        for: vehicle.vehicleType.for,
        name: vehicle.vehicleType.translations?.[0]?.name || null,
        categoryId: vehicle.vehicleType.category.id,
        category: vehicle.vehicleType.category.translations?.[0]?.name || null,
      },
    };

    delete formattedVehicle.company; // remove raw company object

    return responseHandler.success(
      res,
      formattedVehicle,
      successCodes.VEHICLE_LIST_FETCHED,
    );
  } catch (error) {
    console.error("Error fetching vehicles:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR, error);
  }
};

// const getVehicleById = async (req, res) => {
//   try {
//     const { id: vehicleId } = req.params;
//     const userLang = res.locals.lang || "en"; // default language

//     if (!vehicleId) {
//       return responseHandler.error(res, errorCodes.INVALID_INPUT);
//     }

//     const vehicle = await prisma.vehicles.findUnique({
//       where: { id: BigInt(vehicleId) },
//       select: {
//         id: true,
//         year: true,
//         licensePlate: true,
//         licensePlateLeft: true,
//         licensePlateMiddle: true,
//         licensePlateNumber: true,
//         licensePlateRight: true,
//         licensePlateType: true,
//         drivingLicense: true,
//         maxRiders: true,
//         isApproved: true,
//         approvalStatus: true,
//         createdAt: true,
//         updatedAt: true,
//         vehicleModelName: true,
//         sequenceNumber: true,
//         waslEligibility: true,
//         waslEligibilityExpiry: true,
//         waslRejectionReason: true,
//         vehicleType: {
//           select: {
//             id: true,
//             translations: {
//               where: { languageCode: userLang },
//               select: { name: true },
//               take: 1,
//             },
//             category: {
//               select: {
//                 id: true,
//                 translations: {
//                   where: { languageCode: userLang },
//                   select: { name: true },
//                   take: 1,
//                 },
//               },
//             }
//           },
//         },
//         company: {
//           select: {
//             translations: {
//               where: { languageCode: userLang },
//               select: { name: true },
//               take: 1,
//             },
//           },
//         },
//         driver: {
//           select: {
//             id: true,
//             firstName: true,
//             lastName: true,
//             dateOfBirth_gregorian: true,
//             dateOfBirth_hijri: true,
//             nationalId: true,
//             waslSubmission: true,
//             waslSubmissionError: true,
//             waslEligibility: true,
//             waslRejectionReason: true,
//             waslEligibilityExpiry: true,
//             auth: {
//               select: {
//                 id: true,
//                 email: true,
//                 countryCode: true,
//                 phoneNumber: true,
//               }
//             }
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
//       },
//     });

//     if (!vehicle) {
//       return responseHandler.error(res, errorCodes.VEHICLE_NOT_FOUND);
//     }

//     const formattedVehicle = {
//       ...vehicle,
//       make: vehicle.company?.translations?.[0]?.name || null, // brand name
//       model: vehicle.model?.translations?.[0]?.name || null, // brand name
//       color: vehicle.color?.translations?.[0]?.name || null, // brand name
//       vehicleType: {
//         id: vehicle.vehicleType.id,
//         name: vehicle.vehicleType.translations?.[0]?.name || null,
//       },
//       vehicleCategory: {
//         id: vehicle.vehicleType.category.id,
//         name: vehicle.vehicleType.category.translations?.[0]?.name || "Unknown",
//       },
//     };

//     delete formattedVehicle.company;

//     return responseHandler.success(res, formattedVehicle, successCodes.VEHICLE_FETCHED);

//   } catch (error) {
//     console.error("Error fetching vehicle:", error);
//     return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR, error);
//   }
// };

const getVehicleById = async (req, res) => {
  try {
    const { id: vehicleId } = req.params;
    const userLang = res.locals.lang || "en";

    if (!vehicleId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const vehicle = await prisma.vehicles.findUnique({
      where: { id: BigInt(vehicleId) },
      select: {
        id: true,
        year: true,
        licensePlate: true,
        licensePlateLeft: true,
        licensePlateMiddle: true,
        licensePlateNumber: true,
        licensePlateRight: true,
        licensePlateType: true,
        drivingLicense: true,
        maxRiders: true,
        isApproved: true,
        approvalStatus: true,
        createdAt: true,
        updatedAt: true,
        vehicleModelName: true,
        sequenceNumber: true,
        waslEligibility: true,
        waslEligibilityExpiry: true,
        waslRejectionReason: true,
        vehicleType: {
          select: {
            id: true,
            translations: {
              where: { languageCode: userLang },
              select: { name: true },
              take: 1,
            },
            category: {
              select: {
                id: true,
                translations: {
                  where: { languageCode: userLang },
                  select: { name: true },
                  take: 1,
                },
              },
            },
          },
        },
        company: {
          select: {
            translations: {
              where: { languageCode: userLang },
              select: { name: true },
              take: 1,
            },
          },
        },
        driver: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            dateOfBirth_gregorian: true,
            dateOfBirth_hijri: true,
            nationalId: true,
            waslSubmission: true,
            waslSubmissionError: true,
            waslEligibility: true,
            waslRejectionReason: true,
            waslEligibilityExpiry: true,
            auth: {
              select: {
                id: true,
                email: true,
                countryCode: true,
                phoneNumber: true,
              },
            },
            vehicleApprovalHistories: {
              orderBy: { createdAt: "desc" },
              select: {
                id: true,
                action: true,
                performedBy: true,
                actorId: true,
                reason: true,
                affectedFields: true,
                snapshot: true,
                createdAt: true,
              },
            },
          },
        },
        model: {
          select: {
            id: true,
            translations: {
              where: { languageCode: userLang },
              select: { name: true },
              take: 1,
            },
          },
        },
        color: {
          select: {
            id: true,
            translations: {
              where: { languageCode: userLang },
              select: { name: true },
              take: 1,
            },
          },
        },
      },
    });

    if (!vehicle) {
      return responseHandler.error(res, errorCodes.VEHICLE_NOT_FOUND);
    }

    /* ===============================
       FORMAT RESPONSE
    =============================== */
    const formattedVehicle = {
      ...vehicle,
      make: vehicle.company?.translations?.[0]?.name || null,
      model: vehicle.model?.translations?.[0]?.name || null,
      color: vehicle.color?.translations?.[0]?.name || null,
      vehicleType: {
        id: vehicle.vehicleType.id,
        name: vehicle.vehicleType.translations?.[0]?.name || null,
      },
      vehicleCategory: {
        id: vehicle.vehicleType.category.id,
        name: vehicle.vehicleType.category.translations?.[0]?.name || "Unknown",
      },
      timeline: vehicle.driver.vehicleApprovalHistories.map((h) => ({
        id: h.id,
        action: h.action,
        performedBy: h.performedBy,
        actorId: h.actorId,
        reason: h.reason,
        affectedFields: h.affectedFields,
        snapshot: h.snapshot,
        createdAt: h.createdAt,
      })),
    };

    delete formattedVehicle.company;
    delete formattedVehicle.vehicleApprovalHistories;

    return responseHandler.success(
      res,
      formattedVehicle,
      successCodes.VEHICLE_FETCHED,
    );
  } catch (error) {
    console.error("Error fetching vehicle:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR, error);
  }
};

// const getAllVehiclesForAdmin = async (req, res) => {
//   try {
//     console.log("Fetching vehicles");

//     // Extract pagination params
//     const page = parseInt(req.query.page) || 1;
//     const limit = parseInt(req.query.limit) || 10;
//     const skip = (page - 1) * limit;

//     // Extract filters
//     const { model, year, color, vehicleTypeId } = req.query;
//     const search = req.query.search || "";
//     const userLang = res.locals.lang || "en";

//     const filters = {
//       AND: [
//         // ⭐ Filter by Model Name (translated)
//         model
//           ? {
//             model: {
//               translations: {
//                 some: {
//                   languageCode: userLang,
//                   name: { contains: model, mode: "insensitive" },
//                 },
//               },
//             },
//           }
//           : {},

//         // ⭐ Filter by Color Name (translated)
//         color
//           ? {
//             color: {
//               translations: {
//                 some: {
//                   languageCode: userLang,
//                   name: { contains: color, mode: "insensitive" },
//                 },
//               },
//             },
//           }
//           : {},

//         // Year Filter
//         year ? { year: parseInt(year) } : {},

//         // Vehicle Type Filter
//         vehicleTypeId ? { vehicleTypeId: BigInt(vehicleTypeId) } : {},

//         // ⭐ Search Filter (includes model+color+brand)
//         search
//           ? {
//             OR: [
//               {
//                 model: {
//                   translations: {
//                     some: {
//                       languageCode: userLang,
//                       name: { contains: search, mode: "insensitive" },
//                     },
//                   },
//                 },
//               },
//               {
//                 color: {
//                   translations: {
//                     some: {
//                       languageCode: userLang,
//                       name: { contains: search, mode: "insensitive" },
//                     },
//                   },
//                 },
//               },
//               { licensePlate: { contains: search, mode: "insensitive" } },
//               {
//                 company: {
//                   translations: {
//                     some: {
//                       languageCode: userLang,
//                       name: { contains: search, mode: "insensitive" },
//                     },
//                   },
//                 },
//               },
//             ],
//           }
//           : {},
//       ],
//     };

//     const activeDriverFilter = {
//       driver: {
//         auth: {
//           isDeleted: false,
//           isBlocked: false
//         }
//       }
//     };

//     // Fetch total count
//     const totalCount = await prisma.vehicles.count({
//       where: {
//         isApproved: false,
//         approvalStatus: "pending",
//         ...activeDriverFilter,
//         ...filters
//       }
//     });

//     const vehicles = await prisma.vehicles.findMany({
//       where: {
//         isApproved: false,
//         approvalStatus: "pending",
//         ...activeDriverFilter,
//         ...filters
//       },
//       select: {
//         id: true,
//         driverId: true,
//         year: true,
//         modelId: true,
//         colorId: true,
//         licensePlate: true,
//         licensePlateLeft: true,
//         licensePlateMiddle: true,
//         licensePlateNumber: true,
//         licensePlateRight: true,
//         licensePlateType: true,
//         sequenceNumber: true,
//         maxRiders: true,
//         isApproved: true,
//         approvalStatus: true,
//         createdAt: true,
//         updatedAt: true,
//         vehicleType: {
//           select: {
//             id: true,
//             translations: {
//               where: { languageCode: userLang },
//               select: { name: true },
//               take: 1,
//             },
//             category: {
//               select: {
//                 id: true,
//                 translations: {
//                   where: { languageCode: userLang },
//                   select: { name: true },
//                   take: 1,
//                 },
//               },
//             },
//           },
//         },
//         company: {
//           select: {
//             translations: {
//               where: { languageCode: userLang },
//               select: { name: true },
//               take: 1,
//             },
//           },
//         },
//         driver: {
//           select: {
//             id: true,
//             firstName: true,
//             lastName: true,
//           },
//         },

//         // ⭐ Add MODEL with translation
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

//         // ⭐ Add COLOR with translation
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
//       },

//       skip,
//       take: limit,
//       orderBy: { createdAt: "desc" },
//     });

//     console.log("Vehicles fetched:", vehicles.length);

//     // Format output
//     const formattedVehicles = vehicles.map((vehicle) => {
//       return {
//         ...vehicle,
//         make: vehicle.company?.translations?.[0]?.name || null, // ✅ brand name
//         model: vehicle.model?.translations?.[0]?.name || null, // ✅ model name
//         color: vehicle.color?.translations?.[0]?.name || null, // ✅ color name
//         vehicleType: {
//           id: vehicle.vehicleType.id,
//           name: vehicle.vehicleType.translations?.[0]?.name || "Unknown",
//         },
//         vehicleCategory: {
//           id: vehicle.vehicleType.category.id,
//           name: vehicle.vehicleType.category.translations?.[0]?.name || "Unknown",
//         },
//       };
//     });

//     return responseHandler.success(
//       res,
//       {
//         vehicles: formattedVehicles,
//         total: totalCount,
//         page,
//         limit,
//       },
//       successCodes.VEHICLE_LIST_FETCHED
//     );
//   } catch (error) {
//     console.error("Error fetching vehicles:", error);
//     return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
//   }
// };

const getAllVehiclesForAdmin = async (req, res) => {
  try {
    console.log("Fetching vehicles");

    /* ================================
       1️⃣ Pagination
    ================================= */
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(parseInt(req.query.limit) || 10, 100);
    const skip = (page - 1) * limit;

    /* ================================
       2️⃣ Query Params
    ================================= */
    const {
      model,
      year,
      color,
      vehicleTypeId,
      status = "all", // all | pending | approved | rejected
      sort = "desc",
    } = req.query;

    const rawSearch = (req.query.search || "").trim();
    const userLang = res.locals.lang || "en";

    /* ================================
       3️⃣ Normalize search
    ================================= */
    const search = rawSearch;
    const searchNoSpace = rawSearch.replace(/[\s-]/g, "");
    const searchParts = rawSearch.split(" ").filter(Boolean);

    /* ================================
       4️⃣ Base WHERE
    ================================= */
    const where = {
      driver: {
        auth: {
          isDeleted: false,
          isBlocked: false,
        },
      },
      AND: [],
    };

    /* ================================
       5️⃣ Status Filter
    ================================= */
    if (status !== "all") {
      where.approvalStatus = status;
    }

    /* ================================
       6️⃣ Other Filters
    ================================= */
    if (year) {
      where.AND.push({ year: parseInt(year) });
    }

    if (vehicleTypeId) {
      where.AND.push({ vehicleTypeId: BigInt(vehicleTypeId) });
    }

    if (model) {
      where.AND.push({
        model: {
          translations: {
            some: {
              languageCode: userLang,
              name: { contains: model, mode: "insensitive" },
            },
          },
        },
      });
    }

    if (color) {
      where.AND.push({
        color: {
          translations: {
            some: {
              languageCode: userLang,
              name: { contains: color, mode: "insensitive" },
            },
          },
        },
      });
    }

    /* ================================
       7️⃣ SEARCH (ROBUST)
    ================================= */
    if (search) {
      where.AND.push({
        OR: [
          /* ---------- Driver Name (space-safe) ---------- */
          {
            AND: searchParts.map((part) => ({
              driver: {
                OR: [
                  { firstName: { contains: part, mode: "insensitive" } },
                  { lastName: { contains: part, mode: "insensitive" } },
                ],
              },
            })),
          },

          /* ---------- Driver National ID ---------- */
          { driver: { nationalId: { equals: search } } },
          { driver: { nationalId: { contains: search } } },

          /* ---------- Brand / Model / Color ---------- */
          {
            company: {
              translations: {
                some: {
                  languageCode: userLang,
                  name: { contains: search, mode: "insensitive" },
                },
              },
            },
          },
          {
            model: {
              translations: {
                some: {
                  languageCode: userLang,
                  name: { contains: search, mode: "insensitive" },
                },
              },
            },
          },
          {
            color: {
              translations: {
                some: {
                  languageCode: userLang,
                  name: { contains: search, mode: "insensitive" },
                },
              },
            },
          },

          /* ---------- Full Plate ---------- */
          { licensePlate: { equals: search } },
          { licensePlate: { contains: search, mode: "insensitive" } },

          /* ---------- Plate Segments ---------- */
          { licensePlateLeft: { equals: search } },
          { licensePlateMiddle: { equals: search } },
          { licensePlateRight: { equals: search } },
          { licensePlateNumber: { equals: search } },

          { licensePlateLeft: { contains: search, mode: "insensitive" } },
          { licensePlateMiddle: { contains: search, mode: "insensitive" } },
          { licensePlateRight: { contains: search, mode: "insensitive" } },
          { licensePlateNumber: { contains: search } },

          /* ---------- Normalized Plate (no spaces) ---------- */
          { licensePlate: { contains: searchNoSpace, mode: "insensitive" } },
          { sequenceNumber: { equals: searchNoSpace } },
          { sequenceNumber: { contains: searchNoSpace } },
        ],
      });
    }

    /* ================================
       8️⃣ Count
    ================================= */
    const total = await prisma.vehicles.count({ where });

    /* ================================
       9️⃣ Fetch
    ================================= */
    const vehicles = await prisma.vehicles.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        updatedAt: sort === "asc" ? "asc" : "desc",
      },
      select: {
        id: true,
        driverId: true,
        year: true,
        licensePlate: true,
        licensePlateLeft: true,
        licensePlateMiddle: true,
        licensePlateNumber: true,
        licensePlateRight: true,
        sequenceNumber: true,
        maxRiders: true,
        approvalStatus: true,
        isApproved: true,
        createdAt: true,
        updatedAt: true,

        driver: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            nationalId: true,
          },
        },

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

        vehicleType: {
          select: {
            id: true,
            translations: {
              where: { languageCode: userLang },
              select: { name: true },
              take: 1,
            },
            category: {
              select: {
                id: true,
                translations: {
                  where: { languageCode: userLang },
                  select: { name: true },
                  take: 1,
                },
              },
            },
          },
        },
      },
    });

    /* ================================
       🔟 Format
    ================================= */
    const formattedVehicles = vehicles.map((v) => ({
      ...v,
      make: v.company?.translations?.[0]?.name || null,
      model: v.model?.translations?.[0]?.name || null,
      color: v.color?.translations?.[0]?.name || null,
      vehicleType: {
        id: v.vehicleType.id,
        name: v.vehicleType.translations?.[0]?.name || "Unknown",
      },
      vehicleCategory: {
        id: v.vehicleType.category.id,
        name: v.vehicleType.category.translations?.[0]?.name || "Unknown",
      },
    }));

    return responseHandler.success(
      res,
      {
        vehicles: formattedVehicles,
        total,
        page,
        limit,
      },
      successCodes.VEHICLE_LIST_FETCHED,
    );
  } catch (error) {
    console.error("Error fetching vehicles:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const updateVehicle = async (req, res) => {
  try {
    const { id: userId } = req.user;
    const driverId = BigInt(userId);
    const vehicleId = BigInt(req.params.id);

    /* ===============================
       1️⃣ VALIDATE PAYLOAD (PARTIAL)
    =============================== */
    const validatedData = vehicleSchema.partial().parse(req.body);

    /* ===============================
       2️⃣ OWNERSHIP CHECK
    =============================== */
    const existingVehicle = await prisma.vehicles.findFirst({
      where: {
        id: vehicleId,
        driverId,
      },
    });

    if (!existingVehicle) {
      return responseHandler.error(res, errorCodes.VEHICLE_NOT_FOUND);
    }

    /* ===============================
       3️⃣ LICENSE PLATE (OPTIONAL)
    =============================== */
    if (validatedData.licensePlate) {
      const parsedPlate = parseSaudiPlate(validatedData.licensePlate);

      if (!parsedPlate) {
        return responseHandler.error(res, errorCodes.INVALID_LICENSE_PLATE);
      }

      validatedData.licensePlate = parsedPlate.normalized;
      validatedData.licensePlateLeft = parsedPlate.letters[2];
      validatedData.licensePlateMiddle = parsedPlate.letters[1];
      validatedData.licensePlateRight = parsedPlate.letters[0];
      validatedData.licensePlateNumber = parsedPlate.number;

      const plateExists = await prisma.vehicles.findFirst({
        where: {
          licensePlate: validatedData.licensePlate,
          NOT: { id: vehicleId },
        },
      });

      if (plateExists) {
        return responseHandler.error(res, errorCodes.VEHICLE_ALREADY_EXISTS);
      }
    }

    /* ===============================
       4️⃣ TRANSACTION (SAFE RESET)
    =============================== */
    const updatedVehicle = await prisma.$transaction(async (tx) => {
      /* --- Fetch profile rejection state --- */
      const profile = await tx.profiles.findUnique({
        where: { id: driverId },
        select: {
          rejectionParts: true,
          rejectionNote: true,
        },
      });

      const currentRejectionParts = profile?.rejectionParts || [];

      // ❗ REMOVE ONLY "vehicle"
      const updatedRejectionParts = currentRejectionParts.filter(
        (key) => key !== "vehicle",
      );

      /* --- Update Vehicle --- */
      const vehicle = await tx.vehicles.update({
        where: { id: vehicleId },
        data: {
          ...validatedData,

          // 🔁 VEHICLE WASL RESET
          waslEligibility: "pending",
          waslRejectionReason: null,
          waslEligibilityExpiry: null,
          approvalStatus: "pending",
          isApproved: false,
        },
      });

      /* --- Update Driver Profile WASL (PARTIAL) --- */
      await tx.profiles.update({
        where: { id: driverId },
        data: {
          waslSubmission: false,
          waslSubmissionError: null,
          waslEligibility: null,
          waslEligibilityExpiry: null,
          approvalStatus: "pending",

          rejectionParts: updatedRejectionParts,
          rejectionNote:
            updatedRejectionParts.length === 0 ? null : profile.rejectionNote,
        },
      });

      return vehicle;
    });

    /* ===============================
       5️⃣ RESPONSE
    =============================== */
    return responseHandler.success(
      res,
      updatedVehicle,
      successCodes.VEHICLE_UPDATED,
    );
  } catch (error) {
    console.error("Update Vehicle Error:", error);
    return handleZodErrors(res, error);
  }
};

// const updateVehicle = async (req, res) => {
//   try {
//     const { id: userId } = req.user;
//     const driverId = BigInt(userId);
//     const vehicleId = BigInt(req.params.id);

//     /* ===============================
//        1️⃣ VALIDATE PAYLOAD (PARTIAL)
//     =============================== */
//     const validatedData = vehicleSchema.partial().parse(req.body);

//     /* ===============================
//        2️⃣ OWNERSHIP CHECK
//     =============================== */
//     const existingVehicle = await prisma.vehicles.findFirst({
//       where: {
//         id: vehicleId,
//         driverId,
//       },
//     });

//     if (!existingVehicle) {
//       return responseHandler.error(res, errorCodes.VEHICLE_NOT_FOUND);
//     }

//     /* ===============================
//        3️⃣ LICENSE PLATE (OPTIONAL)
//     =============================== */
//     if (validatedData.licensePlate) {
//       const parsedPlate = parseSaudiPlate(validatedData.licensePlate);

//       if (!parsedPlate) {
//         return responseHandler.error(res, errorCodes.INVALID_LICENSE_PLATE);
//       }

//       validatedData.licensePlate = parsedPlate.normalized;
//       validatedData.licensePlateLeft = parsedPlate.letters[2];
//       validatedData.licensePlateMiddle = parsedPlate.letters[1];
//       validatedData.licensePlateRight = parsedPlate.letters[0];
//       validatedData.licensePlateNumber = parsedPlate.number;

//       const plateExists = await prisma.vehicles.findFirst({
//         where: {
//           licensePlate: validatedData.licensePlate,
//           NOT: { id: vehicleId },
//         },
//       });

//       if (plateExists) {
//         return responseHandler.error(res, errorCodes.VEHICLE_ALREADY_EXISTS);
//       }
//     }

//     /* ===============================
//        4️⃣ TRANSACTION (SAFE RESET)
//     =============================== */
//     const updatedVehicle = await prisma.$transaction(async (tx) => {
//       /* --- Fetch profile rejection state --- */
//       const profile = await tx.profiles.findUnique({
//         where: { id: driverId },
//         select: {
//           rejectionParts: true,
//           rejectionNote: true,
//         },
//       });

//       const currentRejectionParts = profile?.rejectionParts || [];

//       // ❗ REMOVE ONLY "vehicle"
//       const updatedRejectionParts = currentRejectionParts.filter(
//         (key) => key !== "vehicle",
//       );

//       /* --- Update Vehicle --- */
//       const vehicle = await tx.vehicles.update({
//         where: { id: vehicleId },
//         data: {
//           ...validatedData,

//           // 🔁 VEHICLE WASL RESET
//           waslEligibility: "pending",
//           waslRejectionReason: null,
//           waslEligibilityExpiry: null,
//           approvalStatus: "pending",
//           isApproved: false,
//         },
//       });

//       /* --- Update Driver Profile WASL (PARTIAL) --- */
//       await tx.profiles.update({
//         where: { id: driverId },
//         data: {
//           waslSubmission: false,
//           waslSubmissionError: null,
//           waslEligibility: null,
//           waslEligibilityExpiry: null,
//           approvalStatus: "pending",

//           rejectionParts: updatedRejectionParts,
//           rejectionNote:
//             updatedRejectionParts.length === 0 ? null : profile.rejectionNote,
//         },
//       });

//       return vehicle;
//     });

//     try {
//       const oldVehicleTypeId = existingVehicle.vehicleTypeId;

//       const newVehicleTypeId =
//         validatedData.vehicleTypeId ?? existingVehicle.vehicleTypeId;

//       if (
//         newVehicleTypeId &&
//         oldVehicleTypeId.toString() !== newVehicleTypeId.toString()
//       ) {
//         console.log("🚗 Vehicle category changed", {
//           driverId: driverId.toString(),
//           oldVehicleTypeId: oldVehicleTypeId.toString(),
//           newVehicleTypeId: newVehicleTypeId.toString(),
//         });

//         const rideMode = "normal"; // or dynamic if needed

//         const locationRaw = await redis.get(`driver:location:${driverId}`);

//         if (locationRaw) {
//           const { lng, lat } = JSON.parse(locationRaw);

//           // 🔥 REMOVE FROM OLD KEY (O(1))
//           const oldKey = await redis.get(`driver:${driverId}:vehicleKey`);

//           if (oldKey) {
//             await redis.zrem(oldKey, driverId.toString());
//             console.log("🧹 Removed from old key:", oldKey);
//           }

//           // 🔥 ADD TO NEW KEY
//           const newKey = `vehicle:${rideMode}:${newVehicleTypeId}`;

//           await redis.geoadd(newKey, lng, lat, driverId.toString());

//           // 🔥 SAVE MAPPING
//           await redis.set(`driver:${driverId}:vehicleKey`, newKey);

//           console.log("✅ Added to new key:", newKey);
//         } else {
//           console.log("⚠️ No location found in Redis");
//         }
//       }
//     } catch (err) {
//       console.error("❌ Redis sync failed:", err);
//     }

//     /* ===============================
//        5️⃣ RESPONSE
//     =============================== */
//     return responseHandler.success(
//       res,
//       updatedVehicle,
//       successCodes.VEHICLE_UPDATED,
//     );
//   } catch (error) {
//     console.error("Update Vehicle Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

const deleteVehicle = async (req, res) => {
  try {
    const vehicleId = BigInt(req.params.id);
    const driverId = BigInt(req.user.id);

    // Check if vehicle exists
    const existingVehicle = await prisma.vehicles.findUnique({
      where: { id: vehicleId, driverId },
    });

    if (!existingVehicle)
      return responseHandler.error(res, errorCodes.VEHICLE_NOT_FOUND);

    // Delete vehicle
    await prisma.vehicles.delete({
      where: { id: vehicleId },
    });

    return responseHandler.success(res, {}, successCodes.VEHICLE_DELETED);
  } catch (error) {
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

// previously worked

// const approveVehicle = async (req, res) => {
//   try {
//     const { driverId } = req.params;
//     const driverIdBig = BigInt(driverId);

//     // 1️⃣ Fetch driver + vehicle
//     const driver = await prisma.profiles.findUnique({
//       where: { id: driverIdBig },
//       include: { Vehicles: true, auth: true },
//     });

//     if (!driver || !driver.Vehicles) {
//       return responseHandler.error(
//         res,
//         errorCodes.NOT_FOUND,
//         "Driver or vehicle not found"
//       );
//     }

//     // 2️⃣ Call WASL
//     const waslResponse = await registerDriverToWASL({
//       driver: {
//         identityNumber: driver.nationalId,
//         dateOfBirthHijri: driver.dateOfBirth_hijri,
//         dateOfBirthGregorian: driver.dateOfBirth_gregorian,
//         emailAddress: driver.email,
//         mobileNumber: `${driver.auth.countryCode}${driver.auth.phoneNumber}`,
//       },
//       vehicle: {
//         sequenceNumber: driver.Vehicles.sequenceNumber,
//         plateLetterRight: driver.Vehicles.licensePlateRight,
//         plateLetterMiddle: driver.Vehicles.licensePlateMiddle,
//         plateLetterLeft: driver.Vehicles.licensePlateLeft,
//         plateNumber: driver.Vehicles.licensePlateNumber,
//         plateType: driver.Vehicles.licensePlateType,
//       },
//     });

//     console.log('waslResponse :', waslResponse.error, waslResponse.resultCode)

//     // 3️⃣ WASL FAILED (network / validation / business)

//     if (!waslResponse.success) {

//       const errorMessage = normalizeWaslError(waslResponse.error || waslResponse.resultCode);

//       console.log('errorMessage : ', errorMessage)

//       await prisma.profiles.update({
//         where: { id: driverIdBig },
//         data: {
//           waslSubmission: false,
//           waslSubmissionError: waslResponse.resultCode
//         },
//       });

//       const errMsg = waslResponse?.resultMsg || waslResponse?.resultCode
//       return responseHandler.error(
//         res,
//         errorCodes.WASL_REGISTRATION_FAILED,
//         null,
//         true,
//         errMsg
//       );
//     }

//     // 4️⃣ WASL SUCCESS but INVALID eligibility
//     if (waslResponse.result?.eligibility !== "VALID") {

//       const rejection = normalizeWaslError(waslResponse.result?.rejectionReasons) || "WASL_ELIGIBILITY_INVALID";

//       await prisma.profiles.update({
//         where: { id: driverIdBig },
//         data: {
//           waslSubmission: false,
//           waslSubmissionError: rejection,
//         },
//       });

//       return responseHandler.error(
//         res,
//         errorCodes.WASL_REGISTRATION_FAILED,
//         null,
//         true,
//         rejection
//       );
//     }

//     if (waslResponse.result?.eligibility == 'VALID') {
//       await prisma.profiles.update({
//         where: { id: driverIdBig },
//         data: {
//           waslSubmission: true,
//           waslSubmissionError: null
//         },
//       });
//     }

//     return responseHandler.success(
//       res,
//       waslResponse,
//       successCodes.WASL_SUBMISSION_IN_PROGRESS
//     );

//   } catch (error) {
//     console.error("Error approving vehicle:", error);
//     return responseHandler.error(
//       res,
//       errorCodes.INTERNAL_SERVER_ERROR,
//       error.message
//     );
//   }
// };

// const rejectVehicle = async (req, res) => {
//   try {
//     const { driverId } = req.params;
//     const { note, fields } = req.body; // Optional rejection note

//     return await prisma.$transaction(async (txn) => {

//       const profile = await txn.profiles.findUnique({
//         where: {
//           id: BigInt(driverId)
//         },
//         select: {
//           authId: true,
//           auth: {
//             select: {
//               countryCode: true,
//               phoneNumber: true
//             }
//           }
//         }
//       })

//       console.log('should delete', profile)

//       await txn.profiles.update({
//         where: {
//           id: BigInt(driverId)
//         },
//         data: {
//           rejectionNote: note || null,
//           rejectionParts: fields || []
//         }
//       })

//       await txn.vehicles.update({
//         where: { driverId: BigInt(driverId) },
//         data: { isApproved: false, approvalStatus: "rejected" },
//       })

//       return responseHandler.success(res, {}, successCodes.VEHICLE_REJECTED);

//     })

//     // const [vehicle, documents] = await prisma.$transaction([

//     //     // Check if vehicle exists
//     //     prisma.documents.updateMany({
//     //         where: { driverId: BigInt(driverId) },
//     //         data: { status: "rejected", isApproved: false, note: note || null },
//     //     })

//     // ])

//   } catch (error) {
//     console.log('approve all vehicles :', error)
//     return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
//   }
// };

// new updated

// new code

const approveVehicle = async (req, res) => {
  try {
    const { driverId } = req.params;
    const driverIdBig = BigInt(driverId);

    const driver = await prisma.profiles.findUnique({
      where: { id: driverIdBig },
      include: { Vehicles: true, auth: true },
    });

    if (!driver || !driver.Vehicles) {
      return responseHandler.error(
        res,
        errorCodes.NOT_FOUND,
        "Driver or vehicle not found",
      );
    }

    // 🔹 Log WASL requested
    // await prisma.vehicleApprovalHistory.create({
    //   data: {
    //     driverId: driverIdBig,
    //     vehicleId: driver.Vehicles.id,
    //     action: "wasl_requested",
    //     performedBy: "system"
    //   }
    // });

    const waslResponse = await registerDriverToWASL({
      driver: {
        identityNumber: driver.nationalId,
        dateOfBirthHijri: driver.dateOfBirth_hijri,
        dateOfBirthGregorian: driver.dateOfBirth_gregorian,
        emailAddress: driver.email,
        mobileNumber: `${driver.auth.countryCode}${driver.auth.phoneNumber}`,
      },
      vehicle: {
        sequenceNumber: driver.Vehicles.sequenceNumber,
        plateLetterRight: driver.Vehicles.licensePlateRight,
        plateLetterMiddle: driver.Vehicles.licensePlateMiddle,
        plateLetterLeft: driver.Vehicles.licensePlateLeft,
        plateNumber: driver.Vehicles.licensePlateNumber,
        plateType: driver.Vehicles.licensePlateType,
      },
    });

    /* ❌ WASL FAILURE */
    if (!waslResponse.success) {
      const errorMessage = normalizeWaslError(
        waslResponse.error || waslResponse.resultCode,
      );

      await prisma.$transaction(async (tx) => {
        await tx.profiles.update({
          where: { id: driverIdBig },
          data: {
            waslSubmission: false,
            waslSubmissionError: errorMessage,
          },
        });

        // await logVehicleHistory(tx, {
        //   driverId,
        //   vehicleId: driver.Vehicles.id,
        //   action: "wasl_failed",
        //   performedBy: "system",
        //   reason: errorMessage
        // });
      });

      return responseHandler.error(
        res,
        errorCodes.WASL_REGISTRATION_FAILED,
        null,
        true,
        errorMessage === "bad_request"
          ? "WASL validation failed. Please check the entered details."
          : errorMessage,
      );
    }

    /* ❌ WASL INVALID */
    if (waslResponse.result?.eligibility !== "VALID") {
      const rejection =
        normalizeWaslError(waslResponse.result?.rejectionReasons) ||
        "WASL_ELIGIBILITY_INVALID";

      await prisma.$transaction(async (tx) => {
        await tx.profiles.update({
          where: { id: driverIdBig },
          data: {
            waslSubmission: false,
            waslSubmissionError: rejection,
          },
        });

        // await logVehicleHistory(tx, {
        //   driverId,
        //   vehicleId: driver.Vehicles.id,
        //   action: "wasl_invalid",
        //   performedBy: "system",
        //   reason: rejection
        // });
      });

      return responseHandler.error(
        res,
        errorCodes.WASL_REGISTRATION_FAILED,
        null,
        true,
        rejection,
      );
    }

    /* ✅ WASL VALID */
    await prisma.$transaction(async (tx) => {
      await tx.profiles.update({
        where: { id: driverIdBig },
        data: {
          waslSubmission: true,
          waslSubmissionError: null,
        },
      });

      // await logVehicleHistory(tx, {
      //   driverId,
      //   vehicleId: driver.Vehicles.id,
      //   action: "wasl_valid",
      //   performedBy: "system"
      // });
    });

    return responseHandler.success(
      res,
      waslResponse,
      successCodes.WASL_SUBMISSION_IN_PROGRESS,
    );
  } catch (error) {
    console.error("Error approving vehicle:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const rejectVehicle = async (req, res) => {
  try {
    const { driverId } = req.params;
    const { note, fields } = req.body;

    await prisma.$transaction(async (tx) => {
      const vehicle = await tx.vehicles.findUnique({
        where: { driverId: BigInt(driverId) },
      });

      const profile = await tx.profiles.update({
        where: { id: BigInt(driverId) },
        data: {
          rejectionNote: note || null,
          rejectionParts: fields || [],
        },
        include: {
          auth: true,
        },
      });

      await tx.vehicles.update({
        where: { driverId: BigInt(driverId) },
        data: {
          isApproved: false,
          approvalStatus: "rejected",
        },
      });

      await logVehicleHistory(tx, {
        driverId,
        vehicleId: vehicle?.id,
        action: "admin_rejected",
        performedBy: "admin",
        actorId: req.user.id,
        reason: note,
        affectedFields: fields || [],
      });

      const countryCode = profile?.auth?.countryCode;
      const phoneNumber = profile?.auth?.phoneNumber;

      await moraGateway.sendSMS(
        `${countryCode}${phoneNumber}`,
        `Hi! Your Droobnasa account was rejected: ${note}. Please update details and resubmit.`,
      );
    });

    return responseHandler.success(res, {}, successCodes.VEHICLE_REJECTED);
  } catch (error) {
    console.error(error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

// Document

// Create a single document

// const createDocument = async (req, res) => {
//   try {
//     const { id: driverId, authId } = req.user;
//     const { isAllUploaded } = req.query;

//     /* ===============================
//        1️⃣ VALIDATE PAYLOAD
//     =============================== */
//     const validatedData = documentSchema.parse({
//       driverId: BigInt(driverId),
//       ...req.body,
//     });

//     /* ===============================
//        2️⃣ TRANSACTION
//     =============================== */
//     const document = await prisma.$transaction(async (tx) => {
//       /* --- Create document --- */
//       const doc = await tx.documents.create({
//         data: validatedData,
//       });

//       /* ===============================
//          3️⃣ HANDLE FINAL UPLOAD FLAG
//       =============================== */
//       if (isAllUploaded === "true") {
//         /* --- Update auth flag --- */
//         await tx.auth.update({
//           where: { id: BigInt(authId) },
//           data: { isDocumentUploaded: true },
//         });

//         /* --- Fetch profile rejection state --- */
//         const profile = await tx.profiles.findUnique({
//           where: { id: BigInt(driverId) },
//           select: {
//             rejectionParts: true,
//             rejectionNote: true,
//           },
//         });

//         const currentRejectionParts = profile?.rejectionParts || [];

//         // ✅ Remove ONLY "document"
//         const updatedRejectionParts = currentRejectionParts.filter(
//           (key) => key !== "document"
//         );

//         /* --- Update profile WASL state --- */
//         await tx.profiles.update({
//           where: { id: BigInt(driverId) },
//           data: {
//             waslSubmission: false,
//             waslSubmissionError: null,
//             waslEligibility: null,
//             waslEligibilityExpiry: null,
//             approvalStatus: "pending",

//             rejectionParts: updatedRejectionParts,
//             rejectionNote:
//               updatedRejectionParts.length === 0
//                 ? null
//                 : profile.rejectionNote,
//           },
//         });
//       }

//       return doc;
//     });

//     /* ===============================
//        4️⃣ RESPONSE
//     =============================== */
//     return responseHandler.success(
//       res,
//       document,
//       successCodes.DOCUMENT_CREATED
//     );
//   } catch (error) {
//     console.error("Create Document Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

const createDocument = async (req, res) => {
  try {
    const { id: driverId, authId } = req.user;
    const { isAllUploaded } = req.query;

    /* ===============================
       1️⃣ VALIDATE PAYLOAD
    =============================== */
    const validatedData = documentSchema.parse({
      driverId: BigInt(driverId),
      ...req.body,
    });

    const document = await prisma.$transaction(async (tx) => {
      /* --- Create document --- */
      const doc = await tx.documents.create({
        data: validatedData,
      });

      if (isAllUploaded === "true") {
        await tx.auth.update({
          where: { id: BigInt(authId) },
          data: { isDocumentUploaded: true },
        });

        const profile = await tx.profiles.findUnique({
          where: { id: BigInt(driverId) },
          select: {
            rejectionParts: true,
            rejectionNote: true,
          },
        });

        const currentRejectionParts = profile?.rejectionParts || [];
        const hadDocumentRejection = currentRejectionParts.includes("document");

        /* ❗ Remove ONLY "document" */
        const updatedRejectionParts = currentRejectionParts.filter(
          (key) => key !== "document",
        );

        /* --- Update profile WASL state --- */
        await tx.profiles.update({
          where: { id: BigInt(driverId) },
          data: {
            waslSubmission: false,
            waslSubmissionError: null,
            waslEligibility: null,
            waslEligibilityExpiry: null,
            approvalStatus: "pending",

            rejectionParts: updatedRejectionParts,
            rejectionNote:
              updatedRejectionParts.length === 0 ? null : profile.rejectionNote,
          },
        });

        if (updatedRejectionParts == 0) {
          console.log(
            "updatedRejectionParts document : ",
            updatedRejectionParts,
            updatedRejectionParts.length,
          );
          await tx.vehicles.update({
            where: {
              driverId: BigInt(driverId),
            },
            data: {
              waslEligibility: "pending",
              waslRejectionReason: null,
              waslEligibilityExpiry: null,
              approvalStatus: "pending",
              isApproved: false,
            },
          });
        }

        /* ===============================
           🧾 HISTORY — ONLY ON UPDATE
        =============================== */
        if (hadDocumentRejection) {
          await logVehicleHistory(tx, {
            driverId,
            action: "driver_uploaded_documents",
            performedBy: "driver",
            actorId: driverId,
            affectedFields: ["document"],
          });
        }
      }

      return doc;
    });

    /* ===============================
       4️⃣ RESPONSE
    =============================== */
    return responseHandler.success(
      res,
      document,
      successCodes.DOCUMENT_CREATED,
    );
  } catch (error) {
    console.error("Create Document Error:", error);
    return handleZodErrors(res, error);
  }
};

// Create multiple documents
const createMultipleDocuments = async (req, res) => {
  try {
    const documents = req.body.documents;
    const { id: driverId } = req.user;

    if (!Array.isArray(documents) || documents.length === 0) {
      return responseHandler.error(
        res,
        errorCodes.INVALID_INPUT,
        "Documents array is required",
      );
    }

    const validatedDocuments = documents.map((doc) =>
      documentSchema.parse({ driverId, ...doc }),
    );

    const createdDocuments = await prisma.documents.createMany({
      data: validatedDocuments,
    });

    return responseHandler.success(
      res,
      createdDocuments,
      successCodes.DOCUMENTS_CREATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Update a document
// const updateDocument = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const validatedData = updateDocumentSchema.parse(req.body);

//     const updatedDocument = await prisma.documents.update({
//       where: { id: BigInt(id) },
//       data: validatedData
//     });

//     return responseHandler.success(res, updatedDocument, successCodes.DOCUMENT_UPDATED);
//   } catch (error) {
//     return handleZodErrors(res, error);
//   }
// };

const updateDocument = async (req, res) => {
  try {
    const { id } = req.params;
    const driverId = BigInt(req.user.id);

    const validatedData = updateDocumentSchema.parse(req.body);

    const updatedDocument = await prisma.$transaction(async (tx) => {
      // 🔒 Ownership check
      const document = await tx.documents.findFirst({
        where: {
          id: BigInt(id),
          driverId,
        },
      });

      if (!document) {
        throw new Error("DOCUMENT_NOT_FOUND");
      }

      // 📄 Update document
      const updated = await tx.documents.update({
        where: { id: BigInt(id) },
        data: validatedData,
      });

      // 🔁 RESET DRIVER WASL STATE
      await tx.profiles.update({
        where: { id: driverId },
        data: {
          waslSubmission: true,
          waslSubmissionError: null,
          waslEligibility: null,
          waslRejectionReason: null,
          waslEligibilityExpiry: null,
          approvalStatus: "pending",
          rejectionNote: null,
          rejectionParts: [],
        },
      });

      return updated;
    });

    return responseHandler.success(
      res,
      updatedDocument,
      successCodes.DOCUMENT_UPDATED,
    );
  } catch (error) {
    if (error.message === "DOCUMENT_NOT_FOUND") {
      return responseHandler.error(res, errorCodes.DOCUMENT_NOT_FOUND);
    }
    return handleZodErrors(res, error);
  }
};

// Approve/Reject document with optional note
const approveDocument = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate document existence
    const document = await prisma.documents.findUnique({
      where: { id: BigInt(id) },
    });
    if (!document) {
      return responseHandler.error(res, errorCodes.DOCUMENT_NOT_FOUND);
    }

    // Update status to APPROVED
    const updatedDocument = await prisma.documents.update({
      where: { id: BigInt(id) },
      data: { status: "approved", isApproved: true },
    });

    return responseHandler.success(
      res,
      updatedDocument,
      successCodes.DOCUMENT_APPROVED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const rejectDocument = async (req, res) => {
  try {
    const { id } = req.params;
    const { note } = req.body; // Optional rejection note

    // Validate document existence
    const document = await prisma.documents.findUnique({
      where: { id: BigInt(id) },
    });
    if (!document) {
      return responseHandler.error(res, errorCodes.DOCUMENT_NOT_FOUND);
    }

    // Update status to REJECTED
    const updatedDocument = await prisma.documents.update({
      where: { id: BigInt(id) },
      data: { status: "rejected", isApproved: false, note: note || null },
    });

    return responseHandler.success(
      res,
      updatedDocument,
      successCodes.DOCUMENT_REJECTED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Delete a document
// const deleteDocument = async (req, res) => {
//   try {
//     const { id } = req.params;

//     await prisma.documents.delete({ where: { id: BigInt(id) } });

//     return responseHandler.success(res, null, successCodes.DOCUMENT_DELETED);
//   } catch (error) {
//     return handleZodErrors(res, error);
//   }
// };

const deleteDocument = async (req, res) => {
  try {
    const { id } = req.params;

    await prisma.documents.update({
      where: { id: BigInt(id) },
      data: { isActive: false }, // ✅ soft delete
    });

    return responseHandler.success(res, null, successCodes.DOCUMENT_DELETED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Get all documents by driverId
// const getAllDriverDocuments = async (req, res) => {
//   try {
//     const driverId = req.params.id;
//     const { documentType, status, page = 1, limit = 10 } = req.query;

//     // Convert to appropriate data types
//     const pageNumber = parseInt(page);
//     const pageSize = parseInt(limit);

//     // Validate driverId
//     if (!driverId || isNaN(driverId)) {
//       return responseHandler.error(res, errorCodes.INVALID_INPUT);
//     }

//     // Construct the filter object dynamically
//     const filters = {
//       driverId: BigInt(driverId),
//       ...(documentType ? { documentType } : {}),
//       ...(status ? { status } : {}),
//     };

//     // Fetch documents with pagination & filtering
//     const documents = await prisma.documents.findMany({
//       where: filters,
//       skip: (pageNumber - 1) * pageSize,
//       take: pageSize,
//       orderBy: { createdAt: "desc" }, // Order by latest created document
//     });

//     // Get total document count for pagination
//     const totalDocuments = await prisma.documents.count({ where: filters });

//     return responseHandler.success(res, {
//       documents,
//       total: totalDocuments,
//       page: Number(pageNumber),
//       totalPages: Math.ceil(totalDocuments / pageSize),
//       limit: Number(limit)
//     }, successCodes.DOCUMENTS_FETCHED);
//   } catch (error) {
//     return handleZodErrors(res, error);
//   }
// };

const getAllDriverDocuments = async (req, res) => {
  try {
    const driverId = req.params.id;
    const { documentType, status, page = 1, limit = 10 } = req.query;

    const pageNumber = parseInt(page);
    const pageSize = parseInt(limit);

    if (!driverId || isNaN(driverId)) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const filters = {
      driverId: BigInt(driverId),
      isActive: true, // ✅ add this
      ...(documentType ? { documentType } : {}),
      ...(status ? { status } : {}),
    };

    // Fetch documents with pagination
    const documents = await prisma.documents.findMany({
      where: filters,
      skip: (pageNumber - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: "desc" },
    });

    // Generate viewURL for each document
    const documentsWithViewURL = await Promise.all(
      documents.map(async (doc) => {
        const viewURL = await generateViewUrl(doc.filekey);
        return {
          ...doc,
          viewURL,
        };
      }),
    );

    const totalDocuments = await prisma.documents.count({ where: filters });

    return responseHandler.success(
      res,
      {
        documents: documentsWithViewURL,
        total: totalDocuments,
        page: Number(pageNumber),
        totalPages: Math.ceil(totalDocuments / pageSize),
        limit: Number(limit),
      },
      successCodes.DOCUMENTS_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getAllDriverOldDocuments = async (req, res) => {
  try {
    const driverId = req.params.id;
    const { documentType, status, page = 1, limit = 10 } = req.query;

    const pageNumber = parseInt(page);
    const pageSize = parseInt(limit);

    if (!driverId || isNaN(driverId)) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const filters = {
      driverId: BigInt(driverId),
      isActive: false, // ✅ add this
      ...(documentType ? { documentType } : {}),
      ...(status ? { status } : {}),
    };

    // Fetch documents with pagination
    const documents = await prisma.documents.findMany({
      where: filters,
      skip: (pageNumber - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: "desc" },
    });

    // Generate viewURL for each document
    const documentsWithViewURL = await Promise.all(
      documents.map(async (doc) => {
        const viewURL = await generateViewUrl(doc.filekey);
        return {
          ...doc,
          viewURL,
        };
      }),
    );

    const totalDocuments = await prisma.documents.count({ where: filters });

    return responseHandler.success(
      res,
      {
        documents: documentsWithViewURL,
        total: totalDocuments,
        page: Number(pageNumber),
        totalPages: Math.ceil(totalDocuments / pageSize),
        limit: Number(limit),
      },
      successCodes.DOCUMENTS_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const createVehicleCategory = async (req, res) => {
  try {
    const { translation } = req.body;
    // expected: { translation: [ { name, description?, languageCode } ] }

    if (
      !translation ||
      !Array.isArray(translation) ||
      translation.length === 0
    ) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    // Validate each translation using vehicleCategorySchema
    const validatedTranslations = [];
    for (const t of translation) {
      const validated = vehicleCategorySchema.parse(t);
      validatedTranslations.push(validated);
    }

    // Check if any category translation already exists
    const existingTranslation =
      await prisma.vehicleCategoryTranslation.findFirst({
        where: {
          OR: validatedTranslations.map((t) => ({ name: t.name })),
        },
      });

    if (existingTranslation) {
      return responseHandler.error(
        res,
        errorCodes.VEHICLE_CATEGORY_ALREADY_EXISTS,
      );
    }

    // Create category with translations
    const category = await prisma.vehicleCategory.create({
      data: {
        translations: {
          create: validatedTranslations,
        },
      },
      include: { translations: true },
    });

    return responseHandler.success(
      res,
      category,
      successCodes.VEHICLE_CATEGORY_CREATED,
    );
  } catch (error) {
    console.error("Error creating category:", error);
    return handleZodErrors(res, error);
  }
};

// const getAllVehicleCategories = async (req, res) => {
//   try {
//     const {id:userId,role} = req.user
//     const userLang = res.locals.lang || "en";
//     const { page = 1, limit = 10, search = "" } = req.query;

//     const skip = (parseInt(page) - 1) * parseInt(limit);
//     const take = parseInt(limit);

//     console.log('search : ', search)
//     // Fetch categories with translations in userLang that match search
//     const [categories, totalCount] = await Promise.all([
//       prisma.vehicleCategory.findMany({
//         where: {
//           translations: {
//             some: {
//               languageCode: userLang,
//               name: { contains: search, mode: "insensitive" }
//             }
//           }
//         },
//         skip,
//         take,
//         orderBy: { createdAt: "desc" },
//         include: {
//           translations: {
//             where: { languageCode: userLang },
//             select: { name: true, description: true }
//           }
//         }
//       }),
//       prisma.vehicleCategory.count({
//         where: {
//           translations: {
//             some: {
//               languageCode: userLang,
//               name: { contains: search, mode: "insensitive" }
//             }
//           }
//         }
//       })
//     ]);

//     // If no categories have translation in userLang matching search
//     if (!categories.length) {
//       return responseHandler.error(res, errorCodes.NO_VEHICLE_CATEGORIES_FOUND);
//     }

//     // Flatten output: id + name + description
//     const result = categories.map(c => {
//       const translation = c.translations[0]; // userLang filtered already
//       return {
//         id: c.id,
//         name: translation?.name || null,
//         description: translation?.description || null
//       };
//     });

//     return responseHandler.success(res, {
//       categories: result.length > 0 ? result : [],
//       total: totalCount,
//       page: parseInt(page),
//       limit: parseInt(limit),
//       totalPages: Math.ceil(totalCount / take)
//     }, successCodes.VEHICLE_CATEGORY_LIST_FETCHED);

//   } catch (error) {
//     return handleZodErrors(res, error);
//   }
// };

const getAllVehicleCategories = async (req, res) => {
  try {
    const { id: userId, role } = req.user;
    const userLang = res.locals.lang || "en";
    const { page = 1, limit = 10, search = "" } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    // Role-based access
    const statusFilter = role !== "admin" ? { isActive: true } : {};
    // Admin = {} (no filter)
    // Non-admin = { isActive: true }

    const searchFilter = {
      translations: {
        some: {
          languageCode: userLang,
          name: { contains: search, mode: "insensitive" },
        },
      },
    };

    // Fetch categories and count
    const [categories, totalCount] = await Promise.all([
      prisma.vehicleCategory.findMany({
        where: {
          ...statusFilter, // ← ADDED
          ...searchFilter,
        },
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          translations: {
            where: { languageCode: userLang },
            select: { name: true, description: true },
          },
        },
      }),

      prisma.vehicleCategory.count({
        where: {
          ...statusFilter, // ← ADDED
          ...searchFilter,
        },
      }),
    ]);

    if (!categories.length) {
      return responseHandler.error(res, errorCodes.NO_VEHICLE_CATEGORIES_FOUND);
    }

    const result = categories.map((c) => {
      const t = c.translations[0];
      return {
        id: c.id,
        name: t?.name || null,
        description: t?.description || null,
        isActive: c.isActive,
      };
    });

    return responseHandler.success(
      res,
      {
        categories: result.length > 0 ? result : [],
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / take),
      },
      successCodes.VEHICLE_CATEGORY_LIST_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const updateVehicleCategory = async (req, res) => {
  try {
    const id = BigInt(req.params.id);
    const { translation } = req.body;

    if (
      !translation ||
      !Array.isArray(translation) ||
      translation.length === 0
    ) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const validatedTranslations = [];
    for (const t of translation) {
      try {
        const validated = vehicleCategorySchema.parse(t);
        validatedTranslations.push(validated);
      } catch (err) {
        return responseHandler.error(res, {
          code: "INVALID_CATEGORY",
          message:
            err.errors?.[0]?.message || "Invalid category name or languageCode",
        });
      }
    }

    const existingCategory = await prisma.vehicleCategory.findUnique({
      where: { id },
      include: { translations: true },
    });

    if (!existingCategory) {
      return responseHandler.error(res, errorCodes.VEHICLE_CATEGORY_NOT_FOUND);
    }

    // Replace translations
    const updatedCategory = await prisma.vehicleCategory.update({
      where: { id },
      data: {
        translations: {
          deleteMany: {},
          create: validatedTranslations,
        },
      },
      include: { translations: true },
    });

    return responseHandler.success(
      res,
      updatedCategory,
      successCodes.VEHICLE_CATEGORY_UPDATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const vehicleCategoryEnable = async (req, res) => {
  try {
    const id = BigInt(req.params.id);

    const existingCategory = await prisma.vehicleCategory.findUnique({
      where: { id },
    });

    if (!existingCategory) {
      return responseHandler.error(res, errorCodes.VEHICLE_CATEGORY_NOT_FOUND);
    }

    // Replace translations
    const updatedCategory = await prisma.vehicleCategory.update({
      where: { id },
      data: {
        isActive: true,
      },
    });

    return responseHandler.success(
      res,
      updatedCategory,
      successCodes.VEHICLE_CATEGORY_ENABLED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const vehicleCategoryDisable = async (req, res) => {
  try {
    const id = BigInt(req.params.id);

    const existingCategory = await prisma.vehicleCategory.findUnique({
      where: { id },
    });

    if (!existingCategory) {
      return responseHandler.error(res, errorCodes.VEHICLE_CATEGORY_NOT_FOUND);
    }

    // Replace translations
    const updatedCategory = await prisma.vehicleCategory.update({
      where: { id },
      data: {
        isActive: false,
      },
    });

    return responseHandler.success(
      res,
      updatedCategory,
      successCodes.VEHICLE_CATEGORY_DISABLED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const deleteVehicleCategory = async (req, res) => {
  try {
    const id = BigInt(req.params.id);

    const existingCategory = await prisma.vehicleCategory.findUnique({
      where: { id },
      include: { vehicleTypes: true },
    });

    if (!existingCategory) {
      return responseHandler.error(res, errorCodes.VEHICLE_CATEGORY_NOT_FOUND);
    }

    if (existingCategory.vehicleTypes.length > 0) {
      return responseHandler.error(res, errorCodes.VEHICLE_CATEGORY_IN_USE);
    }

    await prisma.vehicleCategory.delete({ where: { id } });

    return responseHandler.success(
      res,
      {},
      successCodes.VEHICLE_CATEGORY_DELETED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getAllVehicleTypesByCategory = async (req, res) => {
  try {
    const { categoryId } = req.params;
    const { search = "" } = req.query; // ✅ added search query param
    const userLang = res.locals.lang || "en";

    const vehicleTypes = await prisma.vehicleTypes.findMany({
      where: {
        categoryId: BigInt(categoryId),
        isActive: true,
        translations: {
          some: {
            languageCode: userLang,
            name: { contains: search, mode: "insensitive" }, // ✅ search applied
          },
        },
      },
      include: {
        translations: {
          where: { languageCode: userLang },
          take: 1,
        },
      },
    });

    if (!vehicleTypes.length) {
      return responseHandler.error(res, errorCodes.VEHICLE_TYPE_NOT_FOUND);
    }

    const data = vehicleTypes.map((v) => ({
      id: v.id,
      name: v.translations[0]?.name || "",
      isActive: v.isActive,
    }));

    return responseHandler.success(
      res,
      data,
      successCodes.VEHICLE_TYPES_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// const getBrands = async (req, res) => {
//   try {
//     const userLang = res.locals.lang || "en";

//     const brands = await prisma.vehicleBrand.findMany({
//       orderBy: { createdAt: "desc" },
//       include: {
//         translations: {
//           where: { languageCode: userLang },
//           select: { name: true },
//         },
//       },
//     });

//     if (!brands || brands.length === 0) {
//       return responseHandler.error(res, errorCodes.BRAND_NOT_FOUND);
//     }

//     // Flatten output → { id, name }
//     const result = brands.map(b => ({
//       id: b.id,
//       name: b.translations[0]?.name || null,
//     }));

//     return responseHandler.success(res, result, successCodes.BRAND_FETCHED);
//   } catch (error) {
//     return handleZodErrors(res, error);
//   }
// };

const getBrands = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";

    const brands = await prisma.vehicleBrand.findMany({
      where: {
        vehicleModels: { some: {} },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        translations: {
          where: { languageCode: userLang },
          select: { name: true },
          take: 1,
        },
      },
    });

    if (!brands.length) {
      return responseHandler.error(res, errorCodes.BRAND_NOT_FOUND);
    }

    const result = brands.map((b) => ({
      id: b.id,
      name: b.translations[0]?.name || null,
    }));

    return responseHandler.success(res, result, successCodes.BRAND_FETCHED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getAllBrands = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const search = req.query.search?.trim() || "";

    // Build the translations filter
    const translationFilter = { languageCode: userLang };
    if (search) {
      translationFilter.name = { contains: search, mode: "insensitive" };
    }

    // Fetch brands with translations in userLang and matching search
    const [brands, totalCount] = await Promise.all([
      prisma.vehicleBrand.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        where: {
          translations: {
            some: translationFilter,
          },
        },
        include: {
          translations: {
            where: { languageCode: userLang },
            select: { name: true },
          },
        },
      }),
      prisma.vehicleBrand.count({
        where: {
          translations: {
            some: translationFilter,
          },
        },
      }),
    ]);

    const result = brands.map((b) => ({
      id: b.id,
      name: b.translations[0]?.name || null,
    }));

    return responseHandler.success(
      res,
      {
        data: result,
        total: totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit),
      },
      successCodes.BRAND_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getBrandById = async (req, res) => {
  const id = BigInt(req.params.id);
  const userLang = res.locals.lang || "en";

  try {
    const brand = await prisma.vehicleBrand.findUnique({
      where: { id },
      include: {
        translations: {
          where: { languageCode: userLang },
          select: { name: true },
        },
      },
    });

    if (!brand) {
      return responseHandler.error(res, errorCodes.BRAND_NOT_FOUND);
    }

    const result = {
      id: brand.id,
      name: brand.translations[0]?.name || null,
    };

    return responseHandler.success(res, result, successCodes.BRAND_FETCHED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const createBrand = async (req, res) => {
  try {
    const { translation } = req.body;
    // expected: { translation: [ { name: "tata", languageCode: "en" }, { name: "تاتا", languageCode: "ar" } ] }

    if (
      !translation ||
      !Array.isArray(translation) ||
      translation.length === 0
    ) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    // Step 0: Validate each translation using new schema
    const validatedTranslations = [];
    for (const t of translation) {
      const validated = vehicleBrandSchema.parse(t);
      validatedTranslations.push(validated);
    }

    // Step 1: Check if any translation already exists
    const existingTranslation = await prisma.vehicleBrandTranslation.findFirst({
      where: {
        OR: validatedTranslations.map((t) => ({ name: t.name })),
      },
    });

    if (existingTranslation) {
      return responseHandler.error(res, errorCodes.BRAND_ALREADY_EXISTS);
    }

    // Step 2: Create brand with translations
    const brand = await prisma.vehicleBrand.create({
      data: {
        translations: {
          create: validatedTranslations,
        },
      },
      include: { translations: true },
    });

    return responseHandler.success(res, brand, successCodes.BRAND_CREATED);
  } catch (error) {
    console.error("Error creating brand:", error);
    return handleZodErrors(res, error);
  }
};

const updateBrand = async (req, res) => {
  try {
    const id = BigInt(req.params.id);
    const { translation } = req.body;
    // expected: { translation: [ { name: "tata", languageCode: "en" }, { name: "تاتا", languageCode: "ar" } ] }

    if (
      !translation ||
      !Array.isArray(translation) ||
      translation.length === 0
    ) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    console.log("transaltion : ", translation);
    // Validate each translation using your new schema
    const validatedTranslations = [];
    for (const t of translation) {
      const validated = vehicleBrandSchema.parse(t);
      validatedTranslations.push(validated);
    }

    // Update translations: delete old ones and create new
    const brand = await prisma.vehicleBrand.update({
      where: { id },
      data: {
        translations: {
          deleteMany: {}, // remove old translations
          create: validatedTranslations, // add new translations
        },
      },
      include: { translations: true },
    });

    return responseHandler.success(res, brand, successCodes.BRAND_UPDATED);
  } catch (error) {
    console.error("Error updating brand:", error);
    return handleZodErrors(res, error);
  }
};

const deleteBrand = async (req, res) => {
  try {
    const id = BigInt(req.params.id);

    // Check if brand is linked to any model
    const brandInUse = await prisma.vehicleModel.findFirst({
      where: { brandId: id },
    });

    if (brandInUse) {
      // If models exist → restrict deletion
      return responseHandler.error(res, errorCodes.BRAND_IN_USE);
    }

    // Safe to delete brand
    await prisma.vehicleBrand.delete({
      where: { id },
    });

    return responseHandler.success(res, {}, successCodes.BRAND_DELETED);
  } catch (error) {
    console.error("Error deleting brand:", error);
    return responseHandler.error(res, errorCodes.BRAND_DELETE_ERROR);
  }
};

const createColor = async (req, res) => {
  try {
    const data = createVehicleColorSchema.parse(req.body);

    // Check duplicate name in any translation
    const exists = await prisma.vehicleColorTranslation.findFirst({
      where: {
        OR: data.translations.map((t) => ({ name: t.name })),
      },
    });

    if (exists) {
      return responseHandler.error(res, errorCodes.COLOR_ALREADY_EXISTS);
    }

    const color = await prisma.vehicleColors.create({
      data: {
        code: data.code,
        translations: { create: data.translations },
      },
      include: { translations: true },
    });

    return responseHandler.success(res, color, successCodes.COLOR_CREATED);
  } catch (error) {
    console.error("Error creating color:", error);
    return handleZodErrors(res, error);
  }
};

const updateColor = async (req, res) => {
  try {
    const id = BigInt(req.params.id);
    const data = updateVehicleColorSchema.parse({ ...req.body, id });

    const color = await prisma.vehicleColors.update({
      where: { id },
      data: {
        code: data.code,
        translations: {
          deleteMany: {},
          create: data.translations ?? [],
        },
      },
      include: { translations: true },
    });

    return responseHandler.success(res, color, successCodes.COLOR_UPDATED);
  } catch (error) {
    console.error("Error updating color:", error);
    return handleZodErrors(res, error);
  }
};

const deleteColor = async (req, res) => {
  try {
    const id = BigInt(req.params.id);

    // Check if color exists AND if any vehicle is using it — in ONE optimized transaction
    const [colorExists, colorInUse] = await prisma.$transaction([
      prisma.vehicleColors.count({ where: { id } }),
      prisma.vehicles.count({ where: { colorId: id } }),
    ]);

    if (colorExists === 0) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    if (colorInUse > 0) {
      return responseHandler.error(res, errorCodes.COLOR_IN_USE);
    }

    // Safe to delete
    await prisma.vehicleColors.delete({ where: { id } });

    return responseHandler.success(res, null, successCodes.COLOR_DELETED);
  } catch (error) {
    console.error("Error deleting color:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

// const getColors = async (req, res) => {
//   try {
//     const userLang = res.locals.lang || "en";

//     // Pagination input
//     const page = Number(req.query.page) || 1;
//     const limit = Number(req.query.limit) || 10;
//     const skip = (page - 1) * limit;

//     // Total count
//     const total = await prisma.vehicleColors.count();

//     // Fetch paginated colors
//     const colors = await prisma.vehicleColors.findMany({
//       skip,
//       take: limit,
//       select: {
//         id: true,
//         code: true,
//         createdAt: true,
//         updatedAt: true,
//         translations: {
//           where: { languageCode: userLang },
//           select: { name: true, languageCode: true }
//         }
//       },
//       orderBy: { id: "desc" }
//     });

//     // Format response
//     const formatted = colors.map(c => ({
//       id: c.id,
//       code: c.code,
//       name: c.translations?.[0]?.name || null,
//       languageCode: c.translations?.[0]?.languageCode || userLang,
//       createdAt: c.createdAt,
//       updatedAt: c.updatedAt
//     }));

//     return responseHandler.success(res, {
//       page,
//       limit,
//       total,
//       totalPages: Math.ceil(total / limit),
//       data: formatted
//     }, successCodes.DATA_FETCHED);

//   } catch (error) {
//     console.error("Error fetching colors:", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };

const getColors = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";

    // Pagination
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    // Search term normalized
    const search = (req.query.search || "").trim().toLowerCase();

    // Total count with search
    const total = await prisma.vehicleColors.count({
      where: search
        ? {
            translations: {
              some: {
                languageCode: userLang,
                name: {
                  contains: search,
                  mode: "insensitive",
                },
              },
            },
          }
        : {},
    });

    // Fetch filtered colors
    const colors = await prisma.vehicleColors.findMany({
      skip,
      take: limit,
      where: search
        ? {
            translations: {
              some: {
                languageCode: userLang,
                name: {
                  contains: search,
                  mode: "insensitive",
                },
              },
            },
          }
        : {},
      select: {
        id: true,
        code: true,
        createdAt: true,
        updatedAt: true,
        translations: {
          where: { languageCode: userLang },
          select: { name: true, languageCode: true },
        },
      },
      orderBy: { id: "desc" },
    });

    // Format response
    const formatted = colors.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.translations?.[0]?.name || null,
      languageCode: c.translations?.[0]?.languageCode || userLang,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }));

    return responseHandler.success(
      res,
      {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        data: formatted,
      },
      successCodes.DATA_FETCHED,
    );
  } catch (error) {
    console.error("Error fetching colors:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const getColorsList = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";

    const colors = await prisma.vehicleColors.findMany({
      select: {
        id: true,
        code: true,
        createdAt: true,
        updatedAt: true,
        translations: {
          where: { languageCode: userLang },
          select: { name: true, languageCode: true },
        },
      },
      orderBy: { id: "desc" },
    });

    // Format output
    const formatted = colors.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.translations?.[0]?.name || null,
      languageCode: c.translations?.[0]?.languageCode || userLang,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }));

    return responseHandler.success(res, formatted, successCodes.DATA_FETCHED);
  } catch (error) {
    console.error("Error fetching colors:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const getColorById = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";
    const id = BigInt(req.params.id);

    const color = await prisma.vehicleColors.findUnique({
      where: { id },
      select: {
        id: true,
        code: true,
        createdAt: true,
        updatedAt: true,
        translations: {
          where: { languageCode: userLang },
          select: { name: true, languageCode: true },
        },
      },
    });

    if (!color) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    // Format final object
    const formatted = {
      id: color.id,
      code: color.code,
      name: color.translations?.[0]?.name || null,
      languageCode: color.translations?.[0]?.languageCode || userLang,
      createdAt: color.createdAt,
      updatedAt: color.updatedAt,
    };

    return responseHandler.success(res, formatted, successCodes.DATA_FETCHED);
  } catch (error) {
    console.error("Error fetching color:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const createModel = async (req, res) => {
  try {
    const data = createVehicleModelSchema.parse(req.body);

    // Check duplicate name ONLY within the same brand
    const exists = await prisma.vehicleModelTranslation.findFirst({
      where: {
        AND: [
          {
            OR: data.translations.map((t) => ({ name: t.name })),
          },
          {
            model: {
              brandId: data.brandId, // Scopes the check to the specific brand
            },
          },
        ],
      },
    });

    if (exists) {
      return responseHandler.error(res, errorCodes.MODEL_ALREADY_EXISTS);
    }

    const model = await prisma.vehicleModel.create({
      data: {
        brandId: data.brandId,
        code: data.code,
        translations: { create: data.translations },
      },
      include: { translations: true, brand: true },
    });

    return responseHandler.success(res, model, successCodes.MODEL_CREATED);
  } catch (error) {
    console.error("Error creating model:", error);
    return handleZodErrors(res, error);
  }
};

const updateModel = async (req, res) => {
  try {
    const id = BigInt(req.params.id);
    const data = updateVehicleModelSchema.parse({ ...req.body, id });

    const model = await prisma.vehicleModel.update({
      where: { id },
      data: {
        brandId: data.brandId,
        code: data.code,
        translations: {
          deleteMany: {},
          create: data.translations ?? [],
        },
      },
      include: { translations: true, brand: true },
    });

    return responseHandler.success(res, model, successCodes.MODEL_UPDATED);
  } catch (error) {
    console.error("Error updating model:", error);
    return handleZodErrors(res, error);
  }
};

const deleteModel = async (req, res) => {
  try {
    const id = BigInt(req.params.id);

    // Check if model exists AND count how many vehicles use it — in ONE query
    const [modelExists, vehiclesUsing] = await prisma.$transaction([
      prisma.vehicleModel.count({ where: { id } }),
      prisma.vehicles.count({ where: { modelId: id } }),
    ]);

    if (modelExists === 0) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    if (vehiclesUsing > 0) {
      return responseHandler.error(res, errorCodes.MODEL_IN_USE);
    }

    // Delete only when safe
    await prisma.vehicleModel.delete({ where: { id } });

    return responseHandler.success(res, null, successCodes.MODEL_DELETED);
  } catch (error) {
    console.error("Error deleting model:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

// const getModels = async (req, res) => {
//   try {
//     const userLang = res.locals.lang || "en";

//     // Pagination parameters
//     const page = Number(req.query.page) || 1;
//     const limit = Number(req.query.limit) || 10;
//     const skip = (page - 1) * limit;

//     // Total count
//     const total = await prisma.vehicleModel.count();

//     // Fetch paginated models
//     const models = await prisma.vehicleModel.findMany({
//       skip,
//       take: limit,
//       select: {
//         id: true,
//         code: true,
//         brandId: true,
//         createdAt: true,
//         updatedAt: true,
//         translations: {
//           where: { languageCode: userLang },
//           select: { name: true, languageCode: true }
//         },
//         brand: {
//           select: {
//             id: true,
//             translations: {
//               where: { languageCode: userLang },
//               select: { name: true }
//             }
//           }
//         }
//       },
//       orderBy: { id: "desc" }
//     });

//     // Format output
//     const formatted = models.map(m => ({
//       id: m.id,
//       code: m.code,
//       brandId: m.brandId,
//       name: m.translations?.[0]?.name || null,
//       languageCode: m.translations?.[0]?.languageCode || userLang,
//       brandName: m.brand?.translations?.[0]?.name || null,
//       createdAt: m.createdAt,
//       updatedAt: m.updatedAt
//     }));

//     return responseHandler.success(
//       res,
//       {
//         page,
//         limit,
//         total,
//         totalPages: Math.ceil(total / limit),
//         data: formatted
//       },
//       successCodes.DATA_FETCHED
//     );

//   } catch (error) {
//     console.error("Error fetching models:", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };

const getModels = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";

    // Pagination
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    // Search input (trim + lowercase)
    const search = (req.query.search || "").trim().toLowerCase();

    // Total count with search
    const total = await prisma.vehicleModel.count({
      where: search
        ? {
            translations: {
              some: {
                languageCode: userLang,
                name: {
                  contains: search,
                  mode: "insensitive",
                },
              },
            },
          }
        : {},
    });

    // Fetch models with search + pagination
    const models = await prisma.vehicleModel.findMany({
      skip,
      take: limit,
      where: search
        ? {
            translations: {
              some: {
                languageCode: userLang,
                name: {
                  contains: search,
                  mode: "insensitive",
                },
              },
            },
          }
        : {},
      select: {
        id: true,
        code: true,
        brandId: true,
        createdAt: true,
        updatedAt: true,
        translations: {
          where: { languageCode: userLang },
          select: { name: true, languageCode: true },
        },
        brand: {
          select: {
            id: true,
            translations: {
              where: { languageCode: userLang },
              select: { name: true },
            },
          },
        },
      },
      orderBy: { id: "desc" },
    });

    // Format response
    const formatted = models.map((m) => ({
      id: m.id,
      code: m.code,
      brandId: m.brandId,
      name: m.translations?.[0]?.name || null,
      languageCode: m.translations?.[0]?.languageCode || userLang,
      brandName: m.brand?.translations?.[0]?.name || null,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
    }));

    return responseHandler.success(
      res,
      {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        data: formatted,
      },
      successCodes.DATA_FETCHED,
    );
  } catch (error) {
    console.error("Error fetching models:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const getModelById = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";
    const id = BigInt(req.params.id);

    const model = await prisma.vehicleModel.findUnique({
      where: { id },
      select: {
        id: true,
        code: true,
        brandId: true,
        createdAt: true,
        updatedAt: true,
        translations: {
          where: { languageCode: userLang },
          select: { name: true, languageCode: true },
        },
        brand: {
          select: {
            id: true,
            translations: {
              where: { languageCode: userLang },
              select: { name: true },
            },
          },
        },
      },
    });

    if (!model) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    const formatted = {
      id: model.id,
      code: model.code,
      brandId: model.brandId,
      name: model.translations?.[0]?.name || null,
      languageCode: model.translations?.[0]?.languageCode || userLang,
      brandName: model.brand?.translations?.[0]?.name || null,
      createdAt: model.createdAt,
      updatedAt: model.updatedAt,
    };

    return responseHandler.success(res, formatted, successCodes.DATA_FETCHED);
  } catch (error) {
    console.error("Error fetching model:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const getModelsBrandById = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";
    const brandId = BigInt(req.params.brandId);

    const models = await prisma.vehicleModel.findMany({
      where: { brandId },
      select: {
        id: true,
        code: true,
        brandId: true,
        createdAt: true,
        updatedAt: true,
        translations: {
          where: { languageCode: userLang },
          select: { name: true, languageCode: true },
        },
        brand: {
          select: {
            id: true,
            translations: {
              where: { languageCode: userLang },
              select: { name: true },
            },
          },
        },
      },
      orderBy: { id: "desc" },
    });

    const formatted = models.map((m) => ({
      id: m.id,
      code: m.code,
      brandId: m.brandId,
      name: m.translations?.[0]?.name || null,
      languageCode: m.translations?.[0]?.languageCode || userLang,
      brandName: m.brand?.translations?.[0]?.name || null,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
    }));

    return responseHandler.success(res, formatted, successCodes.DATA_FETCHED);
  } catch (error) {
    console.error("Error fetching models by brandId:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

export default {
  createColor,
  updateColor,
  deleteColor,
  getColors,
  getColorsList,
  getColorById,
  createModel,
  updateModel,
  deleteModel,
  getModels,
  getModelById,
  getModelsBrandById,
  createBrand,
  updateBrand,
  getAllBrands,
  getBrands,
  getBrandById,
  deleteBrand,
  createVehicleCategory,
  getAllVehicleCategories,
  updateVehicleCategory,
  deleteVehicleCategory,
  getAllVehicleTypesByCategory,
  vehicleCategoryEnable,
  vehicleCategoryDisable,
  createVehicleTypeWithPricing,
  getAllVehicleTypesWithPricing,
  vehicleUpdateWithPricing,
  getVehicleTypeByID,
  deleteVehicleType,
  vehicleTypeEnable,
  vehicleTypeDisable,
  createVehicle,
  getUserVehicles,
  getVehicleById,
  getAllVehiclesForAdmin,
  updateVehicle,
  deleteVehicle,
  approveVehicle,
  rejectVehicle,
  createDocument,
  createMultipleDocuments,
  updateDocument,
  approveDocument,
  rejectDocument,
  deleteDocument,
  getAllDriverDocuments,
  getEstimatesOfVehicleType,
  getAllDriverOldDocuments,
};
