import prisma from "../../database/db.js";
import successCodes from "#utils/successCodes.js";
import errorCodes from "#utils/errorCodes.js";
import responseHandler from "#utils/responseHandler.js";
import handleZodErrors from "#utils/errorHandler.js";
import { dayjs } from "#utils/dayjs.js";
import { CouponSchema, CouponTranslationSchema } from "./coupon.validation.js";

const createCoupon = async (req, res) => {
  try {
    const { translations, ...couponDetail } = req.body;
    console.log(translations, couponDetail);
    const couponValidateData = CouponSchema.parse(couponDetail);
    const transalateValidate = translations.map((item) =>
      CouponTranslationSchema.parse(item),
    );

    const coupon = await prisma.coupon.create({
      data: {
        ...couponValidateData,
        translations: {
          create: transalateValidate,
        },
      },
    });
    return responseHandler.success(res, coupon, successCodes.COUPON_CREATED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const enableCoupon = async (req, res) => {
  try {
    const { id } = req.params;
    const coupon = await prisma.coupon.update({
      where: { id: id },
      data: { isActive: true },
    });
    return responseHandler.success(res, coupon, successCodes.COUPON_ENABLED);
  } catch (error) {
    return responseHandler.error(
      res,
      errorCodes.INTERNAL_SERVER_ERROR,
      error.message,
    );
  }
};

const disableCoupon = async (req, res) => {
  try {
    const { id } = req.params;
    const coupon = await prisma.coupon.update({
      where: { id: id },
      data: { isActive: false },
    });
    return responseHandler.success(res, coupon, successCodes.COUPON_DISABLED);
  } catch (error) {
    return responseHandler.error(
      res,
      errorCodes.INTERNAL_SERVER_ERROR,
      error.message,
    );
  }
};

const getCouponByID = async (req, res) => {
  try {
    const { id } = req.params;
    const userLang = res.locals.lang || "en";

    const coupon = await prisma.coupon.findUnique({
      where: { id: BigInt(id) }, // Use BigInt if your ID is BigInt in Prisma
      include: {
        translations: {
          where: {
            languageCode: { in: [userLang, "en"] },
          },
          select: {
            code: true,
            description: true,
            languageCode: true,
          },
        },
      },
    });

    if (!coupon) {
      return responseHandler.error(res, errorCodes.COUPON_NOT_FOUND);
    }

    // Get translation for userLang or fallback
    const translation =
      coupon.translations.find((t) => t.languageCode === userLang) ||
      coupon.translations.find((t) => t.languageCode === "en") ||
      {};

    // Remove translations array from final response
    const { translations, ...rest } = coupon;

    return responseHandler.success(
      res,
      {
        ...rest,
        code: translation.code || null,
        description: translation.description || null,
        languageCode: translation.languageCode || userLang,
      },
      successCodes.COUPON_FETCHED,
    );
  } catch (error) {
    return responseHandler.error(
      res,
      errorCodes.INTERNAL_SERVER_ERROR,
      error.message,
    );
  }
};

const getCouponRedemptions = async (req, res) => {
  try {
    const { id } = req.params;
    const { page = 1, limit = 10 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const [redemptions, total] = await prisma.$transaction([
      prisma.couponRedemption.findMany({
        where: { couponId: id },
        include: { user: true },
        skip,
        take: Number(limit),
        orderBy: { redeemedAt: "desc" },
      }),
      prisma.couponRedemption.count({ where: { couponId: id } }),
    ]);

    if (redemptions.length === 0) {
      return responseHandler.error(res, errorCodes.NO_REDEMPTIONS_FOUND);
    }

    return responseHandler.success(
      res,
      {
        redemptions,
        total,
        totalPages: Math.ceil(total / Number(limit)),
        page: Number(page),
        limit: Number(limit),
      },
      successCodes.REDEMPTIONS_FETCHED,
    );
  } catch (error) {
    return responseHandler.error(
      res,
      errorCodes.INTERNAL_SERVER_ERROR,
      error.message,
    );
  }
};

// const getCoupons = async (req, res) => {
//     try {
//         const {
//             search = "",
//             page = 1,
//             limit = 10,
//             sortBy = "createdAt",
//             sortOrder = "desc",
//             type
//         } = req.query;

//         const { role} = req.user || {};
//                 // Extract the user's language (default to "en")
//         const userLang = res.locals.lang || "en";
//         const skip = (Number(page) - 1) * Number(limit);
//         const expiryThreshold = dayjs().add(2, 'minute').toDate();

//         let baseCouponWhere = {};
//         if (role !== 'admin') {
//             baseCouponWhere = {
//                 isActive: true,
//                 expiryDate: { gt: expiryThreshold },
//             };
//         }

//         // Filter for search (in both userLang and fallbackLang)
//         const translationFilter = search
//             ? {
//                   translations: {
//                       some: {
//                           OR: [
//                               {
//                                   languageCode: userLang,
//                                   code: { contains: search, mode: "insensitive" }
//                               },
//                               {
//                                   languageCode: "en",
//                                   code: { contains: search, mode: "insensitive" }
//                               }
//                           ]
//                       }
//                   }
//               }
//             : {};

//         const where = {
//             ...baseCouponWhere,
//             ...translationFilter
//         };

//         const [coupons, total] = await prisma.$transaction([
//             prisma.coupon.findMany({
//                 where,
//                 skip,
//                 take: Number(limit),
//                 orderBy: { [sortBy]: sortOrder },
//                 include: {
//                     translations: {
//                         where: {
//                             languageCode: {
//                                 in: [userLang, "en"]
//                             }
//                         },
//                         select: {
//                             code: true,
//                             description: true,
//                             languageCode: true
//                         }
//                     }
//                 }
//             }),
//             prisma.coupon.count({ where })
//         ]);

//       const transformedCoupons = coupons.map(({ translations, ...rest }) => {
//     const translation =
//         translations.find(t => t.languageCode === userLang) ||
//         translations.find(t => t.languageCode === "en") ||
//         {};

//     return {
//         ...rest,
//         code: translation.code || null,
//         description: translation.description || null,
//         languageCode: translation.languageCode || userLang
//     };
// });

//         return responseHandler.success(
//             res,
//             {
//                 coupons: transformedCoupons,
//                 total,
//                 page: Number(page),
//                 limit: Number(limit),
//                 totalPages: Math.ceil(total / Number(limit))
//             },
//             successCodes.COUPONS_FETCHED
//         );
//     } catch (error) {
//         return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR, error.message);
//     }
// };

// const getCoupons = async (req, res) => {
//     try {
//         const {
//             search = "",
//             page = 1,
//             limit = 10,
//             sortBy = "createdAt",
//             sortOrder = "desc",
//             type
//         } = req.query;

//         const { role } = req.user || {};
//         const userLang = res.locals.lang || "en"; // default to English
//         const skip = (Number(page) - 1) * Number(limit);
//         const expiryThreshold = dayjs().add(2, "minute").toDate();

//         let baseCouponWhere = {};
//         if (role !== "admin") {
//             baseCouponWhere = {
//                 isActive: true,
//                 expiryDate: { gt: expiryThreshold }
//             };
//         }

//         // Filter for search
//         const translationFilter = search
//             ? {
//                   translations: {
//                       some: {
//                           OR: [
//                               {
//                                   languageCode: userLang,
//                                   code: { contains: search, mode: "insensitive" }
//                               },
//                               {
//                                   languageCode: "en",
//                                   code: { contains: search, mode: "insensitive" }
//                               }
//                           ]
//                       }
//                   }
//               }
//             : {};

//         // Filter by applicableVehicles if type is passed
//         const vehicleFilter = type
//             ? {
//                   applicableVehicles: {
//                       has: BigInt(type) // ensures it matches inside the array
//                   }
//               }
//             : {};

//         const where = {
//             ...baseCouponWhere,
//             ...translationFilter,
//             ...vehicleFilter
//         };

//         const [coupons, total] = await prisma.$transaction([
//             prisma.coupon.findMany({
//                 where,
//                 skip,
//                 take: Number(limit),
//                 orderBy: { [sortBy]: sortOrder },
//                 include: {
//                     translations: {
//                         where: {
//                             languageCode: { in: [userLang, "en"] }
//                         },
//                         select: {
//                             code: true,
//                             description: true,
//                             languageCode: true
//                         }
//                     }
//                 }
//             }),
//             prisma.coupon.count({ where })
//         ]);

//         const transformedCoupons = coupons.map(({ translations, ...rest }) => {
//             const translation =
//                 translations.find(t => t.languageCode === userLang) ||
//                 translations.find(t => t.languageCode === "en") ||
//                 {};

//             return {
//                 ...rest,
//                 code: translation.code || null,
//                 description: translation.description || null,
//                 languageCode: translation.languageCode || userLang
//             };
//         });

//         return responseHandler.success(
//             res,
//             {
//                 coupons: transformedCoupons,
//                 total,
//                 page: Number(page),
//                 limit: Number(limit),
//                 totalPages: Math.ceil(total / Number(limit))
//             },
//             successCodes.COUPONS_FETCHED
//         );
//     } catch (error) {
//         console.error(error)
//        return handleZodErrors(res,error)
//     }
// };

const getCoupons = async (req, res) => {
  try {
    const {
      search = "",
      page = 1,
      limit = 10,
      sortBy = "createdAt",
      sortOrder = "desc",
      type,
    } = req.query;

    const { role } = req.user || {};
    const userLang = res.locals.lang || "en";
    const skip = (Number(page) - 1) * Number(limit);
    const expiryThreshold = dayjs().add(2, "minute").toDate();

    let baseCouponWhere = {};
    if (role !== "admin") {
      baseCouponWhere = {
        isActive: true,
        isPublic:true,
        expiryDate: { gt: expiryThreshold },
      };
    }

    // Search filter
    const translationFilter = search
      ? {
          translations: {
            some: {
              OR: [
                {
                  languageCode: userLang,
                  code: { contains: search, mode: "insensitive" },
                },
                {
                  languageCode: "en",
                  code: { contains: search, mode: "insensitive" },
                },
              ],
            },
          },
        }
      : {};

    // Vehicle filter
    const vehicleFilter = type
      ? { applicableVehicles: { has: BigInt(type) } }
      : {};

    const where = {
      ...baseCouponWhere,
      ...translationFilter,
      ...vehicleFilter,
    };

    // Fetch coupons
    const [coupons, total] = await prisma.$transaction([
      prisma.coupon.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { [sortBy]: sortOrder },
        include: {
          translations: {
            where: { languageCode: { in: [userLang, "en"] } },
            select: { code: true, description: true, languageCode: true },
          },
        },
      }),
      prisma.coupon.count({ where }),
    ]);

    // Fetch vehicle names only for admin
    let vehicleNamesMap = {};
    if (role === "admin") {
      const allVehicleIds = coupons.flatMap((c) => c.applicableVehicles);
      const uniqueVehicleIds = [...new Set(allVehicleIds)];

      if (uniqueVehicleIds.length > 0) {
        const vehicleTranslations =
          await prisma.vehicleTypesTranslation.findMany({
            where: {
              vehicleTypeId: { in: uniqueVehicleIds },
              languageCode: { in: [userLang, "en"] },
            },
            select: { vehicleTypeId: true, languageCode: true, name: true },
          });

        vehicleNamesMap = uniqueVehicleIds.reduce((acc, id) => {
          const trans =
            vehicleTranslations.find(
              (vt) => vt.vehicleTypeId === id && vt.languageCode === userLang,
            ) ||
            vehicleTranslations.find(
              (vt) => vt.vehicleTypeId === id && vt.languageCode === "en",
            );
          acc[id] = trans ? trans.name : null;
          return acc;
        }, {});
      }
    }

    // Transform coupons
    const transformedCoupons = coupons.map(
      ({ translations, applicableVehicles, ...rest }) => {
        const translation =
          translations.find((t) => t.languageCode === userLang) ||
          translations.find((t) => t.languageCode === "en") ||
          {};

        const applicableVehicleNames =
          role === "admin"
            ? applicableVehicles
                .map((id) => vehicleNamesMap[id])
                .filter(Boolean)
            : [];

        return {
          ...rest,
          code: translation.code || null,
          description: translation.description || null,
          languageCode: translation.languageCode || userLang,
          applicableVehicles, // IDs
          applicableVehicleNames, // names only for admin
        };
      },
    );

    return responseHandler.success(
      res,
      {
        coupons: transformedCoupons,
        total,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / Number(limit)),
      },
      successCodes.COUPONS_FETCHED,
    );
  } catch (error) {
    console.error(error);
    return handleZodErrors(res, error);
  }
};

const updateCoupon = async (req, res) => {
  try {
    const { id } = req.params;
    const { translations = [], ...couponDetail } = req.body;

    // ✅ Validate base coupon data
    const couponValidated = CouponSchema.partial().parse(couponDetail);

    // ✅ Validate translations
    const validatedTranslations = translations.map((item) =>
      CouponTranslationSchema.parse(item),
    );

    // ✅ Perform full update in one query
    const updatedCoupon = await prisma.coupon.update({
      where: { id: BigInt(id) },
      data: {
        ...couponValidated,
        translations: {
          deleteMany: {}, // delete all existing translations
          create: validatedTranslations.map((t) => ({
            languageCode: t.languageCode,
            code: t.code,
            description: t.description || null,
          })),
        },
      },
      include: {
        translations: true, // optional, return translations in response
      },
    });

    return responseHandler.success(
      res,
      updatedCoupon,
      "Coupon and translations updated successfully.",
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const applyCoupon = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";
    const { userId, couponCode, rideFare, rideType, vehicleType } = req.body;

    console.log("Applying coupon:", {
      userId,
      couponCode,
      rideFare,
      rideType,
      vehicleType,
    });

    // 🔍 Check user's completed ride count (for first-ride-only coupons)

    const userRideCount = await prisma.rides.count({
      where: { userId, status: "completed" },
    });

    // 🔍 Find coupon by translated code
    const translation = await prisma.couponTranslation.findFirst({
      where: {
        code: couponCode,
        languageCode: { in: [userLang, "en"] }, // fallback
      },
      include: {
        coupon: true,
      },
    });

    if (!translation || !translation.coupon) {
      return responseHandler.error(res, errorCodes.INVALID_COUPON);
    }

    const coupon = translation.coupon;

    // ✅ Validations
    const now = new Date();
    if (now < coupon.startDate || now > coupon.expiryDate) {
      return responseHandler.error(res, errorCodes.COUPON_EXPIRED);
    }

    if (coupon.firstRideOnly && userRideCount > 0) {
      return responseHandler.error(res, errorCodes.COUPON_NOT_APPLICABLE);
    }

    const totalRedemptions = await prisma.couponRedemption.count({
      where: { couponId: coupon.id },
    });

    if (coupon.usageLimit && totalRedemptions >= coupon.usageLimit) {
      return responseHandler.error(res, errorCodes.COUPON_LIMIT_REACHED);
    }

    const userRedemptionCount = await prisma.couponRedemption.count({
      where: { couponId: coupon.id, userId },
    });

    if (coupon.perUserLimit && userRedemptionCount >= coupon.perUserLimit) {
      return responseHandler.error(res, errorCodes.PER_USER_LIMIT_REACHED);
    }

    const effectiveRideType = rideType ?? "car";

    if (
      coupon.applicableRides &&
      !coupon.applicableRides
        .split(",")
        .map((r) => r.trim())
        .includes(effectiveRideType)
    ) {
      return responseHandler.error(res, errorCodes.COUPON_NOT_APPLICABLE);
    }

    if (
      coupon.applicableVehicles &&
      !coupon.applicableVehicles.includes(BigInt(vehicleType))
    ) {
      return responseHandler.error(res, errorCodes.COUPON_NOT_APPLICABLE);
    }

    console.log(
      "coupon.minFare && rideFare < coupon.minFare : ",
      coupon.minFare,
      rideFare < coupon.minFare,
    );

    if (coupon.minFare && rideFare < coupon.minFare) {
      return responseHandler.error(res, errorCodes.MIN_FARE_REQUIRED);
    }

    if (coupon.maxFare && rideFare > coupon.maxFare) {
      return responseHandler.error(res, errorCodes.MAX_FARE_EXCEEDED);
    }

    // ✅ Calculate discount
    let discount = 0;
    if (coupon.discountType === "percentage") {
      discount = Math.min(
        (rideFare * coupon.discountValue) / 100,
        coupon.maxDiscount || rideFare,
      );
    } else if (coupon.discountType === "flat") {
      discount = Math.min(coupon.discountValue, rideFare);
    } else if (coupon.discountType === "free_ride") {
      discount = rideFare;
    }

    // ✅ Increment total redemptions
    if (coupon.usageLimit && coupon.totalRedemptions >= coupon.usageLimit) {
      return responseHandler.error(res, errorCodes.COUPON_LIMIT_REACHED);
    } else {
      await prisma.coupon.update({
        where: { id: coupon.id },
        data: {
          totalRedemptions: { increment: 1 },
        },
      });
    }

    // Optionally log redemption (if needed)
    // await prisma.couponRedemption.create({
    //     data: { userId: BigInt(userId), couponId: coupon.id }
    // });

    return responseHandler.success(
      res,
      {
        ...coupon,
        code: translation.code,
        description: translation.description,
        languageCode: translation.languageCode,
        discount,
        finalFare: rideFare - discount,
      },
      successCodes.COUPON_APPLIED,
    );
  } catch (error) {
    return responseHandler.error(
      res,
      errorCodes.INTERNAL_SERVER_ERROR,
      error.message,
    );
  }
};

const removeAppliedCoupon = async (req, res) => {
  try {
    const { couponId } = req.body;

    if (!couponId) {
      return responseHandler.error(res, errorCodes.INVALID_COUPON);
    }

    const coupon = await prisma.coupon.findUnique({
      where: { id: BigInt(couponId) },
    });

    if (!coupon) {
      return responseHandler.error(res, errorCodes.COUPON_NOT_FOUND);
    }

    // Prevent negative redemptions
    if (coupon.totalRedemptions <= 0) {
      return responseHandler.error(res, errorCodes.COUPON_NOT_APPLIED);
    }

    await prisma.coupon.update({
      where: { id: BigInt(couponId) },
      data: {
        totalRedemptions: { decrement: 1 },
      },
    });

    return responseHandler.success(res, {}, successCodes.COUPON_REMOVED);
  } catch (error) {
    return responseHandler.error(
      res,
      errorCodes.INTERNAL_SERVER_ERROR,
      error.message,
    );
  }
};

export default {
  getCoupons,
  createCoupon,
  enableCoupon,
  disableCoupon,
  getCouponByID,
  getCouponRedemptions,
  applyCoupon,
  updateCoupon,
  removeAppliedCoupon,
};
