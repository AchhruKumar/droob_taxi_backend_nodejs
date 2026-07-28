import errorCodes from "#utils/errorCodes.js";
import successCodes from "#utils/successCodes.js";
import responseHandler from "#utils/responseHandler.js";
import prisma from "../../database/db.js";
import handleZodErrors from "#utils/errorHandler.js";
import { sendEmail } from "#utils/emailServer.js";
import {
  sendNotificationWithTopic,
  sendPushNotification,
  sendPushToTokens,
  subscribeToTopic,
} from "#utils/firebaseFunction.js";
import { dayjs } from "#utils/dayjs.js";
import moraGateway from "#utils/moraGateway.js";
import { addMarketingJob } from "../../queues/index.js";

// Create a Saved Address

// const sendMarketingNotification = async (req, res) => {
//   try {
//     /**
//      * Expected Body Format:
//      * type: "push_notification" | "email" | "sms"
//      * sendTo: "everyone" | "users" | "drivers" | "all_users" | "all_drivers"
//      * dataList?: [..]       // emails or phone numbers or tokens depending on type
//      * translations: as you are sending
//      */

//     const { sendTo, type, tokens = [], translationsData, dataList = [] } = req.body;

//     // Save marketing record
//     const marketRecord = await prisma.marketing.create({
//       data: {
//         type,
//         sendTo,
//         translations: { create: translationsData },
//       },
//       include: { translations: true },
//     });

//     const translations = marketRecord.translations

//     switch (sendTo) {

//       case "everyone":

//         if (type === "push_notification") {
//           await addMarketingJob("send-topic", {
//             topic: "promotionNotification",
//             translations,
//           });
//         }
//         break;

//       case "users":

//         if (type === "push_notification") {
//           await addMarketingJob("send-push", { tokens: dataList, translations });
//         }

//         else if (type === "email") {
//           await addMarketingJob("send-email", {
//             to: dataList,
//             subject: translations[0].subject,
//             text: translations[0].message,
//           });
//         }

//         else if (type === "sms") {
//           await addMarketingJob("send-sms", {
//             phoneNumbers: dataList,
//             message: translations[0].message,
//           });
//         }
//         break;

//       case "drivers":

//         if (type === "push_notification") {
//           await addMarketingJob("send-push", { tokens: dataList, translations });
//         }

//         else if (type === "email") {
//           await addMarketingJob("send-email", {
//             to: dataList,
//             subject: translations[0].subject,
//             text: translations[0].message,
//           });
//         }

//         else if (type === "sms") {
//           await addMarketingJob("send-sms", {
//             phoneNumbers: dataList,
//             message: translations[0].message,
//           });
//         }
//         break;

//       case "all_users":

//         if (type === "push_notification") {
//           await addMarketingJob("send-topic", {
//             topic: "notify_users",
//             translations,
//           });
//         }

//         else if (type === "email") {
//           await addMarketingJob("send-email", {
//             to: dataList,
//             subject: translations[0].subject,
//             text: translations[0].message,
//           });
//         }

//         else if (type === "sms") {
//           await addMarketingJob("send-sms", {
//             phoneNumbers: dataList,
//             message: translations[0].message,
//           });
//         }
//         break;

//       case "all_drivers":

//         if (type === "push_notification") {
//           await addMarketingJob("send-topic", {
//             topic: "notify_drivers",
//             translations,
//           });
//         }

//         else if (type === "email") {
//           await addMarketingJob("send-email", {
//             to: dataList,
//             subject: translations[0].subject,
//             text: translations[0].message,
//           });
//         }

//         else if (type === "sms") {
//           await addMarketingJob("send-sms", {
//             phoneNumbers: dataList,
//             message: translations[0].message,
//           });
//         }
//         break;

//       default:
//         throw new Error("Invalid sendTo value");
//     }

//     return res.json({
//       success: true,
//       message: "Marketing notification sent successfully",
//     });

//   } catch (error) {
//     console.error("Marketing Notification Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

const sendMarketingEmailsAndNotification = async (req, res) => {
  try {
    const { sendTo, type, translationsData, dataList = [] } = req.body;

    console.log("translationsData", translationsData);

    // 1. Create marketing record
    const marketRecord = await prisma.marketing.create({
      data: {
        type,
        sendTo,
        translations: { create: translationsData },
      },
      include: { translations: true },
    });

    const translations = marketRecord.translations;

    console.log("translations_marketRecord", translations);

    let userIds = [];

    // Helper to get role condition
    const getRoleFilter = () => {
      if (sendTo === "drivers" || sendTo === "all_drivers") return "driver";
      if (sendTo === "users" || sendTo === "all_users") return "user";
      return null;
    };

    const roleFilter = getRoleFilter();

    // 2. HANDLE SEND LOGIC
    switch (sendTo) {
      /**
       * -----------------------------------
       * CASE: EVERYONE
       * -----------------------------------
       */
      case "everyone":
        if (type === "push_notification") {
          await addMarketingJob("send-topic", {
            topic: "notify_all",
            // topic: "notify_all_test",
            translations,
          });
        } else {
          await addMarketingJob("bulk-notification", {
            sendTo,
            type,
            translations,
          });
        }
        break;

      /**
       * -----------------------------------
       * CASE: SELECTED USERS / DRIVERS
       * -----------------------------------
       */
      case "users":
      case "drivers":
        await handleSelected(type, dataList, roleFilter, translations);

        if (type === "push_notification") {
          const tokens = await prisma.fCMToken.findMany({
            where: {
              token: { in: dataList },
              user: { roleName: roleFilter },
            },
            select: { userId: true },
          });

          userIds = tokens.map((t) => t.userId);
        }

        if (type === "email" || type === "sms") {
          const whereCondition =
            type === "email"
              ? { email: { in: dataList } }
              : { phoneNumber: { in: dataList } };

          const auths = await prisma.auth.findMany({
            where: {
              ...whereCondition,
              isDeleted: false,
              profile: { roleName: roleFilter },
            },
            select: {
              profile: { select: { id: true } },
            },
          });

          userIds = auths.filter((a) => a.profile).map((a) => a.profile.id);
        }

        break;

      /**
       * -----------------------------------
       * CASE: ALL USERS / ALL DRIVERS
       * -----------------------------------
       */
      case "all_users":
      case "all_drivers":
        // SEND
        if (type === "push_notification") {
          await addMarketingJob("send-topic", {
            topic: sendTo === "all_users" ? "notify_users" : "notify_drivers",
            // topic: sendTo === "all_users" ? "notify_users_test" : "notify_drivers_test",
            translations,
          });
        } else {
          await addMarketingJob("bulk-notification", {
            sendTo,
            type,
            translations,
          });
        }

        // OPTIONAL: STORE ANALYTICS FOR ALL USERS/DRIVERS
        const allUsers = await prisma.profiles.findMany({
          where: { roleName: roleFilter },
          select: { id: true },
        });

        userIds = allUsers.map((u) => u.id);

        break;

      default:
        throw new Error("Invalid sendTo value");
    }

    /**
     * -----------------------------------
     * 3. SAVE ANALYTICS (COMMON)
     * -----------------------------------
     */
    userIds = [...new Set(userIds)];

    if (userIds.length > 0) {
      await prisma.marketingAnalytics.createMany({
        data: userIds.map((uid) => ({
          marketingId: marketRecord.id,
          userId: uid,
          isRead: false,
        })),
        skipDuplicates: true,
      });
    }

    return res.json({
      success: true,
      message: "Marketing notification scheduled successfully",
    });
  } catch (error) {
    console.error("Marketing Notification Error:", error);
    return handleZodErrors(res, error);
  }
};

const handleSelected = async (type, dataList, roleFilter, translations) => {
  if (type === "push_notification") {
    const fcmEntries = await prisma.fCMToken.findMany({
      where: {
        token: { in: dataList },
        user: { roleName: roleFilter },
      },
      select: {
        token: true,
        user: {
          select: {
            language: true,
            id: true,
          },
        },
      },
    });

    // 1. Group tokens by language
    const languageGroups = fcmEntries.reduce((acc, entry) => {
      const lang = entry.user?.language || "en";
      if (!acc[lang]) acc[lang] = [];
      acc[lang].push(entry.token);
      return acc;
    }, {});

    // 2. Queue jobs for each language group
    for (const [lang, tokens] of Object.entries(languageGroups)) {
      // Find the translation matching THIS specific group's language
      const selectedTranslation = translations.find(
        (t) => t.languageCode === lang
      );

      await addMarketingJob("send-push", {
        tokens,
        language: lang,
        // Send the specific translation or fallback to English if missing
        translations: selectedTranslation 
          ? [selectedTranslation] 
          : translations.filter(t => t.languageCode === 'en'),
      });
    }

    // REMOVED the extra addMarketingJob call from here to prevent duplicates

  } else if (type === "email") {
    await addMarketingJob("send-email", {
      to: dataList,
      subject: translations[0].subject,
      text: translations[0].message,
    });
  } else if (type === "sms") {
    await addMarketingJob("send-sms", {
      phoneNumbers: dataList,
      message: translations[0].message,
    });
  }
};

// const sendMarketingEmailsAndNotification = async (req, res) => {
//   try {
//     const { sendTo, type, translationsData, dataList = [] } = req.body;

//     const marketRecord = await prisma.marketing.create({
//       data: {
//         type,
//         sendTo,
//         translations: { create: translationsData }
//       },
//       include: { translations: true }
//     });

//     const translations = marketRecord.translations;

//     switch (sendTo) {
//       case "everyone":
//         if (type === "push_notification") {
//           await addMarketingJob("send-topic", {
//             topic: "promotionNotification",
//             translations
//           });
//         }
//         break;

//       case "users":
//       case "drivers":
//         await handleSelected(type, dataList, translations);
//         break;

//       case "all_users":
//       case "all_drivers":

//         if (type === "push_notification") {
//           await addMarketingJob("send-topic", {
//             topic: type == "all_users" ? "notify_users" : "notify_drivers",
//             translations
//           });
//         }
//         else if(type == 'sms' || type == 'email') {
//           await addMarketingJob("bulk-notification", {
//             sendTo,
//             type,
//             translations
//           });

//         }

//         break;

//       default:
//         throw new Error("Invalid sendTo value");
//     }

//     return res.json({
//       success: true,
//       message: "Marketing notification scheduled successfully"
//     });

//   } catch (error) {
//     console.error("Marketing Notification Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

// const sendMarketingEmailsAndNotification = async (req, res) => {
//   try {
//     const { sendTo, type, token, translations } = req.body

//     let roles = []

//     if (sendTo == "all") {
//       roles.push("user")
//       roles.push("driver")
//     }
//     else if (sendTo == "user") {
//       roles.push("user")
//     }
//     else if (sendTo == "driver") {
//       roles.push("driver")
//     }
//     else {
//       throw new Error("invalid Send To Data")
//       return
//     }

//     const users = await prisma.userInfo.findMany({
//       where: {
//         role_name: {
//           in: roles
//         },
//         email: {
//           not: null
//         },
//         isDeleted: false,
//         isBlocked: false
//       },
//       select: {
//         email: true
//       }
//     });

//     console.log("users", users)

//     let marketingEntry
//     if (type === "email") {
//       const bcc = users?.map((user) => user?.email).filter(item => item)
//       console.log('emails', bcc)
//       if (type && bcc.length) {
//         marketingEntry = await prisma.marketing.create({
//           data: {
//             type,
//             sendTo,
//             translations: {
//               create: translations
//             }
//           }
//         })
//         await sendEmail({
//           to: bcc,
//           subject: translations[0]?.subject,
//           text: translations[0]?.message
//         }).catch(err => console.error('Email sending failed:', err));
//       }
//       return responseHandler.success(res, marketingEntry, successCodes.EMAIL_SENT);
//     }
//     else if (type === "notification") {
//       // const bcc = users?.map((user) => user?.email).filter(item => item)
//       if (type) {
//         marketingEntry = await prisma.marketing.create({
//           data: {
//             type, sendTo,
//             translations: {
//               create: translations
//             }
//           },
//           include: {
//             translations: true
//           }
//         })
//         // sendPushNotification(token, title, message)
//         sendNotificationWithTopic("promotionNotification", marketingEntry.translations)
//       }
//       return responseHandler.success(res, {}, successCodes.NOTIFICATIONS_SENT);
//     }
//   } catch (error) {
//     console.log('err:', error)
//     return handleZodErrors(res, error);
//   }
// };

// const getAllSentEmailAndNotifications = async (req, res) => {
//     try {
//         const {
//             page = 1,
//             limit = 10,
//             sort = "createdAt",
//             order = "desc",
//             type = '',
//             search = ''
//         } = req.query;
//         // Ensure pagination values are integers
//         const pageNumber = parseInt(page, 10);
//         const limitNumber = parseInt(limit, 10);
//         let whereCondition = {};

//         // If type is provided, filter by roleName
//         if (type) {
//             whereCondition.type = type;
//         }
//         // Search condition for name, email, and phoneNumber
//         if (search) {
//             whereCondition.OR = [
//                 { title: { contains: search, mode: 'insensitive' } },
//                 { subject: { contains: search, mode: 'insensitive' } },
//                 { message: { contains: search, mode: 'insensitive' } },
//             ];
//         }
//         // Get total count for pagination info
//         const totalRecords = await prisma.marketing.count({ where: whereCondition });
//         const EmailAndNotifications = await prisma.marketing.findMany({
//             skip: (pageNumber - 1) * limitNumber,
//             take: limitNumber,
//             orderBy: { [sort]: order },
//             where: whereCondition,
//         });
//         return responseHandler.success(res, {
//             EmailAndNotifications,
//             total: totalRecords,
//             page: Number(pageNumber),
//             totalPages: Math.ceil(totalRecords / limitNumber),
//             limit: Number(limitNumber)
//         }, successCodes.NOTIFICATIONS_EMAIL_FETCH_SUCCESS);
//     } catch (error) {
//         return handleZodErrors(res, error);
//     }
// }

const getAllSentEmailAndNotifications = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      sort = "createdAt",
      order = "desc",
      type = "",
      search = "",
    } = req.query;

    const pageNumber = parseInt(page, 10);
    const limitNumber = parseInt(limit, 10);
    // Ensure userLang is captured correctly (Check headers if res.locals is empty)
    const userLang = res.locals.lang || req.headers["accept-language"] || "en";

    let whereCondition = {};
    if (type) whereCondition.type = type;

    const totalRecords = await prisma.marketing.count({ where: whereCondition });

    const EmailAndNotifications = await prisma.marketing.findMany({
      skip: (pageNumber - 1) * limitNumber,
      take: limitNumber,
      orderBy: { [sort]: order },
      where: whereCondition,
      include: {
        translations: true, // Fetch all translations to ensure we have fallback options
      },
    });

    const results = EmailAndNotifications.map((item) => {
      const { translations, ...rest } = item;
      
      // Fallback Priority: 
      // 1. Requested Language (e.g., 'ar')
      // 2. English ('en')
      // 3. First available translation in the array
      const translation =
        translations.find((t) => t.languageCode === userLang) ||
        translations.find((t) => t.languageCode === "en") ||
        translations[0] || 
        null;

      return {
        ...rest,
        title: translation?.title || null,
        subject: translation?.subject || null,
        message: translation?.message || null,
      };
    });

    return responseHandler.success(
      res,
      {
        EmailAndNotifications: results,
        total: totalRecords,
        page: pageNumber,
        totalPages: Math.ceil(totalRecords / limitNumber),
        limit: limitNumber,
      },
      successCodes.NOTIFICATIONS_EMAIL_FETCH_SUCCESS,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// const getAllSentEmailAndNotifications = async (req, res) => {
//   try {
//     const {
//       page = 1,
//       limit = 10,
//       sort = "createdAt",
//       order = "desc",
//       type = "",
//       search = "",
//     } = req.query;

//     const pageNumber = parseInt(page, 10);
//     const limitNumber = parseInt(limit, 10);

//     let whereCondition = {};
//     if (type) whereCondition.type = type;

//     // Total count
//     const totalRecords = await prisma.marketing.count({
//       where: whereCondition,
//     });

//     // Fetch ALL translations without language filtering
//     const EmailAndNotifications = await prisma.marketing.findMany({
//       skip: (pageNumber - 1) * limitNumber,
//       take: limitNumber,
//       orderBy: { [sort]: order },
//       where: whereCondition,
//       include: {
//         translations: {
//           where: search
//             ? {
//                 OR: [
//                   { title: { contains: search, mode: "insensitive" } },
//                   { subject: { contains: search, mode: "insensitive" } },
//                   { message: { contains: search, mode: "insensitive" } },
//                 ],
//               }
//             : undefined,
//         },
//       },
//     });

//     // pick translation (same output format)
//     const results = EmailAndNotifications.map((item) => {
//       const { translations, ...rest } = item;

//       // pick first translation OR English if needed
//       let translation =
//         translations.find((t) => t.languageCode === "en") ||
//         translations[0] ||
//         null;

//       return {
//         ...rest,
//         title: translation?.title || null,
//         subject: translation?.subject || null,
//         message: translation?.message || null,
//       };
//     });

//     return responseHandler.success(
//       res,
//       {
//         EmailAndNotifications: results,
//         total: totalRecords,
//         page: pageNumber,
//         totalPages: Math.ceil(totalRecords / limitNumber),
//         limit: limitNumber,
//       },
//       successCodes.NOTIFICATIONS_EMAIL_FETCH_SUCCESS,
//     );
//   } catch (error) {
//     return handleZodErrors(res, error);
//   }
// };

const subscribeToTopicApi = async (req, res) => {
  const { token, topic } = req.body;
  try {
    const result = await subscribeToTopic(token, topic);
    if (result?.success) {
      res.send({ success: true });
    } else {
      res.status(500).send({ error: "Subscription failed" });
    }
  } catch (error) {
    console.error("Error subscribing to topic:", error);
    res.status(500).send({ error: "Subscription failed" });
  }
};

const getNotifications = async (req, res) => {
  try {
    const { role, id: rawUserId, authId } = req.user;
    const userLang = res.locals.lang || "en";

    const userId = BigInt(rawUserId);
    const authID = BigInt(authId);
    const { page = 1, limit = 10 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const formatTranslation = (translations, fields = ["title", "message"]) => {
      const translation =
        translations.find((t) => t.languageCode === userLang) ||
        translations.find((t) => t.languageCode === "en") ||
        null;
      if (!translation)
        return fields.reduce((acc, f) => ({ ...acc, [f]: null }), {});
      return fields.reduce(
        (acc, f) => ({ ...acc, [f]: translation[f] || null }),
        {},
      );
    };


     // ----------------------------------------------------
    // 🟩 ADMIN NOTIFICATIONS FLOW (FROM Notifications TABLE)
    // ----------------------------------------------------
    if (role === "admin") {
      const [totalCount, items] = await prisma.$transaction([
        prisma.notifications.count({
          where: { sendTo: "admin" }
        }),

        prisma.notifications.findMany({
          where: { sendTo: "admin" },
          include: {
            translations: {
              where: { languageCode: { in: [userLang, "en"] } },
            },
          },
          skip,
          take: Number(limit),
          orderBy: { createdAt: "desc" },
        }),
      ]);

      // Get best translation (same helper)
      const pickTrans = (arr) =>
        arr.find((t) => t.languageCode === userLang) ||
        arr.find((t) => t.languageCode === "en") ||
        null;

      const notifications = items.map((n) => {
        const t = pickTrans(n.translations);
        return {
          id: n.id,
          type: "notification",
          title: t ? t.title : null,
          message: null, // Admin table does not have message
          isRead: n.isRead,
          createdAt: n.createdAt,
        };
      });

      return responseHandler.success(
        res,
        {
          notifications,
          total: totalCount,
          totalUnread: notifications.filter((x) => !x.isRead).length,
          totalPages: Math.ceil(totalCount / Number(limit)),
          page: Number(page),
          limit: Number(limit),
        },
        successCodes.NOTIFICATIONS_FETCHED
      );
    }

    const authRecord = await prisma.auth.findUnique({
      where: { id: authID },
      select: { createdAt: true },
    });

    if (!authRecord)
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    const registrationDate = authRecord.createdAt;

    // 4. Define the Filtering Logic - REUSED FOR ALL QUERIES
    const notificationCriteria = {
      type: "push_notification",
      createdAt: { gte: registrationDate }, // Users shouldn't see notifications from before they joined
      OR: [
        { sendTo: "everyone" },
        { sendTo: `all_${role}s` },
        {
          AND: [
            { sendTo: `${role}s` },
            { MarketingAnalytics: { some: { userId } } }, // Target List Check
          ],
        },
      ],
    };

    const [totalCount, notificationsRaw, totalUnread] =
      await prisma.$transaction([
        prisma.marketing.count({ where: notificationCriteria }),

        prisma.marketing.findMany({
          where: notificationCriteria,
          include: {
            translations: { where: { languageCode: { in: [userLang, "en"] } } },
            MarketingAnalytics: {
              where: { userId },
              select: { isRead: true },
            },
          },
          skip,
          take: Number(limit),
          orderBy: { createdAt: "desc" },
        }),

        // THE CRITICAL COUNT
        prisma.marketing.count({
          where: {
            ...notificationCriteria,
            // A notification is unread if:
            // 1. There is NO entry in analytics for this user OR
            // 2. There is an entry but isRead is false
            MarketingAnalytics: {
              none: { userId, isRead: true },
            },
          },
        }),
      ]);

    const notifications = notificationsRaw.map((m) => ({
      id: m.id,
      type: m.type,
      ...formatTranslation(m.translations, ["title", "message"]),
      isRead:
        m.MarketingAnalytics.length > 0
          ? m.MarketingAnalytics[0].isRead
          : false,
      createdAt: m.createdAt,
    }));

    return responseHandler.success(
      res,
      {
        notifications,
        total: totalCount,
        totalUnread, // This will now correctly return 0 after markAll is called
        totalPages: Math.ceil(totalCount / Number(limit)),
        page: Number(page),
        limit: Number(limit),
        registeredOn: dayjs(registrationDate).format("YYYY-MM-DD HH:mm:ss"),
      },
      successCodes.NOTIFICATIONS_FETCHED,
    );
  } catch (error) {
    console.error("🚨 Error:", error);
    return handleZodErrors(res, error);
  }
};
const markAllNotificationAsRead = async (req, res) => {
  try {
    const { id: rawUserId, role } = req.user;

    if (!["user", "driver"].includes(role)) {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    const userId = BigInt(rawUserId);

    // 1️⃣ Define EXACT same criteria as getNotifications to ensure isolation
    const visibleCriteria = {
      type: "push_notification",
      OR: [
        { sendTo: "everyone" },
        { sendTo: `all_${role}s` },
        {
          AND: [
            { sendTo: `${role}s` }, // 'users' or 'drivers'
            { MarketingAnalytics: { some: { userId } } }, // Must be specifically targeted
          ],
        },
      ],
    };

    await prisma.$transaction(async (tx) => {
      // 2️⃣ Update existing "unread" records that belong to this user
      await tx.marketingAnalytics.updateMany({
        where: {
          userId,
          isRead: false,
          marketing: visibleCriteria,
        },
        data: { isRead: true },
      });

      // 3️⃣ Find records meant for this user (like "everyone") that don't have an analytics row yet
      const missingAnalytics = await tx.marketing.findMany({
        where: {
          ...visibleCriteria,
          NOT: {
            MarketingAnalytics: {
              some: { userId },
            },
          },
        },
        select: { id: true },
      });

      // 4️⃣ Create the "read" entries for those missing records
      if (missingAnalytics.length > 0) {
        await tx.marketingAnalytics.createMany({
          data: missingAnalytics.map((m) => ({
            marketingId: m.id,
            userId,
            isRead: true,
          })),
        });
      }
    });

    // 5️⃣ After transaction, the unread count for VISIBLE notifications is now 0
    return responseHandler.success(
      res,
      { totalUnread: 0 },
      successCodes.NOTIFICATION_READ_SUCCESS,
    );
  } catch (error) {
    console.error("Error marking all marketing notifications as read:", error);
    return handleZodErrors(res, error);
  }
};
const markNotificationAsRead = async (req, res) => {
  try {
    const { notificationId } = req.params;
    const { id: userId, role } = req.user;

    if (!role) {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    if (!["user", "driver", "admin"].includes(role)) {
      return responseHandler.error(res, errorCodes.INVALID_ROLE);
    }

    let notification;

    if (role == "admin") {
      notification = await prisma.notifications.update({
        where: {
          id: notificationId,
        },
        data: {
          isRead: true,
        },
      });
    } else {
      // Check if the notification exists
      notification = await prisma.marketing.findUnique({
        where: { id: notificationId },
      });

      if (!notification) {
        return responseHandler.error(res, errorCodes.NOTIFICATION_NOT_FOUND);
      }

      // Update or create the analytics entry
      await prisma.marketingAnalytics.upsert({
        where: {
          userId_marketingId: {
            userId,
            marketingId: notificationId,
          },
        },
        update: { isRead: true },
        create: { userId, marketingId: notificationId, isRead: true },
      });
    }

    return responseHandler.success(
      res,
      {},
      successCodes.NOTIFICATION_READ_SUCCESS,
    );
  } catch (error) {
    console.error("Error marking notification as read:", error);
    return handleZodErrors(res, error);
  }
};
const deleteNotification = async (req, res) => {
  try {
    const { notificationId } = req.params;

    const isExists = await prisma.marketing.findFirst({
      where: {
        id: BigInt(notificationId),
      },
    });

    if (!isExists) {
      return responseHandler.error(res, errorCodes.NOTIFICATION_NOT_FOUND);
    }

    await prisma.marketing.delete({
      where: {
        id: BigInt(notificationId),
      },
    });

    return res.responseHandler(res, {}, successCodes.NOTIFICATION_DELETED);
  } catch (error) {
    console.error("Error deleting notification:", error);
    return handleZodErrors(res, error);
  }
};

export default {
  sendMarketingEmailsAndNotification,
  getAllSentEmailAndNotifications,
  subscribeToTopicApi,
  getNotifications,
  markNotificationAsRead,
  markAllNotificationAsRead,
  deleteNotification,
};
