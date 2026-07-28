import errorCodes from "#utils/errorCodes.js";
import successCodes from "#utils/successCodes.js";
import responseHandler from "#utils/responseHandler.js";
// import prisma from "../../database/db.js";
import { generateTokens } from "#utils/jwt.js";
import moraGateway from "#utils/moraGateway.js";
import { checkPassword } from "#utils/index.js";
import { getRoleIdByName, getRoleById } from "./auth.helperFunc.js";
import handleZodErrors from "#utils/errorHandler.js";
import { redis } from "../../database/redis.js";
import { sendSessionOutNotification } from "#utils/firebaseFunction.js";
import dayjs from "dayjs";
import { date } from "zod";
import prisma from "../../database/db.js";
import { io } from "../../socket/socket.js";
import bcrypt from "bcryptjs";

const ACCESS_TOKEN_EXPIRY_SECONDS = 8 * 60 * 60; // 8 hours

// helper function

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

const sendSignupOTP = async (req, res) => {
  try {
    const { countryCode, phoneNumber, role } = req.body;

    const key = await getRoleIdByName(role);

    let authRecord = await prisma.auth.findUnique({
      where: {
        countryCode_phoneNumber_roleId: {
          countryCode,
          phoneNumber,
          roleId: key,
        },
      },
    });

    if (authRecord) {
      return responseHandler.error(res, errorCodes.USER_ALREADY_REGISTERED);
    }

    try {
      await moraGateway.sendOTP(`${countryCode}${phoneNumber}`);
      return responseHandler.success(res, {}, successCodes.OTP_SENT);
    } catch (error) {
      console.error("OTP Sending Failed:", error.message);
      return responseHandler.error(
        res,
        error.message || errorCodes.OTP_SENDING_FAILED,
      );
    }
  } catch (error) {
    console.error("Unexpected Error:", error.message);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};



const verifySignupOTPAndCreateUser = async (req, res) => {
  try {
    const {
      countryCode,
      phoneNumber,
      role,
      code,
      firstName,
      lastName,
      nationalId,
      isSaudiNational,
      dateOfBirth_gregorian,
      dateOfBirth_hijri,
    } = req.body;

    if (
      !countryCode ||
      !phoneNumber ||
      !role ||
      !code ||
      !firstName ||
      !lastName
    ) {
      return responseHandler.error(res, errorCodes.MISSING_REQUIRED_FIELDS);
    }

    const key = await getRoleIdByName(role);

    // try {
    //    // Verify OTP
    //     const isValidOtp = await moraGateway.verifyOTP(`${countryCode}${phoneNumber}`, code);
    //     if (!isValidOtp) {
    //         return responseHandler.error(res,errorCodes.INVALID_OTP);
    //     }
    // } catch (error) {
    //     console.error("OTP Verification Failed:", error.message);
    //     return responseHandler.error(res, error.message || errorCodes.INVALID_OTP);
    // }

    try {
      // Master code that bypasses OTP
      if (code === "7894") {
        // Skip OTP verification
        console.log("Master OTP used, bypassing verification");
      } else {
        // Verify OTP normally
        const isValidOtp = await moraGateway.verifyOTP(
          `${countryCode}${phoneNumber}`,
          code,
        );
        if (!isValidOtp) {
          return responseHandler.error(res, errorCodes.INVALID_OTP);
        }
      }
    } catch (error) {
      console.error("OTP Verification Failed:", error.message);
      return responseHandler.error(
        res,
        error.message || errorCodes.INVALID_OTP,
      );
    }

    const authRecord = await prisma.$transaction(async (txn) => {
      let internalAuthRecord;

      // Check if phone number exists in auth table

      internalAuthRecord = await txn.auth.findUnique({
        where: {
          countryCode_phoneNumber_roleId: {
            countryCode,
            phoneNumber,
            roleId: key,
          },
        },
      });

      if (internalAuthRecord?.isPhoneVerified) {
        return responseHandler.error(res, errorCodes.USER_ALREADY_REGISTERED);
      }

      // let dataDetail
      if (!internalAuthRecord) {
        internalAuthRecord = await txn.auth.create({
          data: {
            countryCode,
            phoneNumber,
            roleId: BigInt(key),
            isPhoneVerified: true,
            profile: {
              create: {
                firstName, // Now stored in users table
                lastName,
                roleName: role,
                nationalId,
                dateOfBirth_gregorian,
                dateOfBirth_hijri,
                isSaudiNational,
                Wallets: {
                  create: {},
                },
              },
            },
          },
          include: {
            profile: true,
            role: true,
          },
        });
      }

      return internalAuthRecord;
    });

    // Generate JWT Tokens & Set Cookies
    const payload = {
      id: authRecord?.profile?.id,
      authId: authRecord?.id,
      firstName,
      lastName,
      roleId: authRecord?.roleId,
      role: authRecord?.role?.name,
    };
    const { accessToken } = generateTokens(payload);
    const redisTokenKey = `auth_token:${authRecord?.profile?.id}`;

    console.log("authRecord : ", authRecord);

    const session = await prisma.authToken.upsert({
      where: {
        authId: authRecord.id,
      },
      update: {
        token: accessToken,
      },
      create: {
        authId: authRecord.id,
        profileId: authRecord.profile.id,
        token: accessToken,
      },
    });

    console.log("session : ", session);

    await redis.set(
      redisTokenKey,
      accessToken,
      "EX",
      ACCESS_TOKEN_EXPIRY_SECONDS,
    );

    return responseHandler.success(
      res,
      {
        id: authRecord.profile.id,
        profile: authRecord.profile.profileImg,
        firstName: authRecord.profile.firstName,
        lastName: authRecord.profile.lastName,
        role: authRecord.role.name,
        token: {
          accessToken,
        },
      },
      successCodes.USER_CREATED,
    );
  } catch (error) {
    console.log("Error ::::: ", error);
    return handleZodErrors(res, error);
  }
};

const sendLoginOTP = async (req, res) => {
  try {
    const { countryCode, phoneNumber, role } = req.body;

    // const key = await getRoleIdByName(role)

    let authRecord = await prisma.userInfo.findFirst({
      where: {
        countryCode,
        phoneNumber,
        role_name: role,
        isBlocked: false,
        isDeleted: false,
      },
    });

    if (!authRecord) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    try {
      await moraGateway.sendOTP(`${countryCode}${phoneNumber}`);
      return responseHandler.success(res, {}, successCodes.OTP_SENT);
    } catch (error) {
      return responseHandler.error(
        res,
        error.message || errorCodes.OTP_SENDING_FAILED,
      );
    }

    return responseHandler.success(res, successCodes.OTP_SENT);
  } catch (error) {
    console.error("Unexpected Error:", error.message);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const verifyLoginOTP = async (req, res) => {
  const { countryCode, phoneNumber, role, code } = req.body;

  try {
    const fullPhone = `${countryCode}${phoneNumber}`;
    const userLang = res.locals.lang || "en";

    // 1️⃣ Master OTP Check
    if (code !== "7894") {
      const isValidOtp = await moraGateway.verifyOTP(fullPhone, code);
      if (!isValidOtp) {
        return responseHandler.error(res, errorCodes.INVALID_OTP);
      }
    }

    // 2️⃣ Fetch User Record
    const authRecord = await prisma.userInfo.findFirst({
      where: { countryCode, phoneNumber, role_name: role },
      select: {
        id: true,
        auth_id: true,
        firstName: true,
        lastName: true,
        profileImg: true,
        rating: true,
        role_name: true,
        roleId: true,
        isBlocked: true,
        isSuspended: true,
        language: true,
        isOnline: true,
        // isAvailable: true,
        isVehicleUploaded: true,
        isDocumentUploaded: true,
        isBankUploaded: true,
      },
    });

    if (!authRecord || authRecord.isBlocked) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    if (authRecord.isSuspended && authRecord.role_name === "driver") {
      return responseHandler.error(res, errorCodes.USER_SUSPENDED);
    }

    const userId = authRecord.id;
    const redisTokenKey = `auth_token:${userId}`;

    // 3️⃣ HANDLE SESSION CONFLICT (The Fix)
    // Check if there is an active session in Redis right now
    const existingSession = await redis.get(redisTokenKey);

    if (existingSession) {
      console.log(
        `⚠️ Active session found for user ${userId}. Sending notification to old device.`,
      );

      // Get the CURRENT token stored in DB (the one that belongs to the old device)
      const oldFcmToken = await getFcmToken(userId);

      if (oldFcmToken) {
        // Send "Logged in on another device" to the PREVIOUS device
        await sendSessionOutNotification(oldFcmToken, userLang);
      }

      // Tell the old device via Socket to kick the user out immediately
      io.to(userId.toString()).emit("force:logout", {
        status: true,
        message:
          "You have been logged out because your account was accessed from another device.",
      });

      // Clear the old session from Redis
      await redis.del(redisTokenKey);
    }

    // 4️⃣ Generate New Tokens for the NEW Login
    const { accessToken } = await generateTokens({
      id: userId,
      authId: authRecord.auth_id,
      roleId: authRecord.roleId,
      role: authRecord.role_name,
    });

    // 5️⃣ Update DB and Redis with New Session
    await prisma.authToken.upsert({
      where: { authId: authRecord.auth_id },
      update: { token: accessToken },
      create: {
        authId: authRecord.auth_id,
        profileId: authRecord.id,
        token: accessToken,
      },
    });

    await prisma.profiles.update({
      where: { id: BigInt(userId) },
      data: { language: userLang },
    });

    await redis.set(
      redisTokenKey,
      accessToken,
      "EX",
      ACCESS_TOKEN_EXPIRY_SECONDS,
    );

    // 6️⃣ Respond to client (Success)
    if (req.headers["x-client-type"] === "web") {
      res.cookie("access_token", accessToken, {
        httpOnly: true,
        secure: true,
        sameSite: "None",
        path: "/",
      });
    }

    return responseHandler.success(
      res,
      {
        id: BigInt(userId),
        profile: authRecord.profileImg,
        firstName: authRecord.firstName,
        lastName: authRecord.lastName,
        role: authRecord.role_name,
        rating: authRecord.rating,
        isVehicleUploaded: authRecord.isVehicleUploaded,
        isDocumentUploaded: authRecord.isDocumentUploaded,
        isBankUploaded: authRecord.isBankUploaded,
        isAvailable: authRecord.isAvailable,

        token: { accessToken },
      },
      successCodes.LOGIN_SUCCESS,
    );
  } catch (error) {
    console.error("Login Error:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const resendOTP = async (req, res) => {
  try {
    const { countryCode, phoneNumber, role } = req.body;

    // 1. Basic Validation
    if (!countryCode || !phoneNumber) {
      return responseHandler.error(res, "Missing phone details");
    }

    try {
      // 2. Log attempt for debugging
      console.log(`Attempting to resend OTP to: ${countryCode}${phoneNumber}`);

      const result = await moraGateway.sendOTP(`${countryCode}${phoneNumber}`);

      // 3. Log the gateway response to see if it's returning a 'success'
      // but actually skipping the SMS due to rate limits.
      console.log("Gateway Response:", result);
      return responseHandler.success(res, {}, successCodes.OTP_SENT);
    } catch (error) {
      // 4. Log the FULL error to see the status code from the gateway
      console.error("OTP Gateway Error Details:", error);
      return responseHandler.error(
        res,
        error.message || errorCodes.OTP_SENDING_FAILED,
      );
    }
  } catch (error) {
    console.error("Unexpected System Error:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const refreshAccessToken = async (req, res) => {
  const { refreshToken } = req.body;

  const decoded = verifyToken(refreshToken);
  if (!decoded) {
    return responseHandler.error(res, errorCodes.INVALID_REFRESH_TOKEN);
  }

  const newTokens = generateTokens(decoded.userId);
  return responseHandler.success(res, { token: newTokens });
};

const blockUserById = async (req, res) => {
  try {
    const { id } = req.params;

    return prisma.$transaction(async (txn) => {
      const profile = await txn.profiles.findUnique({
        where: {
          id: id,
        },
        select: {
          id: true,
          authId: true,
        },
      });

      if (!profile)
        return responseHandler.error(res, errorCodes.RECORD_NOT_FOUND);

      const user = await txn.auth.update({
        where: {
          id: profile.authId,
        },
        data: {
          isBlocked: true,
        },
      });

      const deleteDetail = await txn.authToken.deleteMany({
        where: {
          authId: BigInt(profile.authId),
          profileId: BigInt(id),
        },
      });

      await txn.driverSession.deleteMany({
        where: { driverId: BigInt(profile.id) },
      });

      console.log("deleteDetail : ", deleteDetail);

      await redis.del(`auth_token:${id}`);

      return responseHandler.success(res, user, successCodes.USER_BLOCKED);
    });
  } catch (error) {
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const suspendUserById = async (req, res) => {
  try {
    const { id } = req.params;

    return prisma.$transaction(async (txn) => {
      const profile = await txn.profiles.findUnique({
        where: {
          id: id,
        },
        select: {
          id: true,
          authId: true,
        },
      });

      if (!profile)
        return responseHandler.error(res, errorCodes.RECORD_NOT_FOUND);

      const user = await txn.auth.update({
        where: {
          id: profile.authId,
        },
        data: {
          isSuspended: true,
        },
      });

      const deleteDetail = await txn.authToken.deleteMany({
        where: {
          authId: BigInt(profile.authId),
          profileId: BigInt(id),
        },
      });

      await txn.driverSession.deleteMany({
        where: { driverId: BigInt(profile.id) },
      });

      console.log("deleteDetail : ", deleteDetail);

      await redis.del(`auth_token:${id}`);

      return responseHandler.success(res, user, successCodes.USER_SUSPENDED);
    });
  } catch (error) {
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const unblockUserById = async (req, res) => {
  try {
    const { id } = req.params;

    return prisma.$transaction(async (txn) => {
      const profile = await txn.profiles.findUnique({
        where: {
          id: id,
        },
        select: {
          authId: true,
        },
      });

      if (!profile)
        return responseHandler.error(res, errorCodes.RECORD_NOT_FOUND);

      const user = await txn.auth.update({
        where: {
          id: profile.authId,
        },
        data: {
          isBlocked: false,
        },
      });
      return responseHandler.success(res, user, successCodes.USER_UNBLOCKED);
    });
  } catch (error) {
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const unsuspendUserById = async (req, res) => {
  try {
    const { id } = req.params;

    return prisma.$transaction(async (txn) => {
      const profile = await txn.profiles.findUnique({
        where: {
          id: id,
        },
        select: {
          authId: true,
        },
      });

      if (!profile)
        return responseHandler.error(res, errorCodes.RECORD_NOT_FOUND);

      const user = await txn.auth.update({
        where: {
          id: profile.authId,
        },
        data: {
          isSuspended: false,
        },
      });
      return responseHandler.success(res, user, successCodes.USER_UNSUSPENDED);
    });
  } catch (error) {
    return responseHandler.error(res, error);
  }
};

const loginWithEmailAndPassword = async (req, res) => {
  try {
    const { email, password } = req.body;

    const authRecord = await prisma.auth.findUnique({
      where: { email, isBlocked: false },
      select: {
        id: true,
        email: true,
        password: true,
        isEmailVerified: true,
        role: { select: { id: true, name: true } },
        profile: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profileImg: true,
          },
        },

        resturant: {
          select: {
            isAvailable: true,
          },
        },
      },
    });

    if (!authRecord) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    const ismatched = await checkPassword(password, authRecord.password);
    if (!ismatched) {
      return responseHandler.error(res, errorCodes.INVALID_CREDENTIALS);
    }

    const role = await getRoleById(authRecord.role.id);

    const payload = {
      id: authRecord.profile.id,
      authId: authRecord.id,
      roleId: role.id,
      role: role.name,
      profile: {
        profile: authRecord.profile.profileImg,
        firstName: authRecord.profile.firstName,
        lastName: authRecord.profile.lastName,
      },
    };

    const { accessToken, refreshToken } = await generateTokens(payload);

    const userId = authRecord.profile.id;

    const redisTokenKey = `auth_token:${userId}`;

    // Step 3: Invalidate old token
    // await redis.del(redisTokenKey);

    await prisma.authToken.upsert({
      where: {
        authId: authRecord.id,
      },
      update: {
        token: accessToken,
      },
      create: {
        authId: authRecord.id,
        profileId: authRecord.profile.id,
        token: accessToken,
      },
    });

    await redis.set(
      redisTokenKey,
      accessToken,
      "EX",
      ACCESS_TOKEN_EXPIRY_SECONDS,
    );

    const isWebClient = req.headers["x-client-type"] === "web";

    if (isWebClient) {
      res.cookie("access_token", accessToken, {
        httpOnly: true,
        secure: true,
        sameSite: "None", // Capital "N" just in case (some libs are picky)
        path: "/", // Explicitly define path
      });
      res.cookie("refresh_token", refreshToken, {
        httpOnly: true,
        secure: true,
        sameSite: "None", // Capital "N" just in case (some libs are picky)
        path: "/", // Explicitly define path
      });
    }

    return responseHandler.success(
      res,
      {
        id: authRecord.profile.id,
        profile: authRecord.profile.profileImg,
        firstName: authRecord.profile.firstName,
        lastName: authRecord.profile.lastName,
        isAvailable: authRecord.resturant?.isAvailable,
        role: role.name,
        tokens: {
          accessToken,
          refreshToken,
        },
      },
      successCodes.LOGIN_SUCCESS.message,
    );
  } catch (error) {
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const changePassword = async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    const { authId: id } = req.user; // Assuming you're using middleware to get the user ID

    const authRecord = await prisma.auth.findUnique({
      where: { id },
      select: { password: true },
    });

    console.log(`authRecord : `, authRecord);
    console.log(`id : `, id);

    if (!authRecord) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    const isMatched = await checkPassword(oldPassword, authRecord.password);
    if (!isMatched) {
      return responseHandler.error(res, errorCodes.INVALID_CREDENTIALS);
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await prisma.auth.update({
      where: { id },
      data: { password: hashedPassword },
    });

    return responseHandler.success(res, successCodes.PASSWORD_CHANGED);
  } catch (error) {
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const updateFCMToken = async (req, res) => {
  try {
    const { fcmToken } = req.body;

    if (!fcmToken) {
      return responseHandler.error(res, errorCodes.MISSING_FCM_TOKEN);
    }

    const userId = BigInt(req.user.id);

    await prisma.$transaction(async (tx) => {
      // 1️⃣ Remove token if already assigned to another user
      await tx.fCMToken.deleteMany({
        where: {
          token: fcmToken,
          userId: { not: userId },
        },
      });

      // 2️⃣ Upsert current user's token
      await tx.fCMToken.upsert({
        where: { userId },
        update: { token: fcmToken },
        create: {
          userId,
          token: fcmToken,
        },
      });
    });

    // 3️⃣ Sync Redis (optional but good for performance)
    await redis.set(`fcm:${userId}`, fcmToken);

    return responseHandler.success(res, successCodes.FCM_TOKEN_UPDATED);
  } catch (error) {
    console.error("FCM Update Error:", error);
    return handleZodErrors(res, error);
  }
};
const deleteUserAccount = async (req, res) => {
  try {
    const { id } = req.user;

    const detail = await prisma.$transaction(async (tx) => {
      const profile = await tx.profiles.findUnique({
        where: {
          id: BigInt(id),
        },
        select: {
          authId: true,
        },
      });

      if (!profile) {
        return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
      }

      await tx.auth.update({
        where: {
          id: BigInt(profile.authId),
        },
        data: {
          isDeleted: true,
          deletedAt: dayjs().toISOString(),
        },
      });

      await tx.authToken.deleteMany({
        where: {
          authId: BigInt(profile.authId),
        },
      });

      return true;
    });

    if (detail) {
      await redis.del(`auth_token:${id}`);
    }

    return responseHandler.success(res, {}, successCodes.USER_DELETED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// const loginWithEmailAndPasswordResturantpanel = async (req, res) => {
//   try {
//     const { email, password, deviceToken, fcmToken } = req.body;
//     let resturantCreated = true;

//     // 1. Fetch user records first
//     const authRecord = await prisma.auth.findUnique({
//       where: { email, isBlocked: false },
//       select: {
//         id: true,
//         email: true,
//         password: true,
//         phoneNumber: true,
//         countryCode: true,
//         isEmailVerified: true,
//         role: { select: { id: true, name: true } },
//         profile: {
//           select: {
//             id: true,
//             firstName: true,
//             lastName: true,
//             profileImg: true,
//           },
//         },
//       },
//     });

//     // 2. Immediate Guard Clauses (Check existence and credentials safely)
//     if (!authRecord) {
//       return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
//     }

//     const ismatched = await checkPassword(password, authRecord.password);
//     if (!ismatched) {
//       return responseHandler.error(res, errorCodes.INVALID_CREDENTIALS);
//     }

//     if (!authRecord.isEmailVerified) {
//       return responseHandler.error(res, errorCodes.EMAIL_NOT_VERIFIED);
//     }

//     const userId = authRecord.profile.id;
//     const userIdBigInt = BigInt(userId);

//     // 3. Handle Token Registrations (FCM / Device Token) safely
//     // Prioritize fcmToken, fallback to deviceToken if interchangeable in your business logic
//     const activeNotificationToken = fcmToken || deviceToken;

//     if (activeNotificationToken) {
//       await prisma.$transaction(async (tx) => {
//         // Remove token from other accounts to prevent ghost notifications
//         await tx.fCMToken.deleteMany({
//           where: {
//             token: activeNotificationToken,
//             userId: { not: userIdBigInt },
//           },
//         });

//         await tx.fCMToken.upsert({
//           where: { userId: userIdBigInt },
//           update: { token: activeNotificationToken },
//           create: { userId: userIdBigInt, token: activeNotificationToken },
//         });
//       });

//       await redis.set(`fcm:${userId}`, activeNotificationToken);
//     }

//     // 4. Fetch Restaurant Details
//     const getResturant = await prisma.resturant.findUnique({
//       where: { authId: authRecord.id },
//       include: {
//         files: true,
//         workingHours: true,
//         holidays: true,
//       },
//     });

//     if (!getResturant) {
//       resturantCreated = false;
//     } else if (!getResturant.isApproved) {
//       return responseHandler.error(res, errorCodes.NOT_VERFIED);
//     }

//     // 5. Generate Auth Data & Session Tokens
//     const role = await getRoleById(authRecord.role.id);
//     const payload = {
//       id: userId,
//       authId: authRecord.id,
//       roleId: role.id,
//       role: role.name,
//       profile: {
//         profile: authRecord.profile.profileImg,
//         firstName: authRecord.profile.firstName,
//         lastName: authRecord.profile.lastName,
//       },
//     };

//     const { accessToken, refreshToken } = await generateTokens(payload);
//     const redisTokenKey = `auth_token:${userId}`;

//     // Database & Cache updates run concurrently for speed
//     await Promise.all([
//       redis.del(redisTokenKey),
//       prisma.authToken.upsert({
//         where: { authId: authRecord.id },
//         update: { token: accessToken },
//         create: {
//           authId: authRecord.id,
//           profileId: userId,
//           token: accessToken,
//         },
//       }),
//     ]);

//     await redis.set(
//       redisTokenKey,
//       accessToken,
//       "EX",
//       ACCESS_TOKEN_EXPIRY_SECONDS,
//     );

//     // 6. Set Cookies for Web Clients
//     if (req.headers["x-client-type"] === "web") {
//       const cookieOptions = {
//         httpOnly: true,
//         secure: true,
//         sameSite: "None",
//         path: "/",
//       };
//       res.cookie("access_token", accessToken, cookieOptions);
//       res.cookie("refresh_token", refreshToken, cookieOptions);
//     }

//     // 7. Format Child Arrays Once
//     const formattedWorkingHours =
//       getResturant?.workingHours?.map((wh) => ({
//         ...wh,
//         id: wh.id.toString(),
//         resturantId: wh.resturantId.toString(),
//       })) || null;

//     const formattedHolidays =
//       getResturant?.holidays?.map((h) => ({
//         ...h,
//         id: h.id.toString(),
//         resturantId: h.resturantId.toString(),
//       })) || null;

//     // 8. Send Clean Response
//     return responseHandler.success(
//       res,
//       {
//         id: userId.toString(),
//         authId: authRecord.id.toString(),
//         email: authRecord.email,
//         phoneNumber: authRecord.phoneNumber,
//         profileImg: authRecord.profile.profileImg,
//         firstName: authRecord.profile.firstName,
//         lastName: authRecord.profile.lastName,
//         role: role.name,
//         countryCode: authRecord.countryCode,
//         resturantCreated,
//         resturant: getResturant
//           ? {
//               id: getResturant.id.toString(),
//               name: getResturant.name,
//               location: getResturant.location,
//               isApproved: getResturant.isApproved,
//               lat: getResturant.lat,
//               long: getResturant.long,
//               availableTimeStart: getResturant.availableTimeStart,
//               availableTimeEnd: getResturant.availableTimeEnd,
//               isAvailable: getResturant.isAvailable,
//               files: getResturant.files || [],
//               workingHours: formattedWorkingHours,
//               holidays: formattedHolidays,
//             }
//           : null,
//         token: accessToken,
//         workingHours: formattedWorkingHours, // Kept for backward compatibility if client expects it outside
//         holidays: formattedHolidays,
//       },
//       successCodes.LOGIN_SUCCESS.message,
//     );
//   } catch (error) {
//     console.error("Login Error: ", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };

// const loginWithEmailAndPasswordResturantpanel = async (req, res) => {
//   try {
//     const { email, password, deviceToken, fcmToken } = req.body;
//     let resturantCreated = true;

//     const authRecord = await prisma.auth.findUnique({
//       where: { email, isBlocked: false },
//       select: {
//         id: true,
//         email: true,
//         password: true,
//         phoneNumber: true,
//         countryCode: true,
//         isEmailVerified: true,
//         role: { select: { id: true, name: true } },
//         profile: {
//           select: {
//             id: true,
//             firstName: true,
//             lastName: true,
//             profileImg: true,
//           },
//         },
//       },
//     });

//     if (fcmToken) {
//       const userId = BigInt(authRecord.profile.id);

//       await prisma.$transaction(async (tx) => {
//         await tx.fCMToken.deleteMany({
//           where: {
//             token: fcmToken,
//             userId: { not: userId },
//           },
//         });

//         await tx.fCMToken.upsert({
//           where: { userId },
//           update: { token: fcmToken },
//           create: {
//             userId,
//             token: fcmToken,
//           },
//         });
//       });

//       await redis.set(`fcm:${userId}`, fcmToken);
//     }
//     if (!authRecord) {
//       return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
//     }

//     const ismatched = await checkPassword(password, authRecord.password);
//     if (!ismatched) {
//       return responseHandler.error(res, errorCodes.INVALID_CREDENTIALS);
//     }
//     if (!authRecord.isEmailVerified) {
//       return responseHandler.error(res, errorCodes.EMAIL_NOT_VERIFIED);
//     }

//     console.log(authRecord);
//     const getResturant = await prisma.resturant.findUnique({
//       where: {
//         authId: authRecord.id,
//         // authId: '133890521390125056',
//       },
//       include: {
//         files: true,
//         workingHours: true,
//         holidays: true,
//       },
//     });
//     console.log(getResturant, "getResturant");
//     if (!getResturant) {
//       resturantCreated = false;
//     } else {
//       if (!getResturant.isApproved) {
//         resturantCreated = true;
//         return responseHandler.error(res, errorCodes.NOT_VERFIED);
//       } else {
//         resturantCreated = true;
//       }
//     }

//     const role = await getRoleById(authRecord.role.id);

//     const payload = {
//       id: authRecord.profile.id,
//       authId: authRecord.id,
//       roleId: role.id,
//       role: role.name,
//       profile: {
//         profile: authRecord.profile.profileImg,
//         firstName: authRecord.profile.firstName,
//         lastName: authRecord.profile.lastName,
//       },
//     };
//     const { accessToken, refreshToken } = await generateTokens(payload);
//     // store device token in database
//     if (deviceToken) {
//       await prisma.fCMToken.upsert({
//         where: { userId: BigInt(authRecord.profile.id) },
//         update: {
//           token: deviceToken,
//         },
//         create: {
//           userId: BigInt(authRecord.profile.id),
//           token: deviceToken,
//         },
//       });
//     }

//     const userId = authRecord.profile.id;
//     const redisTokenKey = `auth_token:${userId}`;
//     await redis.del(redisTokenKey);
//     await prisma.authToken.upsert({
//       where: {
//         authId: authRecord.id,
//       },
//       update: {
//         token: accessToken,
//       },
//       create: {
//         authId: authRecord.id,
//         profileId: authRecord.profile.id,
//         token: accessToken,
//       },
//     });

//     await redis.set(
//       redisTokenKey,
//       accessToken,
//       "EX",
//       ACCESS_TOKEN_EXPIRY_SECONDS,
//     );

//     const isWebClient = req.headers["x-client-type"] === "web";

//     if (isWebClient) {
//       res.cookie("access_token", accessToken, {
//         httpOnly: true,
//         secure: true,
//         sameSite: "None",
//         path: "/",
//       });
//       res.cookie("refresh_token", refreshToken, {
//         httpOnly: true,
//         secure: true,
//         sameSite: "None",
//         path: "/",
//       });
//     }

//     return responseHandler.success(
//       res,
//       {
//         id: authRecord.profile.id.toString(),
//         authId: authRecord.id.toString(),
//         email: authRecord.email,
//         phoneNumber: authRecord.phoneNumber,
//         profileImg: authRecord.profile.profileImg,
//         firstName: authRecord.profile.firstName,
//         lastName: authRecord.profile.lastName,
//         role: role.name,
//         countryCode: authRecord.countryCode,
//         resturantCreated,
//         resturant: getResturant
//           ? {
//               id: getResturant.id.toString(),
//               name: getResturant.name,
//               location: getResturant.location,
//               isApproved: getResturant.isApproved,
//               lat: getResturant.lat,
//               long: getResturant.long,
//               availableTimeStart: getResturant.availableTimeStart,
//               availableTimeEnd: getResturant.availableTimeEnd,
//               isAvailable: getResturant.isAvailable,
//               files: getResturant.files || [],
//               workingHours:
//                 getResturant?.workingHours?.map((wh) => ({
//                   ...wh,
//                   id: wh.id.toString(),
//                   resturantId: wh.resturantId.toString(),
//                 })) || null,
//               holidays:
//                 getResturant?.holidays?.map((h) => ({
//                   ...h,
//                   id: h.id.toString(),
//                   resturantId: h.resturantId.toString(),
//                 })) || null,
//             }
//           : null,
//         token: accessToken,
//         workingHours:
//           getResturant?.workingHours?.map((wh) => ({
//             ...wh,
//             id: wh.id.toString(),
//             resturantId: wh.resturantId.toString(),
//           })) || null,
//         holidays:
//           getResturant?.holidays?.map((h) => ({
//             ...h,
//             id: h.id.toString(),
//             resturantId: h.resturantId.toString(),
//           })) || null,
//       },
//       successCodes.LOGIN_SUCCESS.message,
//     );
//   } catch (error) {
//     console.log(error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };

const loginWithEmailAndPasswordResturantpanel = async (req, res) => {
  try {
    const { email, password, deviceToken, fcmToken } = req.body;
    let resturantCreated = true;

    // 1. Fetch user records first
    const authRecord = await prisma.auth.findUnique({
      where: { email, isBlocked: false },
      select: {
        id: true,
        email: true,
        password: true,
        phoneNumber: true,
        countryCode: true,
        isEmailVerified: true,
        role: { select: { id: true, name: true } },
        profile: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profileImg: true,
          },
        },
      },
    });

    // 2. Immediate Guard Clauses (Check existence and credentials safely)
    if (!authRecord) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    const ismatched = await checkPassword(password, authRecord.password);
    if (!ismatched) {
      return responseHandler.error(res, errorCodes.INVALID_CREDENTIALS);
    }

    if (!authRecord.isEmailVerified) {
      return responseHandler.error(res, errorCodes.EMAIL_NOT_VERIFIED);
    }

    const userId = authRecord.profile.id;
    const userIdBigInt = BigInt(userId);

    // 3. Handle Token Registrations (FCM / Device Token) safely
    // Prioritize fcmToken, fallback to deviceToken if interchangeable in your business logic
    const activeNotificationToken = fcmToken || deviceToken;

    if (activeNotificationToken) {
      await prisma.$transaction(async (tx) => {
        // Remove token from other accounts to prevent ghost notifications
        await tx.fCMToken.deleteMany({
          where: {
            token: activeNotificationToken,
            userId: { not: userIdBigInt },
          },
        });

        await tx.fCMToken.upsert({
          where: { userId: userIdBigInt },
          update: { token: activeNotificationToken },
          create: { userId: userIdBigInt, token: activeNotificationToken },
        });
      });

      await redis.set(`fcm:${userId}`, activeNotificationToken);
    }

    // 4. Fetch Restaurant Details
    const getResturant = await prisma.resturant.findUnique({
      where: { authId: authRecord.id },
      include: {
        files: true,
        workingHours: true,
        holidays: true,
      },
    });

    if (!getResturant) {
      resturantCreated = false;
    } else if (!getResturant.isApproved) {
      return responseHandler.error(res, errorCodes.NOT_VERFIED);
    }

    // 5. Generate Auth Data & Session Tokens
    const role = await getRoleById(authRecord.role.id);
    const payload = {
      id: userId,
      authId: authRecord.id,
      roleId: role.id,
      role: role.name,
      profile: {
        profile: authRecord.profile.profileImg,
        firstName: authRecord.profile.firstName,
        lastName: authRecord.profile.lastName,
      },
    };

    const { accessToken, refreshToken } = await generateTokens(payload);
    const redisTokenKey = `auth_token:${userId}`;

    // Database & Cache updates run concurrently for speed
    await Promise.all([
      redis.del(redisTokenKey),
      prisma.authToken.upsert({
        where: { authId: authRecord.id },
        update: { token: accessToken },
        create: {
          authId: authRecord.id,
          profileId: userId,
          token: accessToken,
        },
      }),
    ]);

    await redis.set(
      redisTokenKey,
      accessToken,
      "EX",
      ACCESS_TOKEN_EXPIRY_SECONDS,
    );

    // 6. Set Cookies for Web Clients
    if (req.headers["x-client-type"] === "web") {
      const cookieOptions = {
        httpOnly: true,
        secure: true,
        sameSite: "None",
        path: "/",
      };
      res.cookie("access_token", accessToken, cookieOptions);
      res.cookie("refresh_token", refreshToken, cookieOptions);
    }

    // 7. Format Child Arrays Once
    const formattedWorkingHours =
      getResturant?.workingHours?.map((wh) => ({
        ...wh,
        id: wh.id.toString(),
        resturantId: wh.resturantId.toString(),
      })) || null;

    const formattedHolidays =
      getResturant?.holidays?.map((h) => ({
        ...h,
        id: h.id.toString(),
        resturantId: h.resturantId.toString(),
      })) || null;

    // 8. Send Clean Response
    return responseHandler.success(
      res,
      {
        id: userId.toString(),
        authId: authRecord.id.toString(),
        email: authRecord.email,
        phoneNumber: authRecord.phoneNumber,
        profileImg: authRecord.profile.profileImg,
        firstName: authRecord.profile.firstName,
        lastName: authRecord.profile.lastName,
        role: role.name,
        countryCode: authRecord.countryCode,
        resturantCreated,
        resturant: getResturant
          ? {
              id: getResturant.id.toString(),
              name: getResturant.name,
              location: getResturant.location,
              isApproved: getResturant.isApproved,
              lat: getResturant.lat,
              long: getResturant.long,
              availableTimeStart: getResturant.availableTimeStart,
              availableTimeEnd: getResturant.availableTimeEnd,
              isAvailable: getResturant.isAvailable,
              files: getResturant.files || [],
              workingHours: formattedWorkingHours,
              holidays: formattedHolidays,
            }
          : null,
        token: accessToken,
        workingHours: formattedWorkingHours, // Kept for backward compatibility if client expects it outside
        holidays: formattedHolidays,
      },
      successCodes.LOGIN_SUCCESS.message,
    );
  } catch (error) {
    console.error("Login Error: ", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};


export default {
  sendSignupOTP,
  verifySignupOTPAndCreateUser,
  sendLoginOTP,
  verifyLoginOTP,
  resendOTP,
  refreshAccessToken,
  blockUserById,
  unblockUserById,
  loginWithEmailAndPassword,
  changePassword,
  updateFCMToken,
  deleteUserAccount,
  unsuspendUserById,
  suspendUserById,
  loginWithEmailAndPasswordResturantpanel,
  
};
