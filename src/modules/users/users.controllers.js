import { managementUserSchema, grantGiftSchema } from "./users.validatons.js";
import errorCodes from "#utils/errorCodes.js";
import successCodes from "#utils/successCodes.js";
import responseHandler from "#utils/responseHandler.js";
import handleZodErrors from "#utils/errorHandler.js";
import { generateHashedPassword } from "#utils/index.js";
import { sendEmail } from "#utils/emailServer.js";
import dayjs from "dayjs";
import moraGateway from "#utils/moraGateway.js";
import { redis } from "../../database/redis.js";
import { generateViewUrl } from "#utils/s3.js";
import prisma from "../../database/db.js";
import { logVehicleHistory } from "#utils/wasl.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";

import { sendGiftRideNotification } from "#utils/firebaseFunction.js";
import { emailVerifiedTemplate } from "#utils/emailTemplates/emailVerified.js";

// Update profile

// adjust logVehicleHistory in this only when

// const updateProfile = async (req, res) => {
//   try {
//     const { id } = req.user;
//     const {
//       firstName,
//       lastName,
//       profileImg,
//       email,
//       phoneNumber,
//       language,
//       dateOfBirth_gregorian,
//       dateOfBirth_hijri,
//       nationalId,
//       isSaudiNational,
//     } = req.body;

//     /* ===============================
//        1️⃣ FETCH USER
//     =============================== */
//     const user = await prisma.profiles.findUnique({
//       where: { id: BigInt(id) },
//       include: {
//         auth: {
//           select: {
//             id: true,
//             email: true,
//             phoneNumber: true,
//             roleId: true,
//             isBlocked: true,
//           },
//         },
//       },
//     });

//     if (!user || user.auth.isBlocked) {
//       return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
//     }

//     const profileUpdates = {};
//     const authUpdates = {};

//     let shouldResetWasl = false;
//     const rejectionKeysToRemove = new Set();

//     /* ===============================
//        2️⃣ PROFILE UPDATES
//     =============================== */

//     // ---- BASIC PROFILE (NO WASL EFFECT) ----
//     if (firstName && firstName !== user.firstName) {
//       profileUpdates.firstName = firstName;
//     }

//     if (lastName && lastName !== user.lastName) {
//       profileUpdates.lastName = lastName;
//     }

//     if (profileImg && profileImg !== user.profileImg) {
//       profileUpdates.profileImg = profileImg;
//     }

//     if (language && language !== user.language) {
//       profileUpdates.language = language;
//     }

//     // ---- DOB (IDENTITY CHANGE) ----
//     if (
//       dateOfBirth_gregorian &&
//       dateOfBirth_gregorian !== user.dateOfBirth_gregorian
//     ) {
//       profileUpdates.dateOfBirth_gregorian = dateOfBirth_gregorian;
//       shouldResetWasl = true;
//       rejectionKeysToRemove.add("dob");
//       rejectionKeysToRemove.add("profile");
//     }

//     if (
//       dateOfBirth_hijri &&
//       dateOfBirth_hijri !== user.dateOfBirth_hijri
//     ) {
//       profileUpdates.dateOfBirth_hijri = dateOfBirth_hijri;
//       shouldResetWasl = true;
//       rejectionKeysToRemove.add("dob");
//       rejectionKeysToRemove.add("profile");
//     }

//     // ---- NATIONAL ID (IDENTITY CHANGE) ----
//     if (nationalId && nationalId !== user.nationalId) {
//       profileUpdates.nationalId = nationalId;
//       shouldResetWasl = true;
//       rejectionKeysToRemove.add("national_id");
//       rejectionKeysToRemove.add("profile");
//     }

//     // ---- NATIONALITY (IDENTITY CHANGE) ----
//     if (
//       isSaudiNational !== undefined &&
//       isSaudiNational !== user.isSaudiNational
//     ) {
//       profileUpdates.isSaudiNational = isSaudiNational;
//       shouldResetWasl = true;
//       rejectionKeysToRemove.add("nationality");
//       rejectionKeysToRemove.add("profile");
//     }

//     /* ===============================
//        3️⃣ AUTH UPDATES
//     =============================== */
//     if (email && email !== user.auth.email) {
//       const emailExists = await prisma.auth.findFirst({
//         where: { email, roleId: user.auth.roleId },
//       });

//       if (emailExists) {
//         return responseHandler.error(res, errorCodes.CONFLICT);
//       }

//       authUpdates.email = email;
//     }

//     if (phoneNumber && phoneNumber !== user.auth.phoneNumber) {
//       const phoneExists = await prisma.auth.findFirst({
//         where: { phoneNumber, roleId: user.auth.roleId },
//       });

//       if (phoneExists) {
//         return responseHandler.error(res, errorCodes.CONFLICT);
//       }

//       authUpdates.phoneNumber = phoneNumber;
//     }

//     /* ===============================
//        4️⃣ TRANSACTION
//     =============================== */
//     await prisma.$transaction(async (tx) => {
//       if (Object.keys(profileUpdates).length > 0) {
//         const existingRejectionParts = user.rejectionParts || [];

//         const updatedRejectionParts =
//           rejectionKeysToRemove.size > 0
//             ? existingRejectionParts.filter(
//               (key) => !rejectionKeysToRemove.has(key)
//             )
//             : existingRejectionParts;

//         await tx.profiles.update({
//           where: { id: BigInt(id) },
//           data: {
//             ...profileUpdates,

//             ...(shouldResetWasl && {
//               waslSubmission: false,
//               waslSubmissionError: null,
//               waslEligibility: null,
//               waslEligibilityExpiry: null,
//               approvalStatus: "pending",
//             }),

//             ...(rejectionKeysToRemove.size > 0 && {
//               rejectionParts: updatedRejectionParts,
//               rejectionNote:
//                 updatedRejectionParts.length === 0
//                   ? null
//                   : user.rejectionNote,
//             }),
//           },
//         });
//       }

//       if (Object.keys(authUpdates).length > 0) {
//         await tx.auth.update({
//           where: { id: user.auth.id },
//           data: authUpdates,
//         });
//       }
//     });

//     await logVehicleHistory(tx, {
//       driverId,
//       action: "driver_updated_profile",
//       performedBy: "driver",
//       actorId: driverId,
//       affectedFields: ['profile'],
//     });

//     return responseHandler.success(
//       res,
//       {},
//       successCodes.USER_PROFILE_UPDATED
//     );
//   } catch (error) {
//     console.error("Update Profile Error:", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };

const updateProfile = async (req, res) => {
  try {
    const { id } = req.user;
    const driverId = BigInt(id);

    const {
      firstName,
      lastName,
      profileImg,
      email,
      phoneNumber,
      language,
      dateOfBirth_gregorian,
      dateOfBirth_hijri,
      nationalId,
      isSaudiNational,
    } = req.body;

    /* ===============================
       1️⃣ FETCH USER
    =============================== */
    const user = await prisma.profiles.findUnique({
      where: { id: driverId },
      include: {
        auth: {
          select: {
            id: true,
            email: true,
            phoneNumber: true,
            roleId: true,
            isBlocked: true,
          },
        },
      },
    });

    console.log("userType", user.roleName);

    if (!user || user.auth.isBlocked) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    const profileUpdates = {};
    const authUpdates = {};
    let shouldResetWasl = false;
    const rejectionKeysToRemove = new Set();

    /* ===============================
       2️⃣ BASIC PROFILE (NO LOG)
    =============================== */
    if (firstName && firstName !== user.firstName) {
      profileUpdates.firstName = firstName;
    }

    if (lastName && lastName !== user.lastName) {
      profileUpdates.lastName = lastName;
    }

    if (profileImg && profileImg !== user.profileImg) {
      profileUpdates.profileImg = profileImg;
    }

    if (language && language !== user.language) {
      profileUpdates.language = language;
    }

    /* ===============================
       3️⃣ IDENTITY CHANGES (LOG REQUIRED)
    =============================== */
    if (
      dateOfBirth_gregorian &&
      dateOfBirth_gregorian !== user.dateOfBirth_gregorian
    ) {
      profileUpdates.dateOfBirth_gregorian = dateOfBirth_gregorian;
      shouldResetWasl = true;
      rejectionKeysToRemove.add("dob");
      rejectionKeysToRemove.add("profile");
    }

    if (dateOfBirth_hijri && dateOfBirth_hijri !== user.dateOfBirth_hijri) {
      profileUpdates.dateOfBirth_hijri = dateOfBirth_hijri;
      shouldResetWasl = true;
      rejectionKeysToRemove.add("dob");
      rejectionKeysToRemove.add("profile");
    }

    if (nationalId && nationalId !== user.nationalId) {
      profileUpdates.nationalId = nationalId;
      shouldResetWasl = true;
      rejectionKeysToRemove.add("national_id");
      rejectionKeysToRemove.add("profile");
    }

    if (
      isSaudiNational !== undefined &&
      isSaudiNational !== user.isSaudiNational
    ) {
      profileUpdates.isSaudiNational = isSaudiNational;
      shouldResetWasl = true;
      rejectionKeysToRemove.add("nationality");
      rejectionKeysToRemove.add("profile");
    }

    /* ===============================
       4️⃣ AUTH UPDATES
    =============================== */
    if (email && email !== user.auth.email) {
      const emailExists = await prisma.auth.findFirst({
        where: { email, roleId: user.auth.roleId },
      });

      console.log("email_exist", emailExists);

      if (emailExists) {
        return responseHandler.error(res, errorCodes.CONFLICT);
      }

      authUpdates.email = email;
    }

    if (phoneNumber && phoneNumber !== user.auth.phoneNumber) {
      const phoneExists = await prisma.auth.findFirst({
        where: { phoneNumber, roleId: user.auth.roleId },
      });

      if (phoneExists) {
        return responseHandler.error(res, errorCodes.CONFLICT);
      }

      authUpdates.phoneNumber = phoneNumber;
    }

    /* ===============================
       5️⃣ TRANSACTION
    =============================== */

    const isNationalIdChanged = nationalId && nationalId !== user.nationalId;
    const dateOfBirthGregorianChanged =
      dateOfBirth_gregorian &&
      dateOfBirth_gregorian !== user.dateOfBirth_gregorian;
    const dateOfBirthHijriChanged =
      dateOfBirth_hijri && dateOfBirth_hijri !== user.dateOfBirth_hijri;

    //  dateOfBirth_gregorian,
    //   dateOfBirth_hijri,

    await prisma.$transaction(async (tx) => {
      if (Object.keys(profileUpdates).length > 0) {
        const existingRejectionParts = user.rejectionParts || [];

        const updatedRejectionParts = shouldResetWasl
          ? existingRejectionParts.filter(
              (key) => !rejectionKeysToRemove.has(key),
            )
          : existingRejectionParts;

        await tx.profiles.update({
          where: { id: driverId },
          data: {
            ...profileUpdates,

            ...(shouldResetWasl && {
              waslSubmission: false,
              waslSubmissionError: null,
              waslEligibility: null,
              waslEligibilityExpiry: null,
              approvalStatus: "pending",
              rejectionParts: updatedRejectionParts,
              rejectionNote:
                updatedRejectionParts.length === 0 ? null : user.rejectionNote,
            }),
          },
        });

        console.log(
          "updatedRejectionParts : ",
          updatedRejectionParts,
          updatedRejectionParts.length,
        );

        if (user?.roleName == "driver") {
          // if (updatedRejectionParts.length == 0) {
          //   console.log("inside the updateRejectPart");
          //   await tx.vehicles.update({
          //     where: {
          //       driverId,
          //     },
          //     data: {
          //       waslEligibility: "pending",
          //       waslRejectionReason: null,
          //       waslEligibilityExpiry: null,
          //       approvalStatus: "pending",
          //       isApproved: false,
          //     },
          //   });
          // }

          if (
            shouldResetWasl &&
            (isNationalIdChanged ||
              dateOfBirthGregorianChanged ||
              dateOfBirthHijriChanged ||
              updatedRejectionParts.length === 0)
          ) {
            console.log("Vehicle reset triggered");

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
        }
      }

      if (Object.keys(authUpdates).length > 0) {
        await tx.auth.update({
          where: { id: user.auth.id },
          data: authUpdates,
        });
      }

      console.log("shouldResetWasl : ", shouldResetWasl);

      /* ✅ LOG ONLY WHEN IDENTITY CHANGED */
      if (shouldResetWasl) {
        await logVehicleHistory(tx, {
          driverId,
          action: "driver_updated_profile",
          performedBy: "driver",
          actorId: driverId,
          affectedFields: [...rejectionKeysToRemove],
        });
      }
    });

    return responseHandler.success(res, {}, successCodes.USER_PROFILE_UPDATED);
  } catch (error) {
    console.error("Update Profile Error:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const createManagementUser = async (req, res) => {
  try {
    const validatedData = managementUserSchema.parse(req.body);

    // Check if user already exists
    const existingUser = await prisma.auth.findUnique({
      where: { email: validatedData.email },
    });

    if (existingUser) {
      return responseHandler.error(res, errorCodes.USER_ALREADY_REGISTERED);
    }

    const { randomPassword, hashedPassword } = await generateHashedPassword();

    // Run only database operations inside the transaction
    const user = await prisma.$transaction(async (txn) => {
      const role = await txn.roles.findUnique({
        where: {
          id: BigInt(validatedData.roleId),
        },
        select: {
          id: true,
          name: true,
        },
      });

      return txn.auth.create({
        data: {
          email: validatedData.email,
          password: hashedPassword,
          roleId: BigInt(validatedData.roleId),
          profile: {
            create: {
              firstName: validatedData.firstName,
              lastName: validatedData.lastName,
              roleName: role.name,
            },
          },
        },
        select: {
          id: true,
          email: true,
          role: {
            select: {
              id: true,
              name: true,
            },
          },
          profile: true,
        },
      });
    });

    console.log("random password", randomPassword, hashedPassword);

    // Move email sending outside the transaction
    sendEmail({
      to: validatedData.email,
      subject: "Welcome Email",
      text: `Hi ${validatedData.firstName} ${validatedData.lastName}, use ${randomPassword} password for login`,
    }).catch((err) => console.error("Email sending failed:", err));

    return responseHandler.success(res, user, successCodes.USER_CREATED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getUsers = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      sort = "id",
      order = "desc",
      type = "",
      search = "",
      isSubscribed,
      isPackagePurchased,
      deletedAccounts,
    } = req.query;

    const pageNumber = parseInt(page, 10);
    const limitNumber = parseInt(limit, 10);

    let whereCondition = {};

    // 🔹 Filter by role type
    if (type && type !== "management") {
      whereCondition.role_name = type;
    } else if (type === "management") {
      whereCondition.role_name = { notIn: ["user", "driver"] };
    }

    // 🔹 Filters
    if (typeof isSubscribed !== "undefined") {
      whereCondition.isSubscribed = isSubscribed === "true";
    }

    if (typeof isPackagePurchased !== "undefined") {
      whereCondition.isPackagePurchased = isPackagePurchased === "true";
    }

    if (typeof deletedAccounts !== "undefined") {
      whereCondition.isDeleted = deletedAccounts === "true";
    }

    // 🔹 Search
    if (search) {
      const searchWords = search.trim().split(/\s+/);
      whereCondition.AND = searchWords.map((word) => ({
        OR: [
          { firstName: { contains: word, mode: "insensitive" } },
          { lastName: { contains: word, mode: "insensitive" } },
          { email: { contains: word, mode: "insensitive" } },
          { phoneNumber: { contains: word, mode: "insensitive" } },
        ],
      }));
    }

    // 🔹 Total count
    const totalUsers = await prisma.userInfo.count({
      where: whereCondition,
    });

    // 🔹 Fetch users
    const usersRaw = await prisma.userInfo.findMany({
      skip: (pageNumber - 1) * limitNumber,
      take: limitNumber,
      orderBy: { [sort]: order },
      where: whereCondition,
      select: {
        id: true,
        profileImg: true,
        firstName: true,
        lastName: true,
        dateOfBirth_gregorian: true,
        dateOfBirth_hijri: true,
        nationalId: true,
        isSaudiNational: true,
        role_name: true,
        rating: true,
        email: true,
        countryCode: true,
        phoneNumber: true,
        isBlocked: true,
        isPhoneVerified: true,
        isSuspended: true,
        isSubscribed: true,
        isPackagePurchased: true,
        totalCompletedRides: true,
        isOnline: true,
        isBusy: true,
        isWalletBalanceLow: true,
        isDeleted: true,
        deletedAt: true,
        isVehicleUploaded: true,
        isDocumentUploaded: true,
        isBankUploaded: true,
      },
    });

    const userIds = usersRaw.map((u) => u.id);

    // 🔥 Gift Ride Aggregation
    const giftPackages = await prisma.captainGiftPackage.groupBy({
      by: ["captainId", "planType"],
      _sum: {
        totalRides: true,
        remainingRides: true,
      },
      where: {
        captainId: { in: userIds },
      },
    });

    // 🔹 Convert to map
    const giftMap = {};

    giftPackages.forEach((pkg) => {
      const userId = pkg.captainId;

      if (!giftMap[userId]) {
        giftMap[userId] = {
          special: { totalRides: 0, remainingRides: 0 },
          normal: { totalRides: 0, remainingRides: 0 },
        };
      }

      if (pkg.planType === "special") {
        giftMap[userId].special.totalRides = pkg._sum.totalRides || 0;
        giftMap[userId].special.remainingRides = pkg._sum.remainingRides || 0;
      }

      if (pkg.planType === "normal") {
        giftMap[userId].normal.totalRides = pkg._sum.totalRides || 0;
        giftMap[userId].normal.remainingRides = pkg._sum.remainingRides || 0;
      }
    });

    // 🔹 Final response
    const users = usersRaw.map((user) => {
      const giftData = giftMap[user.id] || {
        special: { totalRides: 0, remainingRides: 0 },
        normal: { totalRides: 0, remainingRides: 0 },
      };

      return {
        id: user.id,
        profileImg: user.profileImg,
        firstName: user.firstName,
        lastName: user.lastName,
        roleName: user.role_name,
        dateOfBirth_gregorian: user.dateOfBirth_gregorian,
        dateOfBirth_hijri: user.dateOfBirth_hijri,
        nationalId: user.nationalId,
        isSaudiNational: user.isSaudiNational,
        rating: user.rating,

        // ✅ Gift Ride Data
        giftRides: {
          special: giftData.special,
          normal: giftData.normal,
        },

        isSuspended: user.isSuspended,
        isSubscribed: user.isSubscribed,
        isPackagePurchased: user.isPackagePurchased,
        totalCompletedRides: user.totalCompletedRides,
        isOnline: user.isOnline,
        isBusy: user.isBusy,
        isWalletBalanceLow: user.isWalletBalanceLow,

        auth: {
          email: user.email,
          countryCode: user.countryCode,
          phoneNumber: user.phoneNumber,
          isBlocked: user.isBlocked,
          isPhoneVerified: user.isPhoneVerified,
          isDeleted: user.isDeleted,
          deletedAt: user.deletedAt,
          isVehicleUploaded: user.isVehicleUploaded,
          isDocumentUploaded: user.isDocumentUploaded,
          isBankUploaded: user.isBankUploaded,
        },
      };
    });

    return responseHandler.success(
      res,
      {
        users,
        total: totalUsers,
        page: pageNumber,
        totalPages: Math.ceil(totalUsers / limitNumber),
        limit: limitNumber,
      },
      successCodes.USER_FETCHED,
    );
  } catch (error) {
    console.log("error :", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

// const getUsers = async (req, res) => {
//   try {
//     const {
//       page = 1,
//       limit = 10,
//       sort = "id",
//       order = "desc",
//       type = "",
//       search = "",
//       isSubscribed,
//       isPackagePurchased,
//       deletedAccounts,
//     } = req.query;

//     const pageNumber = parseInt(page, 10);
//     const limitNumber = parseInt(limit, 10);

//     let whereCondition = {};

//     // 🔹 Filter by role type
//     if (type && type !== "management") {
//       whereCondition.role_name = type;
//     } else if (type === "management") {
//       whereCondition.role_name = { notIn: ["user", "driver"] };
//     }

//     // 🔹 Filter by subscription or package purchase
//     if (typeof isSubscribed !== "undefined") {
//       whereCondition.isSubscribed = isSubscribed === "true";
//     }

//     if (typeof isPackagePurchased !== "undefined") {
//       whereCondition.isPackagePurchased = isPackagePurchased === "true";
//     }

//     if (typeof deletedAccounts !== "undefined") {
//       whereCondition.isDeleted = deletedAccounts === "true";
//     }

//     // 🔹 Search condition
//     if (search) {
//       const searchWords = search.trim().split(/\s+/);
//       whereCondition.AND = searchWords.map((word) => ({
//         OR: [
//           { firstName: { contains: word, mode: "insensitive" } },
//           { lastName: { contains: word, mode: "insensitive" } },
//           { email: { contains: word, mode: "insensitive" } },
//           { phoneNumber: { contains: word, mode: "insensitive" } },
//         ],
//       }));
//     }

//     // 🔹 Count total users
//     const totalUsers = await prisma.userInfo.count({ where: whereCondition });

//     // 🔹 Fetch paginated users
//     const usersRaw = await prisma.userInfo.findMany({
//       skip: (pageNumber - 1) * limitNumber,
//       take: limitNumber,
//       orderBy: { [sort]: order },
//       where: whereCondition,
//       select: {
//         id: true,
//         profileImg: true,
//         firstName: true,
//         lastName: true,
//         dateOfBirth_gregorian: true,
//         dateOfBirth_hijri: true,
//         nationalId: true,
//         isSaudiNational: true,
//         role_name: true,
//         rating: true,
//         email: true,
//         countryCode: true,
//         phoneNumber: true,
//         isBlocked: true,
//         isPhoneVerified: true,
//         isSuspended: true,
//         isSubscribed: true,
//         isPackagePurchased: true,
//         totalCompletedRides: true,
//         isOnline: true,
//         isBusy: true,
//         isWalletBalanceLow: true,
//         isDeleted: true,
//         deletedAt: true,
//         isVehicleUploaded: true,
//         isDocumentUploaded: true,
//         isBankUploaded: true,
//       },
//     });

//     const users = usersRaw.map((user) => ({
//       id: user.id,
//       profileImg: user.profileImg,
//       firstName: user.firstName,
//       lastName: user.lastName,
//       roleName: user.role_name,
//       dateOfBirth_gregorian: user.dateOfBirth_gregorian,
//       dateOfBirth_hijri: user.dateOfBirth_hijri,
//       nationalId: user.nationalId,
//       isSaudiNational: user.isSaudiNational,
//       rating: user.rating,
//       isSuspended: user.isSuspended,
//       isSubscribed: user.isSubscribed,
//       isPackagePurchased: user.isPackagePurchased,
//       totalCompletedRides: user.totalCompletedRides,
//       isOnline: user.isOnline,
//       isBusy: user.isBusy,
//       isWalletBalanceLow: user.isWalletBalanceLow,
//       auth: {
//         email: user.email,
//         countryCode: user.countryCode,
//         phoneNumber: user.phoneNumber,
//         isBlocked: user.isBlocked,
//         isPhoneVerified: user.isPhoneVerified,
//         isDeleted: user.isDeleted,
//         deletedAt: user.deletedAt,
//         isVehicleUploaded: user.isVehicleUploaded,
//         isDocumentUploaded: user.isDocumentUploaded,
//         isBankUploaded: user.isBankUploaded,
//       },
//     }));

//     return responseHandler.success(
//       res,
//       {
//         users,
//         total: totalUsers,
//         page: pageNumber,
//         totalPages: Math.ceil(totalUsers / limitNumber),
//         limit: limitNumber,
//       },
//       successCodes.USER_FETCHED,
//     );
//   } catch (error) {
//     console.log("error :", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };

const hashOTP = (otp) => crypto.createHash("sha256").update(otp).digest("hex");
// const OTP_TTL_SECONDS = 300; // 5 minutes
const OTP_TTL_SECONDS = 30; // 30 seconds (half a minute)
const otpKey = (email) => `otp:${email}`;
const safeCompare = (a, b) =>
  crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

const getUsersListForMarketing = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      type = "", // sms, email, push_notification
      search = "",
      role = "", // driver or user
    } = req.query;

    const pageNumber = parseInt(page, 10);
    const limitNumber = parseInt(limit, 10);

    let whereCondition = {
      isDeleted: false,
      isBlocked: false,
    };

    // 🔹 ROLE FILTER (driver / user only)
    if (role && ["driver", "user"].includes(role.toLowerCase())) {
      whereCondition.role_name = role.toLowerCase();
    }

    // 🔍 SEARCH LOGIC (dynamic by type)
    if (search && search.trim() !== "") {
      const searchWords = search.trim().split(/\s+/); // handles multiple spaces

      if (type === "sms") {
        whereCondition.AND = searchWords.map((word) => ({
          OR: [
            { firstName: { contains: word, mode: "insensitive" } },
            { lastName: { contains: word, mode: "insensitive" } },
            { phoneNumber: { contains: word, mode: "insensitive" } },
          ],
        }));
      } else if (type === "email") {
        whereCondition.AND = searchWords.map((word) => ({
          OR: [
            { firstName: { contains: word, mode: "insensitive" } },
            { lastName: { contains: word, mode: "insensitive" } },
            { email: { contains: word, mode: "insensitive" } },
          ],
        }));
      } else if (type === "push_notification") {
        whereCondition.AND = searchWords.map((word) => ({
          OR: [
            { firstName: { contains: word, mode: "insensitive" } },
            { lastName: { contains: word, mode: "insensitive" } },
            { email: { contains: word, mode: "insensitive" } },
            { phoneNumber: { contains: word, mode: "insensitive" } },
          ],
        }));
      } else {
        // Default searches all fields
        whereCondition.AND = searchWords.map((word) => ({
          OR: [
            { firstName: { contains: word, mode: "insensitive" } },
            { lastName: { contains: word, mode: "insensitive" } },
            { email: { contains: word, mode: "insensitive" } },
            { phoneNumber: { contains: word, mode: "insensitive" } },
          ],
        }));
      }
    }

    // NON-NULL FILTERING BY TYPE
    if (type === "sms") {
      whereCondition.AND = [
        ...(whereCondition.AND || []),
        { countryCode: { not: "" } },
        { phoneNumber: { not: "" } },
      ];
    }

    if (type === "email") {
      whereCondition.AND = [
        ...(whereCondition.AND || []),
        { email: { not: "" } },
      ];
    }

    if (type === "push_notification") {
      whereCondition.AND = [
        ...(whereCondition.AND || []),
        { fcm_token: { not: "" } },
      ];
    }

    // Count total matching users
    const totalUsers = await prisma.userInfo.count({
      where: whereCondition,
    });

    // Fetch users
    const usersRaw = await prisma.userInfo.findMany({
      orderBy: { id: "asc" },
      skip: (pageNumber - 1) * limitNumber,
      take: limitNumber,
      where: whereCondition,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        countryCode: true,
        phoneNumber: true,
        role_name: true,
        fcm_token: true,
      },
    });

    // Format response
    const users = usersRaw.map((user) => ({
      id: user.id,
      name: `${user.firstName} ${user.lastName}`,
      value:
        type === "sms"
          ? `${user.countryCode}${user.phoneNumber}`
          : type === "email"
            ? user.email
            : type === "push_notification"
              ? user.fcm_token
              : user.email, // default
      role: user.role_name,
    }));

    return responseHandler.success(
      res,
      {
        users,
        total: totalUsers,
        page: pageNumber,
        totalPages: Math.ceil(totalUsers / limitNumber),
        limit: limitNumber,
      },
      successCodes.USER_FETCHED,
    );
  } catch (error) {
    console.log("error :", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const getUserDetailById = async (req, res) => {
  try {
    const { id } = req.params;
    const { lang = "en" } = req.query;
    const userLang = res.locals.lang || "en";

    console.log("id:", id);

    const userId = BigInt(id);

    // 🔹 Fetch user info with related vehicle details
    const user = await prisma.profiles.findUnique({
      where: { id: userId },
      select: {
        id: true,
        profileImg: true,
        firstName: true,
        lastName: true,
        roleName: true,
        dateOfBirth_gregorian: true,
        dateOfBirth_hijri: true,
        nationalId: true,
        isSaudiNational: true,
        rating: true,
        waslEligibility: true,
        waslRejectionReason: true,
        waslEligibilityExpiry: true,
        auth: {
          select: {
            email: true,
            countryCode: true,
            phoneNumber: true,
            isBlocked: true,
            isEmailVerified: true,
            isPhoneVerified: true,
            isSuspended: true,
            isWalletBalanceLow: true,
            isDeleted: true,
            deletedAt: true,
            isVehicleUploaded: true,
            isDocumentUploaded: true,
            isBankUploaded: true,
          },
        },

        Vehicles: {
          select: {
            id: true,
            make: true,
            licensePlate: true,
            licensePlateLeft: true,
            licensePlateMiddle: true,
            licensePlateNumber: true,
            licensePlateRight: true,
            licensePlateType: true,
            drivingLicense: true,
            maxRiders: true,
            year: true,
            vehicleModelName: true,
            sequenceNumber: true,
            waslEligibility: true,
            waslRejectionReason: true,
            waslEligibilityExpiry: true,
            vehicleType: {
              select: {
                for: true,
                // maxPassengers: true,
                category: {
                  select: {
                    translations: {
                      where: { languageCode: lang },
                      select: { name: true },
                    },
                  },
                },
                VehiclePricing: {
                  select: {
                    baseFare: true,
                    distanceUnit: true,
                    perUnitDistance: true,
                    waitingCharge: true,
                    waitingUnit: true,
                  },
                },
                translations: {
                  where: { languageCode: lang },
                  select: { name: true },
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
        },
        Documents: {
          where: { isActive: true },
          select: {
            id: true,
            driverId: true,
            documentType: true,
            targetFor: true,
            filekey: true,
            fileType: true,
            isApproved: true,
          },
        },
      },
    });

    // 🔹 Fetch captain gift rides
    const giftPackages = await prisma.captainGiftPackage.findMany({
      where: {
        captainId: userId,
        // isActive: true,
      },
      select: {
        id: true,
        code: true,
        totalRides: true,
        remainingRides: true,
        planType: true,
        note: true,
        startDate: true,
        expiryDate: true,
        createdAt: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (!user) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    // 🔹 Group gift rides
    const giftRides = {
      normal: [],
      special: [],
    };

    giftPackages.forEach((pkg) => {
      if (pkg.planType === "special") {
        giftRides.special.push(pkg);
      } else {
        // default => normal
        giftRides.normal.push(pkg);
      }
    });

    if (Array.isArray(user.Vehicles)) {
      user.Vehicles = user.Vehicles.map((v) => {
        // 🔹 Vehicle Type
        let vehicleType = null;
        if (v.vehicleType) {
          vehicleType = {
            ...v.vehicleType,
            name: v.vehicleType.translations?.[0]?.name || null,
            category: v.vehicleType.category
              ? {
                  ...v.vehicleType.category,
                  name: v.vehicleType.category.translations?.[0]?.name || null,
                }
              : null,
          };
          delete vehicleType.translations;
          if (vehicleType.category) delete vehicleType.category.translations;
        }

        // 🔹 Brand / Make
        const make = v.company?.translations?.[0]?.name || null;

        // 🔹 Model (translated)
        const model = v.model?.translations?.[0]?.name || null;

        // 🔹 Color (translated)
        const color = v.color?.translations?.[0]?.name || null;

        const { company, model: _m, color: _c, ...rest } = v;

        return {
          ...rest,
          make,
          model,
          color,
          vehicleType,
        };
      });
    } else if (user.Vehicles) {
      let v = user.Vehicles;

      let vehicleType = null;
      if (v.vehicleType) {
        vehicleType = {
          ...v.vehicleType,
          name: v.vehicleType.translations?.[0]?.name || null,
          category: v.vehicleType.category
            ? {
                ...v.vehicleType.category,
                name: v.vehicleType.category.translations?.[0]?.name || null,
              }
            : null,
        };
        delete vehicleType.translations;
        if (vehicleType.category) delete vehicleType.category.translations;
      }

      const make = v.company?.translations?.[0]?.name || null;
      const model = v.model?.translations?.[0]?.name || null;
      const color = v.color?.translations?.[0]?.name || null;

      const { company, model: _m, color: _c, ...rest } = v;

      user.Vehicles = {
        ...rest,
        make,
        model,
        color,
        vehicleType,
      };
    }

    if (Array.isArray(user.Documents)) {
      user.Documents = await Promise.all(
        user.Documents.map(async (doc) => ({
          ...doc,
          viewUrl: await generateViewUrl(doc.filekey),
        })),
      );
    }

    // 🔹 Fetch latest subscription (active or expired)
    const lastSubscription = await prisma.userSubscription.findFirst({
      where: {
        userId,
        planStatus: { in: ["active", "expired"] },
      },
      orderBy: { startDate: "desc" },
      select: {
        id: true,
        planId: true,
        planName: true,
        planPrice: true,
        durationType: true,
        duration: true,
        planStatus: true,
        isActive: true,
        startDate: true,
        endDate: true,
      },
    });

    // 🔹 Fetch latest top-up (active or expired)
    const lastTopUp = await prisma.userTopUp.findFirst({
      where: {
        userId,
        planStatus: { in: ["active", "expired"] },
      },
      orderBy: { startDate: "desc" },
      select: {
        id: true,
        planId: true,
        planName: true,
        planPrice: true,
        durationType: true,
        duration: true,
        rideCount: true,
        usedRideCount: true,
        planStatus: true,
        isActive: true,
        startDate: true,
        endDate: true,
      },
    });

    // 🔹 Compute remaining days/rides
    const topUpWithUsage = lastTopUp
      ? {
          ...lastTopUp,
          remainingRides: lastTopUp.rideCount - lastTopUp.usedRideCount,
          remainingDays: (() => {
            const today = dayjs().startOf("day");
            const endDate = dayjs(lastTopUp.endDate).startOf("day");
            return endDate.diff(today, "day") - 1;
          })(),
        }
      : null;

    const subscriptionWithRemaining = lastSubscription
      ? {
          ...lastSubscription,
          remainingDays: (() => {
            const today = dayjs().startOf("day");
            const endDate = dayjs(lastSubscription.endDate).startOf("day");
            return endDate.diff(today, "day") - 1;
          })(),
        }
      : null;

    // 🔹 Mark expired ones
    const txOps = [];

    if (
      subscriptionWithRemaining &&
      subscriptionWithRemaining.remainingDays < 0 &&
      subscriptionWithRemaining.planStatus !== "expired"
    ) {
      txOps.push(
        prisma.userSubscription.update({
          where: { id: subscriptionWithRemaining.id },
          data: { planStatus: "expired", isActive: false },
        }),
      );
      subscriptionWithRemaining.planStatus = "expired";
      subscriptionWithRemaining.isActive = false;
    }

    if (
      topUpWithUsage &&
      topUpWithUsage.remainingDays < 0 &&
      topUpWithUsage.planStatus !== "expired"
    ) {
      txOps.push(
        prisma.userTopUp.update({
          where: { id: topUpWithUsage.id },
          data: { planStatus: "expired", isActive: false },
        }),
      );
      topUpWithUsage.planStatus = "expired";
      topUpWithUsage.isActive = false;
    }

    if (txOps.length > 0) {
      await prisma.$transaction(txOps);
    }

    // 🔹 Attach plan details to user object
    user.subscription = subscriptionWithRemaining || null;
    user.topUp = topUpWithUsage || null;
    user.giftRides = giftRides;

    return responseHandler.success(res, user, successCodes.USER_FETCHED);
  } catch (error) {
    console.error("Error in getUserDetailById:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
  }
};

const getMyProfile = async (req, res) => {
  try {
    const { id, role } = req.user;
    const userId = BigInt(id);

    let user;
    console.log("userId", userId);

    const baseSelect = {
      id: true,
      profileImg: true,
      firstName: true,
      lastName: true,
      email: true,
      isBlocked: true,
      language: true,
      isSuspended: true,
      isWalletBalanceLow: true,
    };

    if (role === "admin") {
      user = await prisma.userInfo.findFirst({
        where: { id: userId },
        select: baseSelect,
      });
    } else if (role === "driver" || role === "user") {
      user = await prisma.userInfo.findFirst({
        where: { id: userId },
        select: {
          ...baseSelect,
          countryCode: true,
          phoneNumber: true,
          isEmailVerified: true,
          isPhoneVerified: true,
          rating: true,
          dateOfBirth_gregorian: true,
          dateOfBirth_hijri: true,
          nationalId: true,
          isSaudiNational: true,
          rejectionNote: true,
          rejectionParts: true,
        },
      });

      if (role === "driver" && user) {
        const now = dayjs().toDate();

        const [activeSub, activeTopUps, activeGiftRides] = await Promise.all([
          // ✅ Subscription
          prisma.userSubscription.findFirst({
            where: {
              userId,
              isActive: true,
              planStatus: "active",
              endDate: { gte: now },
            },
            select: {
              id: true,
              planName: true,
              planPrice: true,
              durationType: true,
              duration: true,
              startDate: true,
              endDate: true,
            },
          }),

          // ✅ TopUps
          prisma.userTopUp.findMany({
            where: {
              userId,
              isActive: true,
              planStatus: "active",
              endDate: { gte: now },
            },
            select: {
              id: true,
              planName: true,
              planPrice: true,
              planType: true,
              durationType: true,
              duration: true,
              rideCount: true,
              usedRideCount: true,
              startDate: true,
              endDate: true,
            },
            orderBy: { id: "desc" },
          }),

          // ✅ Gift Rides
          prisma.captainGiftPackage.findMany({
            where: {
              captainId: userId,
            },
            select: {
              id: true,
              code: true,
              totalRides: true,
              remainingRides: true,
              planType: true,
              note: true,
              createdAt: true,
            },
            orderBy: { id: "desc" },
          }),
        ]);

        const formattedTopUps = activeTopUps.map((t) => ({
          ...t,
          remainingRides: t.rideCount - t.usedRideCount,
        }));

        const groupedGiftRides = Object.values(
          activeGiftRides.reduce((acc, curr) => {
            const key = curr.planType || "UNKNOWN";

            if (!acc[key]) {
              acc[key] = {
                planType: key,
                totalRides: 0,
                remainingRides: 0,
              };
            }

            acc[key].totalRides += curr.totalRides || 0;
            acc[key].remainingRides += curr.remainingRides || 0;

            return acc;
          }, {}),
        );

        user.plan = {
          subscription: activeSub || null,
          topUps: formattedTopUps || [],
          giftedRides: groupedGiftRides || [],
        };
      }
    } else {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    if (!user) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    return responseHandler.success(
      res,
      user,
      successCodes.USER_PROFILE_FETCHED,
    );
  } catch (error) {
    console.error("Error fetching user profile:", error);
    return handleZodErrors(res, error);
  }
};

const deleteManagementUser = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await prisma.managementUsers.delete({
      where: { id: BigInt(id) },
    });

    return responseHandler.success(res, user, successCodes.USER_DELETED);
  } catch (error) {
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const getDetails = async (req, res) => {
  try {
    const { id, role } = req.user;
    const userLang = res.locals.lang || "en"; // default to English

    console.log("driver : ", role, id);

    if (role !== "driver") {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    const user = await prisma.profiles.findUnique({
      where: { id: BigInt(id) },
      select: {
        id: true,
        profileImg: true,
        firstName: true,
        lastName: true,
        roleName: true,
        dateOfBirth_gregorian: true,
        dateOfBirth_hijri: true,
        nationalId: true,
        isSaudiNational: true,
        // approvalStatus: true,
        auth: {
          select: {
            email: true,
            countryCode: true,
            phoneNumber: true,
            isBlocked: true,
            isEmailVerified: true,
            isPhoneVerified: true,
          },
        },
        Vehicles: {
          select: {
            id: true,
            isApproved: true,
            make: true,
            licensePlate: true,
            approvalStatus: true,
            // waslEligibility: true,
            vehicleType: {
              select: {
                id: true,
                for: true,
                translations: {
                  where: { languageCode: userLang },
                  select: { name: true },
                  take: 1, // pick only one translation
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
        },
        BankAccounts: {
          select: {
            id: true,
            bankName: true,
            accountNumber: true,
            bankCode: true,
            holderName: true,
            swiftCode: true,
            isPrimary: true,
          },
        },
        Documents: {
          select: {
            id: true,
            documentType: true,
            filekey: true,
            fileType: true,
            status: true,
            isApproved: true,
          },
        },
      },
    });

    if (!user) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    console.log("vehicles :", user);

    // 🔹 Format vehicleType.name from translations
    if (user?.Vehicles) {
      if (Array.isArray(user.Vehicles)) {
        const vehicle = user.Vehicles;

        user.AdminApprovalStatus = vehicle.approvalStatus;
        // case: Vehicles is an array
        user.Vehicles = user.Vehicles.map((vehicle) => ({
          ...vehicle,
          model: user.Vehicles.model.translations?.[0]?.name || null,
          color: user.Vehicles.color.translations?.[0]?.name || null,
          vehicleType: {
            id: vehicle.vehicleType.id,
            for: vehicle.vehicleType.for,
            name: vehicle.vehicleType.translations?.[0]?.name || null,
          },
        }));
      } else {
        // case: Vehicles is a single object
        // Move vehicle approvalStatus to top
        const vehicle = user.Vehicles;

        user.AdminApprovalStatus = vehicle.approvalStatus;

        user.Vehicles = {
          ...user.Vehicles,
          model: user.Vehicles.model.translations?.[0]?.name || null,
          color: user.Vehicles.color.translations?.[0]?.name || null,
          vehicleType: {
            id: user.Vehicles.vehicleType.id,
            for: user.Vehicles.vehicleType.for,
            name: user.Vehicles.vehicleType.translations?.[0]?.name || null,
          },
        };
      }
    }

    return responseHandler.success(res, user, successCodes.USER_FETCHED);
  } catch (error) {
    console.error("Error fetching user details:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
  }
};

const setAppLanguage = async (req, res) => {
  try {
    const { id: userId } = req.user;
    const { language } = req.body;
    await prisma.profiles.update({
      where: {
        id: BigInt(userId),
      },
      data: {
        language: language.toLowerCase().trim(),
      },
    });

    return responseHandler.success(res, {}, successCodes.APP_LANGUAGE_UPDATED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getUserReviewList = async (req, res) => {
  try {
    const { id } = req.params;
    const { page = 1, limit = 10 } = req.query;

    const parsedPage = Math.max(1, parseInt(page));
    const parsedLimit = Math.max(1, parseInt(limit));
    const skip = (parsedPage - 1) * parsedLimit;

    // Fetch user's role (to decide review direction)
    const profile = await prisma.profiles.findUnique({
      where: { id: BigInt(id) },
      select: { roleName: true },
    });

    if (!profile) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    const isDriver = profile.roleName === "driver";

    // Build dynamic condition — reviews received, not given
    const whereCondition = isDriver
      ? { driverId: BigInt(id), userRating: { not: null } } // reviews received from users
      : { userId: BigInt(id), driverRating: { not: null } }; // reviews received from drivers

    // Fetch paginated reviews
    const reviewList = await prisma.rideRatings.findMany({
      where: whereCondition,
      skip,
      take: parsedLimit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        createdAt: true,
        userRating: true,
        driverRating: true,
        userReview: true,
        driverReview: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profileImg: true,
          },
        },
        driver: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profileImg: true,
          },
        },
        ride: {
          select: {
            id: true,
          },
        },
      },
    });

    const totalCount = await prisma.rideRatings.count({
      where: whereCondition,
    });
    const totalPages = Math.ceil(totalCount / parsedLimit);

    // Format final response
    const formattedList = reviewList.map((r) => ({
      id: r.id,
      rideId: r.ride?.id,
      rating: isDriver ? r.userRating : r.driverRating,
      review: isDriver ? r.userReview : r.driverReview,
      createdAt: r.createdAt,
      reviewBy: {
        id: isDriver ? r.user?.id : r.driver?.id,
        firstName: isDriver ? r.user?.firstName : r.driver?.firstName,
        lastName: isDriver ? r.user?.lastName : r.driver?.lastName,
        profileImg: isDriver ? r.user?.profileImg : r.driver?.profileImg,
      },
    }));

    return responseHandler.success(
      res,
      {
        reviews: formattedList,
        total: totalCount,
        totalPages,
        currentPage: parsedPage,
        limit: parsedLimit,
      },
      successCodes.ALL_REVIEWS_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getDriverDailyEarnings = async (req, res) => {
  try {
    const { id } = req.params;
    const driverId = BigInt(id);
    const { startDate, endDate } = req.query;

    // 🕒 If no dates are provided, use last 30 days from today
    let start, end;
    if (!startDate && !endDate) {
      end = dayjs().endOf("day");
      start = dayjs().subtract(30, "day").startOf("day");
    } else {
      start = startDate
        ? dayjs(startDate).startOf("day")
        : dayjs().startOf("month");
      end = endDate ? dayjs(endDate).endOf("day") : dayjs().endOf("month");
    }

    // 🚗 Fetch completed rides with linked payment
    const rides = await prisma.rides.findMany({
      where: {
        driverId,
        status: "completed",
        createdAt: {
          gte: start.toDate(),
          lte: end.toDate(),
        },
      },
      include: {
        ride_payment: {
          select: {
            driverEarnings: true,
            commisionFromTopup: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    // 📊 Aggregate earnings per day
    const dailyMap = {};

    for (const ride of rides) {
      const pay = ride.ride_payment;
      if (!pay) continue;

      const date = dayjs(pay.createdAt).format("YYYY-MM-DD");

      if (!dailyMap[date]) {
        dailyMap[date] = {
          date,
          commissioned: 0,
          nonCommissioned: 0,
          totalEarnings: 0,
        };
      }

      const earnings = Number(pay.driverEarnings) || 0;

      if (pay.commisionFromTopup === false) {
        dailyMap[date].commissioned += earnings;
      } else {
        dailyMap[date].nonCommissioned += earnings;
      }

      dailyMap[date].totalEarnings += earnings;
    }

    // 📅 Convert map → sorted array
    const chart = Object.values(dailyMap).sort(
      (a, b) => new Date(a.date) - new Date(b.date),
    );

    // ✅ Send response
    return responseHandler.success(
      res,
      {
        range: {
          start: start.format("YYYY-MM-DD"),
          end: end.format("YYYY-MM-DD"),
        },
        chart,
      },
      successCodes.DATA_FETCHED,
    );
  } catch (error) {
    console.error("🚨 Error fetching driver daily earnings:", error);
    return handleZodErrors(res, error);
  }
};

const cleanupUser = async (user) => {
  await prisma.auth.delete({
    where: { id: BigInt(user.authId) },
  });

  await redis.del(`auth_token:${user.id}`);

  await moraGateway.sendSMS(
    `${user.auth.countryCode}${user.auth.phoneNumber}`,
    "Your account was deleted by Droobna. To continue, please create a new account.",
  );
};

const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    const userId = BigInt(id);

    /* -------------------------------
       Fetch user + auth
    -------------------------------- */
    const user = await prisma.profiles.findUnique({
      where: { id: userId },
      include: { auth: true },
    });

    if (!user) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    /* -------------------------------
       Already deleted → force cleanup
    -------------------------------- */
    if (user.auth.isDeleted) {
      await cleanupUser(user);
      return responseHandler.success(res, {}, successCodes.USER_DELETED);
    }

    /* -------------------------------
       Active ride check
    -------------------------------- */
    const activeRide = await prisma.rides.findFirst({
      where: {
        OR: [{ userId }, { driverId: userId }],
        status: {
          notIn: ["cancelled", "completed", "no_show", "expired"],
        },
      },
    });

    if (activeRide) {
      return responseHandler.error(res, errorCodes.ACTIVE_RIDE_EXISTS);
    }

    /* -------------------------------
       Driver-specific checks
    -------------------------------- */
    if (role === "driver") {
      // 🚫 Block if driver session exists
      const driverSessionExists = await prisma.driverSession.findUnique({
        where: { driverId: userId },
      });

      if (driverSessionExists) {
        return responseHandler.error(res, errorCodes.DRIVER_SESSION_EXISTS);
      }

      // 🚫 Block if setup incomplete
      const { isVehicleUploaded, isDocumentUploaded, isBankUploaded } =
        user.auth;

      if (!isVehicleUploaded || !isDocumentUploaded || !isBankUploaded) {
        return responseHandler.error(res, errorCodes.DRIVER_ACCOUNT_INCOMPLETE);
      }
    }

    /* -------------------------------
       Final delete
    -------------------------------- */
    await cleanupUser(user);

    return responseHandler.success(res, {}, successCodes.USER_DELETED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const generateUniqueGiftCode = () => {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
};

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

const grantGiftRides = async (req, res) => {
  try {
    const validatedData = grantGiftSchema.parse(req.body);
    const userLang = res.locals.lang || "en"; // ✅ add userLang here

    const { note } = req.body;

    const captainId = BigInt(validatedData.captainId);
    console.log("captainId", captainId);

    /* ===============================
       1️⃣ CHECK CAPTAIN
    =============================== */
    const captainExists = await prisma.profiles.findUnique({
      where: { id: captainId },
      select: { id: true, language: true },
    });

    if (!captainExists) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    /* ===============================
       2️⃣ CREATE GIFT PACKAGE
    =============================== */
    const giftPackage = await prisma.$transaction(async (txn) => {
      const totalRides = parseInt(validatedData.rides);

      const code = await generateUniqueGiftCode(txn);

      const startDate = new Date();
      const expiryDate = new Date(startDate);
      expiryDate.setDate(expiryDate.getDate() + 180);

      return txn.captainGiftPackage.create({
        data: {
          captainId,
          totalRides,
          remainingRides: totalRides,
          planType: validatedData.planType || "NORMAL",
          note: note || null,
          code,
          createdBy: req.user?.id ? BigInt(req.user.id) : null,
          startDate,
          expiryDate,
        },
      });
    });

    /* ===============================
       3️⃣ GET FCM TOKEN
    =============================== */
    const fcmToken = await getFcmToken(captainId);

    console.log("AuthFcmToken", fcmToken);

    /* ===============================
       4️⃣ SEND PUSH NOTIFICATION
    =============================== */
    if (fcmToken) {
      try {
        await sendGiftRideNotification(fcmToken, userLang);
        console.log("✅ Gift notification sent");
      } catch (err) {
        console.error("❌ Notification error:", err);
      }
    }
    return responseHandler.success(res, giftPackage, successCodes.GIFT_CARD);
  } catch (error) {
    console.error("grantGiftRides error:", error);
    return handleZodErrors(res, error);
  }
};

const createResturantOwnerUser = async (req, res) => {
  try {
    const validatedData = managementUserSchema.parse(req.body);

    const sendVerificationEmail = async (userData) => {
      const token = jwt.sign(
        { data: userData },
        process.env.EMAIL_VERIFICATION_STRING,
        { expiresIn: "10m" },
      );

      const url = process.env.FRONTEND_URL;

      const emailData = {
        firstName: userData.profile?.firstName || validatedData.firstName,
        link: `${url}?token=${token}`,
      };

      const templates = emailVerifiedTemplate(emailData);

      const lang = res.locals.lang || "en";

      const html =
        lang === "ar" ? templates.arabicDescription : templates.description;

      console.log("Generated Email HTML:", html);

      await sendEmail({
        to: validatedData.email,
        subject: "Welcome Email",
        text: `Please verify your email by visiting: ${emailData.link}`,
        html, // IMPORTANT: pass HTML here
        
      });
    };

    const existingUser = await prisma.auth.findUnique({
      where: {
        email: validatedData.email,
      },
      include: {
        profile: true,
      },
    });

    if (existingUser) {
      // User exists but email not verified -> resend verification email
      if (!existingUser.isEmailVerified) {
        await sendVerificationEmail(existingUser);

        return responseHandler.success(
          res,
          existingUser,
          successCodes.EMAIL_VERIFIED,
        );
      }

      // User already registered and verified
      return responseHandler.error(res, errorCodes.USER_ALREADY_REGISTERED);
    }

    const { password } = req.body;

    if (!password) {
      return responseHandler.error(res, errorCodes.REQUIRED_PASSWORD);
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.$transaction(async (txn) => {
      const role = await txn.roles.findFirst({
        where: {
          name: validatedData.roleName,
        },
        select: {
          id: true,
          name: true,
        },
      });

      if (!role) {
        throw new Error("Role not found");
      }

      return txn.auth.create({
        data: {
          email: validatedData.email,
          password: hashedPassword,
          roleId: role.id,
          phoneNumber: validatedData.phoneNumber,
          countryCode: validatedData.countryCode,
          profile: {
            create: {
              firstName: validatedData.firstName,
              lastName: validatedData.lastName,
              roleName: role.name,
            },
          },
        },
        select: {
          id: true,
          email: true,
          isEmailVerified: true,
          role: {
            select: {
              id: true,
              name: true,
            },
          },
          profile: true,
        },
      });
    });

    try {
      await sendVerificationEmail(user);
    } catch (emailError) {
      console.error("Verification email sending failed:", emailError);
    }

    return responseHandler.success(res, user, successCodes.EMAIL_VERIFIED);
  } catch (error) {
    console.error("Create Restaurant Owner Error:", error);
    return handleZodErrors(res, error);
  }
};


const createresturantDetails = async (req, res) => {
  try {
    const {
      authId,
      name,
      lat,
      long,
      location,
      media,
      availableTimeStart,
      availableTimeEnd,
    } = req.body;

    if (!authId || !name || !lat || !long || !location) {
      return responseHandler.error(res, errorCodes.INVALID_FIELDS);
    }

    const existingUser = await prisma.auth.findUnique({
      where: { id: BigInt(authId) },
    });

    if (!existingUser) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }
    const existingResturantData = await prisma.resturant.findUnique({
      where: { authId: BigInt(authId) },
    });

    if (existingResturantData) {
      return responseHandler.error(res, errorCodes.RESTURAND_ALREADY_EXIST);
    }

    const resturantData = await prisma.resturant.create({
      data: {
        authId: existingUser.id,
        name,
        location,
        lat,
        long,
        availableTimeStart,
        availableTimeEnd,
        updatedAt: new Date(), // Add this line
        files: {
          create: Array.isArray(media)
            ? media.map((url) => ({
                media: url,
              }))
            : [],
        },
      },
      include: {
        files: true,
      },
    });

    return responseHandler.success(
      res,
      resturantData,
      successCodes.RESTAURANT_ADDED,
    );
  } catch (error) {
    console.error("Error in createresturantDetails:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getResturantUserById = async (req, res) => {
  try {
    const { id } = req.params;
    const userLang = res.locals.lang || "en";

    const user = await prisma.profiles.findUnique({
      where: { id: BigInt(id) },
      select: {
        id: true,
        profileImg: true,
        firstName: true,
        lastName: true,
        roleName: true,
        auth: {
          select: {
            email: true,
            countryCode: true,
            phoneNumber: true,
            isBlocked: true,
            isEmailVerified: true,
            isPhoneVerified: true,
            resturant: {
              select: {
                id: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    return responseHandler.success(res, user, successCodes.USER_FETCHED);
  } catch (error) {
    console.error("Error fetching user details:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
  }
};

const generateOTP = (length = 4) => {
  const min = 10 ** (length - 1);
  const max = 10 ** length - 1;
  return crypto.randomInt(min, max + 1).toString();
};

const attemptsKey = (email) => `otp:${email}:attempts`;
const resendKey = (email) => `otp:${email}:resend`;
const MAX_VERIFY_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 30; // 30 sec

const emailVerifiedTemplates = (data) => {
  return {
    // --- ENGLISH TEMPLATE ---
    description: `
      <div style="font-family: sans-serif; padding: 20px; color: #333;">
        <h2>Welcome, ${data.firstName}!</h2>
        <p>Thank you for signing up. Please use the following One-Time Password (OTP) to verify your email address. This code is valid for 10 minutes:</p>
        <div style="background-color: #f4f4f4; padding: 15px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 5px; border-radius: 4px; margin: 20px 0;">
          ${data.otp}
        </div>
        <p>If you did not request this, please ignore this email.</p>
      </div>
    `,

    // --- ARABIC TEMPLATE ---
    arabicDescription: `
      <div style="font-family: sans-serif; padding: 20px; color: #333; text-align: right;" dir="rtl">
        <h2>مرحباً بك يا ${data.firstName}!</h2>
        <p>شكراً لتسجيلك معنا. يرجى استخدام رمز التحقق (OTP) التالي لتأكيد بريدك الإلكتروني. هذا الرمز صالح لمدة 10 دقائق:</p>
        <div style="background-color: #f4f4f4; padding: 15px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 5px; border-radius: 4px; margin: 20px 0;">
          ${data.otp}
        </div>
        <p>إذا لم تطلب هذا الرمز، يرجى تجاهل هذه الرسالة.</p>
      </div>
    `,
  };
};

export const sendOtpController = async (req, res, next) => {
  try {
    // 1. Pull payload info from the request body
    const { email, firstName } = req.body;

    // 2. Extract lang from res.locals (populated by your middleware)
    const userLang = res.locals.lang || "en";

    console.log("Language extracted from res.locals:", userLang);

    // 3. Pass it down to your helper function as 'lang'
    const isSent = await sendOtpToEmail({ email, firstName, lang: userLang });

    if (!isSent) {
      return res.status(400).json({
        success: false,
        message: "Unable to send OTP. Please wait before trying again.",
      });
    }

    return responseHandler.success(res, { otp: isSent }, successCodes.OTP_SENT);
  } catch (error) {
    console.error("Controller Error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

const sendOtpToEmail = async ({ email, firstName, lang }) => {
  if (!email) return false;

  const normalizedEmail = email.trim().toLowerCase();
  const otp = generateOTP(4);
  const hash = hashOTP(otp);

  // Atomic write in Redis (Ensures the user can't spam requests during OTP_TTL_SECONDS)
  const ok = await redis.set(
    otpKey(normalizedEmail),
    hash,
    "EX",
    OTP_TTL_SECONDS,
    "NX",
  );

  if (!ok) return false; // OTP is already active or requested too recently

  // Prepare templates (Passing firstName along now)
  const emailData = { otp, firstName };
  const templates = emailVerifiedTemplates(emailData);
  const html =
    lang === "ar" ? templates.arabicDescription : templates.description;

  try {
    await sendEmail({
      to: normalizedEmail,
      subject: "Your Verification Code",
      text: `Your verification code is ${otp}`,
      html,
    });
    return otp;
  } catch (err) {
    console.error("OTP Email sending failed:", err);

    // Cleanup Redis key if the external email provider fails
    await redis.del(otpKey(normalizedEmail));
    return false;
  }
};

/* =====================================================
   1️⃣ UNDERLYING SERVICE: SECURE & FAST OTP VERIFICATION
===================================================== */
/**
 * Core business logic utility to verify the OTP hash stored in Redis.
 * This is called by your API endpoints/controllers.
 */

const verifyEmailOtpService = async ({ email, userOtp }) => {
  if (!email || !userOtp) return false;

  const normalizedEmail = email.trim().toLowerCase();
  const key = otpKey(normalizedEmail);
  const storedHash = await redis.get(key);

  if (!storedHash) return false;

  const incomingHash = hashOTP(userOtp);

  // ✅ 1. Constant-time compare to prevent timing attacks
  if (safeCompare(storedHash, incomingHash)) {
    // 🔥 2. Single RTT cleanup for successful validation
    await redis
      .multi()
      .del(key)
      .del(attemptsKey(normalizedEmail))
      .del(resendKey(normalizedEmail))
      .exec();

    return true;
  }

  // ❌ 3. Invalid OTP → track and count the attempt
  const attempts = await redis.incr(attemptsKey(normalizedEmail));

  if (attempts === 1) {
    await redis.expire(attemptsKey(normalizedEmail), OTP_TTL_SECONDS);
  }

  // 🚫 4. Lock out & purge after max attempts reached
  if (attempts >= MAX_VERIFY_ATTEMPTS) {
    await redis
      .multi()
      .del(key)
      .del(attemptsKey(normalizedEmail))
      .del(resendKey(normalizedEmail))
      .exec();
  }

  return false;
};

export const verifyEmailOtp = async (req, res) => {
  const { email, role, code } = req.body;

  try {
    // 0️⃣ Fail Fast: Check required payloads
    if (!email || !role || !code) {
      return responseHandler.error(res, errorCodes.BAD_REQUEST);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const userLang = res.locals.lang || "en";

    // 1️⃣ Master OTP Check & Secure Email OTP Verification
    if (code !== "7894") {
      const isValidOtp = await verifyEmailOtpService({
        email: normalizedEmail,
        userOtp: code,
      });

      if (!isValidOtp) {
        return responseHandler.error(res, errorCodes.INVALID_OTP);
      }
    }

    // 2️⃣ Security Cleanup: Delete the OTP from Redis so it can't be reused
    // (Skip this if it was the master backdoor code "7894")
    if (code !== "7894") {
      await redis.del(otpKey(normalizedEmail));
    }

    // 3️⃣ Send Success Response
    // Passing a clean payload under the "otp" key just like your previous route
    return responseHandler.success(res, { otp: code }, successCodes.OK);
  } catch (error) {
    console.error("Verification Error:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const verifyEmailToken = async (req, res) => {
  const { token } = req.body;

  if (!token) {
    return responseHandler.error(res, errorCodes.INVALID_TOKEN);
  }

  try {
    const decoded = jwt.verify(token, process.env.EMAIL_VERIFICATION_STRING);
    const userData = decoded.data;

    if (!userData || !userData.id) {
      return responseHandler.error(res, errorCodes.INVALID_TOKEN);
    }

    const updatedUser = await prisma.auth.update({
      where: { id: userData.id },
      data: { isEmailVerified: true },
      select: {
        id: true,
        email: true,
        isEmailVerified: true,
        role: { select: { id: true, name: true } },
        profile: true,
      },
    });

    return responseHandler.success(
      res,
      updatedUser,
      successCodes.EMAIL_VERIFIED_SUCCESSFULLY,
    );
  } catch (error) {
    return responseHandler.error(res, errorCodes.INVALID_TOKEN);
  }
};

export default {
  createManagementUser,
  updateProfile,
  getUsers,
  getUserDetailById,
  deleteManagementUser,
  getMyProfile,
  getDetails,
  setAppLanguage,
  getUserReviewList,
  getDriverDailyEarnings,
  getUsersListForMarketing,
  deleteUser,
  grantGiftRides,
  getResturantUserById,
  createresturantDetails,
  verifyEmailToken,
  createResturantOwnerUser,
  sendOtpController,
  verifyEmailOtp,
};
