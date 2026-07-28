import admin from "firebase-admin";
import prisma from "../database/db.js";
import { redis } from "../database/redis.js";

const firebaseKey = {
  type: "service_account",
  project_id: "droobtaxi-588fc",
  private_key_id: "4f1ff5126c01fabb0bfeb716ebd269e58b67f318",
  private_key:
    "-----BEGIN PRIVATE KEY-----\nMIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKYwggSiAgEAAoIBAQDIH9nN94ab9bxN\nHf8/akg3etemk9LEHkwW6vVDewG7CRTRZejXtxSc1KEZlEWy1UwiNY2EYHnAYiLF\n2cJymoPu+EJpKixAZwyJR/zphrA/hXQRTqC9AsT5ax38jAvmPTDVbyOYIqYPEOSZ\nF5dQxrC46c2uCVPsgPeWWlvowVV4vW6YBgNKBG4k/u9wB3jV9Ox41c8jGXGpiPEo\nRWXKCbDjWsyqQNKQ7NCCpdkidZWWInbQ+GhgrvZFupBa3qGxxtYVsUWzOkrIFDRW\naYuRjgMe6c+pGlLQysfvdLfwY5jnJZYs14dvhtnLcF0zs/ocjkSztnaZkmkrng2R\nFzyc5q7FAgMBAAECggEAF5Ma9Qau6oHm8f2x4x5JzhFQRJz+0+AOzhdVF6Mup8IQ\n2/8BkCHO0Y/Bv5HmKQQz8Qa2ekzkIsvctUpq+9Wka5r+tcVES7zn7ucWTcsySXVW\n4DAPQtzH5+rcsDKuNyvnrAjo3EPepIE0sK0lA9y4FjxioJkUNBTYNbPExnU59JxE\nc+O2czXIYDnmOFsVBAXjl/WtulT4FFE7r/azyW5BHn6LmJW+mnNQsJ2CsP9qfymx\nvNzSnpqCif0hMA+YkmMgBrc/v52mPm9X8PIp9N6VLcVPcP4GoNt2iyAaDAhMFNAx\n2LVFAIGwl4+sI9A35fCgMUEVewpJ/xzaULIsQpglWQKBgQD98T9Hmn/zLErnB/Kg\nIde4LKWqB7x3naliz/v0p9qU4WpX5IdUPqjrESyuN4ox0d2UwbuE2UVbGc9M/EsG\n0x0OQV5ODOlB/LqC1f+TXUtZqNmUQFakPxl9V3iwhapjP8OraRdQPGJZSOq88/Ia\nsYUVYjAw5uZjUvr+pjHJmrGSKQKBgQDJvvgQNB1kjAv/pNx0ZHfPEyck6naBFmH9\nLJP1rzXQdB5lTJK7YvBauxsRN/7L6O/sXKnTqAEKg1jKpVJEmPSO6HN7Q6/VeAab\noa+h+LzacVSKv//8oWx41wyUAkjLgaeDfhIL4l4r5RrWV04nzNbT4o4hrrvOOW9G\nE6y02KljPQKBgBd4OXn7rIGkAVQy5tin6BEMh08coe2IM8R/JnEpJkmGP9bZtywx\nElmPX8rGNU5/b/Q0p4kSr5dI3mDmHGUIE/JiVj3ucYx4uCApeRJ8l980fM931sod\nTtTHxc7Cu8mqdgIcl1wCCLDpzVAjV6fh6kPcrEmIvZhGbg4k/Ar+8hRpAoGAVQob\ndHETRrPFxv/OMX28Btxy7puqUiWGLnrg73nofDLGMTsCytwcppIiCbMJwxgwMfip\nWV+C+NR+1AS11daHl8miC/5vGtNaLbYM24CG0qlc0pO2Kt48Y/95/NWtq6K+Yq38\nm2fS/Du5gUoR1rMAhxYDhW0rGvWY0vguH5kIZZ0CgYAexNfCACj646tPvIGGZYuT\n5vyvcKtXZDSyMtY3d4vQ5nAysfgEjUUoS65bk2zQ4tC0ue6wE83AyZpnyTT6dbdo\nhPGN+mb0S85Ds9ZhFysNAHnO6StWsH2zEq0ef1XPXSPc4TzXlVQ94OZLWzyxsW2P\nlbCspMhQHw6HzBv/gSsF5w==\n-----END PRIVATE KEY-----\n",
  client_email:
    "firebase-adminsdk-fbsvc@droobtaxi-588fc.iam.gserviceaccount.com",
  client_id: "105887297449863190974",
  auth_uri: "https://accounts.google.com/o/oauth2/auth",
  token_uri: "https://oauth2.googleapis.com/token",
  auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs",
  client_x509_cert_url:
    "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-fbsvc%40droobtaxi-588fc.iam.gserviceaccount.com",
  universe_domain: "googleapis.com",
};

admin.initializeApp({
  credential: admin.credential.cert(firebaseKey),
});

const sendPushNotification = (fcmToken, title, body) => {
  const message = {
    token: fcmToken,
    notification: {
      title: title,
      body: body,
    },
    // Required for Android sound
    android: {
      notification: {
        sound: "default", // Or your custom file name like "notification_sound"
        channelId: "high_priority_channel", // Required for Android 8.0+
      },
    },
    // Required for iOS sound
    apns: {
      payload: {
        aps: {
          sound: "default", // Or "custom_sound.wav"
        },
      },
    },
  };

  admin
    .messaging()
    .send(message)
    .then((response) => {
      console.log("Successfully sent message:", response);
    })
    .catch((error) => {
      console.error("Error sending message:", error);
    });
};

const sendGiftRideNotification = (fcmToken, userLang) => {
  const message = {
    token: fcmToken,
    notification: {
      title: userLang === "ar" ? "🎁 تهانينا!" : "🎁 Congratulations!",
      body:
        userLang === "ar"
          ? "لقد حصلت على خطة رحلات مجانية من DROOBNA. تحقق من 'خطتي'."
          : "You received a gifted ride plan from DROOBNA. Check 'My Plan' to see your free ride.",
    },
    // Required for Android sound
    android: {
      notification: {
        sound: "default", // Or your custom file name like "notification_sound"
        channelId: "high_priority_channel", // Required for Android 8.0+
      },
    },
    // Required for iOS sound
    apns: {
      payload: {
        aps: {
          sound: "default", // Or "custom_sound.wav"
        },
      },
    },
  };
  return admin.messaging().send(message); // ✅ RETURN THIS
};
const sendNotificationWithTopic = async (topicString, translations) => {
  console.log("translations : ", topicString, translations);

  for (const t of translations) {
    const message = {
      topic: `${topicString}_${t.languageCode}`, // e.g. promotionNotification_en
      notification: {
        title: t.title,
        body: t.message,
      },
      // Required for Android sound
      android: {
        notification: {
          sound: "default", // Or your custom file name like "notification_sound"
          channelId: "high_priority_channel", // Required for Android 8.0+
        },
      },
      // Required for iOS sound
      apns: {
        payload: {
          aps: {
            sound: "default", // Or "custom_sound.wav"
          },
        },
      },
    };
    console.log("message : ", message);

    try {
      const response = await admin.messaging().send(message);
      console.log(`Sent ${t.languageCode} notification:`, response);
    } catch (error) {
      console.error(`Error sending ${t.languageCode} notification:`, error);
    }
  }
};

const sendPushToTokens = async (tokens = [], translations = []) => {
  if (!tokens.length) return;

  const CHUNK_SIZE = 500;
  const tokenChunks = [];

  // split into batches
  for (let i = 0; i < tokens.length; i += CHUNK_SIZE) {
    tokenChunks.push(tokens.slice(i, i + CHUNK_SIZE));
  }

  for (const t of translations) {
    for (const chunk of tokenChunks) {
      const message = {
        tokens: chunk,
        notification: {
          title: t.title,
          body: t.message,
        },
        // Required for Android sound
        android: {
          notification: {
            sound: "default", // Or your custom file name like "notification_sound"
            channelId: "high_priority_channel", // Required for Android 8.0+
          },
        },
        // Required for iOS sound
        apns: {
          payload: {
            aps: {
              sound: "default", // Or "custom_sound.wav"
            },
          },
        },
      };

      try {
        const response = await admin.messaging().sendEachForMulticast(message);

        console.log(
          `Sent ${t.languageCode} push to ${chunk.length} tokens ->`,
          `Success=${response.successCount}, Failed=${response.failureCount}`,
        );
      } catch (error) {
        console.error(
          `Error sending ${t.languageCode} push to tokens chunk:`,
          error,
        );
      }
    }
  }
};

const subscribeToTopic = async (token, topic) => {
  try {
    const response = await admin.messaging().subscribeToTopic(token, topic);
    console.log("Successfully subscribed:", response);
    return { success: true, response };
  } catch (error) {
    console.error("Error subscribing to topic:", error);
    return { error: "Subscription failed" };
  }
};

const sendRideUpdatesPushNotification = async (
  fcmToken,
  language,
  rideDetails,
) => {
  const {
    rideId,
    driverName,
    driverPhone,
    pickupLocation,
    dropLocation,
    status,
    cancelledBy,
  } = rideDetails;

  console.log("🔔 [Notification] Preparing to send push notification...");
  console.log("🔍 [Notification] rideDetails:", {
    rideId,
    status,
    driverName,
    pickupLocation,
    dropLocation,
    cancelledBy,
  });

  // Multi-language status map
  const statusMap = {
    requested: {
      en: {
        title: "📝 Ride Requested",
        body: `Looking for a driver to pick you up from ${pickupLocation}.`,
      },
      ar: {
        title: "📝 تم طلب الرحلة",
        body: `جارٍ البحث عن سائق لاستلامك من ${pickupLocation}.`,
      },
    },
    accepted: {
      en: {
        title: "👍 Ride Accepted",
        body: `${driverName} is on the way! 📞`,
      },
      ar: {
        title: "👍 تم قبول الرحلة",
        body: `${driverName} في الطريق إليك! 📞`,
      },
    },
    scheduled: {
      en: {
        title: "🗓️ Ride Scheduled",
        body: `Your ride is scheduled. We’ll notify you when it’s time.`,
      },
      ar: {
        title: "🗓️ تم جدولة الرحلة",
        body: `تم جدولة رحلتك. سنخبرك عند الموعد.`,
      },
    },
    arriving: {
      en: {
        title: "🚕 Driver On The Way",
        body: `${driverName} is heading to ${pickupLocation}.`,
      },
      ar: {
        title: "🚕 السائق في الطريق",
        body: `${driverName} متجه إلى ${pickupLocation}.`,
      },
    },
    arrived: {
      en: {
        title: "📍 Driver Has Arrived",
        body: `${driverName} is waiting for you at ${pickupLocation}.`,
      },
      ar: {
        title: "📍 وصل السائق",
        body: `${driverName} في انتظارك عند ${pickupLocation}.`,
      },
    },
    started: {
      en: {
        title: "🏁 Ride Started",
        body: `You’re on your way to ${dropLocation}. Sit back and relax!`,
      },
      ar: {
        title: "🏁 بدأت الرحلة",
        body: `أنت في طريقك إلى ${dropLocation}. استرخِ واستمتع بالرحلة!`,
      },
    },
    ended: {
      en: {
        title: "📌 Destination Reached",
        body: `You’ve arrived at ${dropLocation}. Thanks for riding!`,
      },
      ar: {
        title: "📌 وصلت إلى الوجهة",
        body: `لقد وصلت إلى ${dropLocation}. شكرًا لاستخدامك خدمتنا!`,
      },
    },
    completed: {
      en: {
        title: "✅ Ride Completed",
        body: `Thanks for choosing us! We hope you had a great trip.`,
      },
      ar: {
        title: "✅ الرحلة مكتملة",
        body: `شكرًا لاختيارك خدمتنا! نأمل أن تكون الرحلة ممتعة.`,
      },
    },
    cancelled: {
      en: {
        title:
          cancelledBy === "user"
            ? "🚫 Ride Cancelled by Rider"
            : cancelledBy === "driver"
              ? "🚫 Ride Cancelled by Driver"
              : "❌ Ride Cancelled",
        body: `Ride has been cancelled.`,
      },
      ar: {
        title:
          cancelledBy === "user"
            ? "🚫 تم إلغاء الرحلة بواسطة الراكب"
            : cancelledBy === "driver"
              ? "🚫 تم إلغاء الرحلة بواسطة السائق"
              : "❌ تم إلغاء الرحلة",
        body: `تم إلغاء الرحلة.`,
      },
    },
    no_show: {
      en: {
        title: "🙁 No Show",
        body: `Ride marked as no-show. Please try again or reschedule.`,
      },
      ar: {
        title: "🙁 عدم الحضور",
        body: `تم وضع علامة على الرحلة كعدم حضور. حاول مرة أخرى أو أعد الجدولة.`,
      },
    },
    not_found: {
      en: {
        title: "📭 Pickup Not Found",
        body: `Driver couldn’t locate your pickup point. Double-check the location.`,
      },
      ar: {
        title: "📭 لم يتم العثور على نقطة الانطلاق",
        body: `لم يتمكن السائق من العثور على موقع الانطلاق. تحقق من الموقع.`,
      },
    },
    retry: {
      en: {
        title: "🔄 Reassigning Ride",
        body: `We’re trying to find another driver for you.`,
      },
      ar: {
        title: "🔄 إعادة تعيين الرحلة",
        body: `نحاول العثور على سائق آخر لك.`,
      },
    },
  };

  // Use requested language, fallback to English
  const { title, body } = (statusMap[status] &&
    (statusMap[status][language] || statusMap[status]["en"])) || {
    title: "ℹ️ Ride Update",
    body: "There’s an update on your ride.",
  };

  const message = {
    token: fcmToken,
    notification: { title, body },
    // Required for Android sound
    android: {
      notification: {
        sound: "default", // Or your custom file name like "notification_sound"
        channelId: "high_priority_channel", // Required for Android 8.0+
      },
    },
    // Required for iOS sound
    apns: {
      payload: {
        aps: {
          sound: "default", // Or "custom_sound.wav"
        },
      },
    },
    data: {
      rideId: rideId?.toString() || "",
      driverName: driverName || "",
      driverPhone: driverPhone || "",
      pickupLocation: pickupLocation || "",
      dropLocation: dropLocation || "",
      status: status || "",
      ...(cancelledBy ? { cancelledBy } : {}),
    },
  };

  try {
    console.log("📤 [Notification] Sending message to FCM...", message);
    const response = await admin.messaging().send(message);
    console.log(
      `✅ [Notification] Sent successfully: Ride ID ${rideId}, Status: ${status}`,
    );
    return response;
  } catch (error) {
    console.error(
      `❌ [Notification] Failed to send: Ride ID ${rideId}, Error:`,
      error,
    );
    return null;
  }
};

const sendRidePaymentPushNotification = async (
  fcmToken,
  language,
  paymentDetails,
  userType = "user",
) => {
  const { rideId, totalFare, paymentMethod, status } = paymentDetails;

  console.log("🔔 [PaymentNotification] Preparing...");
  console.log("📦 [Details]", {
    rideId,
    totalFare,
    paymentMethod,
    status,
    userType,
  });

  const formattedFare = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "SAR",
  }).format(Number(totalFare));

  // Multi-language mapping
  const messages = {
    paid: {
      user: {
        en: {
          title: "✅ Payment Successful",
          body: `You’ve paid ${formattedFare} via ${paymentMethod}.`,
        },
        ar: {
          title: "✅ تم الدفع بنجاح",
          body: `لقد دفعت ${formattedFare} عبر ${paymentMethod}.`,
        },
      },
      driver: {
        en: {
          title:
            paymentMethod === "cash"
              ? "💵 Collect Cash Payment"
              : "💳 Payment Processing",
          body:
            paymentMethod === "cash"
              ? `Please collect ${formattedFare} from the rider.`
              : `The rider’s payment of ${formattedFare} is being processed.`,
        },
        ar: {
          title:
            paymentMethod === "cash"
              ? "💵 استلم الدفع نقداً"
              : "💳 معالجة الدفع",
          body:
            paymentMethod === "cash"
              ? `يرجى استلام ${formattedFare} من الراكب.`
              : `يتم معالجة دفعة الراكب بمقدار ${formattedFare}.`,
        },
      },
    },
    initiated: {
      en: {
        title: "💳 Payment Initiated",
        body: `Payment of ${formattedFare} via ${paymentMethod} has started.`,
      },
      ar: {
        title: "💳 بدء الدفع",
        body: `تم بدء الدفع بمقدار ${formattedFare} عبر ${paymentMethod}.`,
      },
    },
    pending: {
      en: {
        title: "⏳ Payment Pending",
        body: `Your payment of ${formattedFare} is processing.`,
      },
      ar: {
        title: "⏳ الدفع قيد الانتظار",
        body: `يتم معالجة دفعتك بمقدار ${formattedFare}.`,
      },
    },
    failed: {
      en: {
        title: "❌ Payment Failed",
        body: `Payment of ${formattedFare} failed. Please try again.`,
      },
      ar: {
        title: "❌ فشل الدفع",
        body: `فشل الدفع بمقدار ${formattedFare}. يرجى المحاولة مرة أخرى.`,
      },
    },
    refunded: {
      en: {
        title: "💸 Payment Refunded",
        body: `Refund of ${formattedFare} has been initiated.`,
      },
      ar: {
        title: "💸 تم استرداد الدفع",
        body: `تم البدء في استرداد مبلغ ${formattedFare}.`,
      },
    },
    disputed: {
      en: {
        title: "⚠️ Payment Disputed",
        body: `Your payment is under review. We’ll notify you soon.`,
      },
      ar: {
        title: "⚠️ الدفع قيد المراجعة",
        body: `دفعتك قيد المراجعة. سنخبرك قريبًا.`,
      },
    },
  };

  // Determine title/body
  let title = "💰 Payment Update";
  let body = `There’s an update on your ride payment.`;

  if (status === "paid") {
    const userOrDriverMsg = messages.paid[userType] || messages.paid.user;
    const langMsg = userOrDriverMsg[language] || userOrDriverMsg.en;
    title = langMsg.title;
    body = langMsg.body;
  } else if (messages[status]) {
    const langMsg = messages[status][language] || messages[status].en;
    title = langMsg.title;
    body = langMsg.body;
  }

  const message = {
    token: fcmToken,
    notification: { title, body },
    // Required for Android sound
    android: {
      notification: {
        sound: "default", // Or your custom file name like "notification_sound"
        channelId: "high_priority_channel", // Required for Android 8.0+
      },
    },
    // Required for iOS sound
    apns: {
      payload: {
        aps: {
          sound: "default", // Or "custom_sound.wav"
        },
      },
    },
    data: {
      rideId: rideId?.toString() || "",
      totalFare: totalFare?.toString() || "0.00",
      status,
      paymentMethod,
      userType,
    },
  };

  try {
    console.log("📤 [Sending to FCM] message:", message);
    const response = await admin.messaging().send(message);
    console.log(`✅ [Sent] Ride ID ${rideId} | Status: ${status}`);
    return response;
  } catch (error) {
    console.error(`❌ [Failed] Ride ID ${rideId}:`, error);
    return null;
  }
};

const sendSupportMessageNotification = async (fcmToken, data) => {
  const { ticketId, message, senderId, subject } = data;
  const notificationMessage = {
    token: fcmToken,
    notification: {
      title: `support reply:${subject}`,
      body: message,
    },
    // Required for Android sound
    android: {
      notification: {
        sound: "default", // Or your custom file name like "notification_sound"
        channelId: "high_priority_channel", // Required for Android 8.0+
      },
    },
    // Required for iOS sound
    apns: {
      payload: {
        aps: {
          sound: "default", // Or "custom_sound.wav"
        },
      },
    },
    data: {
      ticketId,
      message,
      senderId,
    },
  };

  try {
    console.log("📤 [Sending to FCM] message:", notificationMessage);
    const response = await admin.messaging().send(notificationMessage);
    return response;
  } catch (error) {
    console.error(`❌ [Failed] ticket message:`, error);
    return null;
  }
};

const sendSessionOutNotification = async (fcmToken, language = "en") => {
  const messages = {
    en: {
      title: "New Device Login",
      body: "Current session ended, you are logged in on another device.",
    },
    ar: {
      title: "تسجيل دخول على جهاز جديد",
      body: "تم إنهاء الجلسة الحالية، أنت مسجل الدخول على جهاز آخر.",
    },
  };

  const { title, body } = messages[language] || messages.en;

  const notificationMessage = {
    token: fcmToken,
    notification: {
      title,
      body,
    },
    // Required for Android sound
    android: {
      notification: {
        sound: "default", // Or your custom file name like "notification_sound"
        channelId: "high_priority_channel", // Required for Android 8.0+
      },
    },
    // Required for iOS sound
    apns: {
      payload: {
        aps: {
          sound: "default", // Or "custom_sound.wav"
        },
      },
    },
  };

  try {
    const response = await admin.messaging().send(notificationMessage);
    console.log(`✅ [Sent] Session out notification with sound`);
    return response;
  } catch (error) {
    console.error(`❌ [Failed] session out message:`, error);
    return null;
  }
};

// const sendSessionOutNotification = async (fcmToken, language = "en") => {
//   // Multi-language messages
//   const messages = {
//     en: {
//       title: "New Device Login",
//       body: "Current session ended, you are logged in on another device.",
//     },
//     ar: {
//       title: "تسجيل دخول على جهاز جديد",
//       body: "تم إنهاء الجلسة الحالية، أنت مسجل الدخول على جهاز آخر.",
//     },
//   };

//   // Select message based on language, fallback to English
//   const { title, body } = messages[language] || messages.en;

//   const notificationMessage = {
//     token: fcmToken,
//     notification: { title, body },
//   };

//   try {
//     console.log("📤 [Sending to FCM] message:", notificationMessage);
//     const response = await admin.messaging().send(notificationMessage);
//     console.log(`✅ [Sent] Session out notification`);
//     return response;
//   } catch (error) {
//     console.error(`❌ [Failed] session out message:`, error);
//     return null;
//   }
// };

const notifyDriverFCM = async (token, title, body) => {
  const message = {
    token,
    notification: { title, body },
    // Required for Android sound
    android: {
      notification: {
        sound: "default", // Or your custom file name like "notification_sound"
        channelId: "high_priority_channel", // Required for Android 8.0+
      },
    },
    // Required for iOS sound
    apns: {
      payload: {
        aps: {
          sound: "default", // Or "custom_sound.wav"
        },
      },
    },
    data: { click_action: "FLUTTER_NOTIFICATION_CLICK" },
  };

  try {
    const response = await admin.messaging().send(message);
    console.log(`🔔 Sent to ${token} | ID: ${response}`);
  } catch (err) {
    console.error(`❌ Failed to send to ${token}`, err);
  }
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

const sendWaslVerificationPushNotification = async (
  fcmToken,
  language = "en",
  driverDetails = {},
) => {
  if (!fcmToken) return null;

  const { driverName } = driverDetails;

  const messageMap = {
    approved: {
      en: {
        title: "✅ Verification Successful",
        body: `Hi ${driverName || ""}, your driver and vehicle have been successfully verified.`,
      },
      ar: {
        title: "✅ تم التحقق بنجاح",
        body: `مرحبًا ${driverName || ""}، تم التحقق من السائق والمركبة بنجاح.`,
      },
    },
  };

  const { title, body } =
    messageMap.approved[language] || messageMap.approved.en;

  const message = {
    token: fcmToken,
    notification: { title, body },
    // Required for Android sound
    android: {
      notification: {
        sound: "default", // Or your custom file name like "notification_sound"
        channelId: "high_priority_channel", // Required for Android 8.0+
      },
    },
    // Required for iOS sound
    apns: {
      payload: {
        aps: {
          sound: "default", // Or "custom_sound.wav"
        },
      },
    },
    data: {
      type: "wasl_verification",
      status: "approved",
    },
  };

  try {
    const response = await admin.messaging().send(message);
    console.log("✅ [WASL Push] Sent successfully");
    return response;
  } catch (error) {
    console.error("❌ [WASL Push] Failed to send:", error);
    return null;
  }
};

/********************     Resturent Module Push Notification      **********************/

const sendFoodOrderUpdatesPushNotification = async (
  fcmToken,
  language,
  orderDetails,
) => {
  const {
    orderId,
    restaurantName,
    totalAmount,
    status,
    deliveryTime, // Optional: e.g., "25-30 mins"
    cancelledBy,
  } = orderDetails;

  console.log("🔔 [Notification] Preparing Food Order notification...");

  // Multi-language status map for Food Orders
  const statusMap = {
    pending: {
      en: {
        title: "⏳ Order Placed",
        body: `Your order from ${restaurantName} is waiting for confirmation.`,
      },
      ar: {
        title: "⏳ تم تقديم الطلب",
        body: `طلبك من ${restaurantName} بانتظار التأكيد.`,
      },
    },
    accepted: {
      en: {
        title: "🚴 Driver Assigned",
        body: `A driver has accepted your order from ${restaurantName} and will deliver it soon.`,
      },
      ar: {
        title: "🚴 تم تعيين السائق",
        body: `تم قبول طلبك من قبل السائق وسيتم توصيله قريبًا من ${restaurantName}.`,
      },
    },

    arriving: {
      en: {
        title: "🚴 Driver Arriving",
        body: `Your driver is arriving with your order from ${restaurantName}.`,
      },
      ar: {
        title: "🚴 السائق في الطريق",
        body: `السائق في طريقه إليك بطلبك من ${restaurantName}.`,
      },
    },

    arrived: {
      en: {
        title: "📦 Driver Arrived",
        body: `Your driver has arrived with your order from ${restaurantName}. Please collect your order.`,
      },
      ar: {
        title: "📦 وصل السائق",
        body: `وصل السائق بطلبك من ${restaurantName}. يرجى استلام طلبك.`,
      },
    },
    preparing: {
      en: {
        title: "🍳 Order Being Prepared",
        body: `The restaurant is preparing your order from ${restaurantName}.`,
      },
      ar: {
        title: "🍳 جاري تحضير الطلب",
        body: `يقوم المطعم الآن بتحضير طلبك من ${restaurantName}.`,
      },
    },
    arrivingToCustomer: {
      en: {
        title: "📍 Driver Near You",
        body: `Your driver is approaching your location with your order from ${restaurantName}.`,
      },
      ar: {
        title: "📍 السائق قريب منك",
        body: `السائق يقترب من موقعك ومعه طلبك من ${restaurantName}.`,
      },
    },
    arrivedToCustomer: {
      en: {
        title: "📦 Driver Has Arrived",
        body: `Your driver has arrived at your location with your order from ${restaurantName}. Please collect your order.`,
      },
      ar: {
        title: "📦 وصل السائق",
        body: `وصل السائق إلى موقعك ومعه طلبك من ${restaurantName}. يرجى استلام طلبك.`,
      },
    },
    ready: {
      en: {
        title: "🥡 Ready for Pickup",
        body: `Your order is ready! A driver will pick it up shortly.`,
      },
      ar: {
        title: "🥡 الطلب جاهز",
        body: `طلبك جاهز! سيقوم السائق باستلامه قريبًا.`,
      },
    },
    on_the_way: {
      en: {
        title: "🚴 Out for Delivery",
        body: `Your order is on the way! Estimated arrival: ${deliveryTime || "soon"}.`,
      },
      ar: {
        title: "🚴 جاري التوصيل",
        body: `طلبك في الطريق إليك! الوصول المتوقع: ${deliveryTime || "قريبًا"}.`,
      },
    },
    delivered: {
      en: {
        title: "🍽️ Enjoy Your Meal!",
        body: `Order from ${restaurantName} has been delivered. Bon appétit!`,
      },
      ar: {
        title: "🍽️ استمتع بوجبتك!",
        body: `تم توصيل طلبك من ${restaurantName}. بالهناء والشفاء!`,
      },
    },
    completed: {
      en: {
        title: "✅ Order Completed",
        body: `Thanks for ordering! Hope you loved your meal.`,
      },
      ar: {
        title: "✅ اكتمل الطلب",
        body: `شكرًا لطلبك! نأمل أن تكون قد أحببت وجبتك.`,
      },
    },
    cancelled: {
      en: {
        title:
          cancelledBy === "restaurant"
            ? "❌ Order Cancelled by Restaurant"
            : "🚫 Order Cancelled",
        body: `Unfortunately, your order from ${restaurantName} was cancelled.`,
      },
      ar: {
        title:
          cancelledBy === "restaurant"
            ? "❌ تم إلغاء الطلب من قبل المطعم"
            : "🚫 تم إلغاء الطلب",
        body: `للأسف، تم إلغاء طلبك من ${restaurantName}.`,
      },
    },
  };

  // Fallback logic
  const { title, body } = (statusMap[status] &&
    (statusMap[status][language] || statusMap[status]["en"])) || {
    title: "🍕 Order Update",
    body: "There is an update regarding your food order.",
  };

  const message = {
    token: fcmToken,
    notification: { title, body },
    data: {
      orderId: orderId?.toString() || "",
      restaurantName: restaurantName || "",
      status: status || "",
      totalAmount: totalAmount?.toString() || "",
      type: "FOOD_ORDER", // Useful for client-side routing
      ...(cancelledBy ? { cancelledBy } : {}),
    },
  };

  try {
    const response = await admin.messaging().send(message);
    console.log(
      `✅ [Notification] Sent successfully: Order ID ${orderId}, Status: ${status}`,
    );
    return response;
  } catch (error) {
    console.error(
      `❌ [Notification] Failed to send: Order ID ${orderId}, Error:`,
      error,
    );
    return null;
  }
};

export {
  sendRidePaymentPushNotification,
  sendRideUpdatesPushNotification,
  sendWaslVerificationPushNotification,
  sendPushNotification,
  sendNotificationWithTopic,
  subscribeToTopic,
  sendSupportMessageNotification,
  sendSessionOutNotification,
  notifyDriverFCM,
  getFcmToken,
  sendPushToTokens,
  sendGiftRideNotification,
  sendFoodOrderUpdatesPushNotification,
};
