// notifications/worker.js
import { Worker } from "bullmq";
import { redis } from "../../database/redis.js";
import prisma from "../../database/db.js";
import {
  sendNotificationWithTopic,
  sendPushToTokens,
} from "#utils/firebaseFunction.js";
import { sendEmail } from "#utils/emailServer.js";
import moraGateway from "#utils/moraGateway.js";
import { marketingQueue } from "../index.js";

const marketingWorker = new Worker(
  "marketing-queue",
  async (job) => {
    const { name, data } = job;

    console.log("marketing-queue", name);

    if (name === "send-topic") {
      return await sendNotificationWithTopic(data.topic, data.translations);
    }

    if (name === "send-push") {
      return await sendPushToTokens(data.tokens, data.translations);
    }

    if (name === "send-email") {
      return await sendEmail(data);
    }

    if (name === "send-sms") {
      console.log("data", data);
      return await moraGateway.sendSMS(data.phoneNumbers, data.message);
    }

    if (name === "bulk-notification") {
      const { sendTo, type, translations } = data;

      const PAGE_SIZE = 1000;
      let page = 0;

      while (true) {
        // let whereCondition = {
        //     role_name: sendTo === "all_users" ? "user" : "driver",
        //     isDeleted: false,
        //     isBlocked: false
        // };

        let whereCondition = {
          isDeleted: false,
          isBlocked: false,
        };

        if (sendTo === "all_users") {
          whereCondition.role_name = "user";
        }

        if (sendTo === "all_drivers") {
          whereCondition.role_name = "driver";
        }

        // sendTo === "all_users" => returns both user + driver

        if (type === "email") {
          whereCondition.email = { not: null };
        }

        if (type === "sms") {
          whereCondition.AND = [
            { phoneNumber: { not: "" } },
            { countryCode: { not: "" } },
          ];
        }

        const users = await prisma.userInfo.findMany({
          where: whereCondition,
          orderBy: { id: "asc" },
          skip: page * PAGE_SIZE,
          take: PAGE_SIZE,
          select: {
            email: true,
            phoneNumber: true,
            countryCode: true,
            fcm_token: true,
          },
        });

        // const users = await prisma.userInfo.findMany({
        //     where: {
        //         role_name: sendTo === "all_users" ? "user" : "driver",
        //         isDeleted: false,
        //         isBlocked: false
        //     },
        //     orderBy: { id: "asc" },
        //     skip: page * PAGE_SIZE,
        //     take: PAGE_SIZE,
        //     select: {
        //         email: true,
        //         phoneNumber: true,
        //         countryCode: true,
        //         fcm_token: true
        //     }
        // });

        if (!users.length) break;

        // if (type === "push_notification") {
        //     const tokens = users.map(u => u.fcm_token).filter(Boolean);
        //     await marketingQueue.add("send-push", { tokens, translations });
        // }
        // const emails = users.map((u) => u.email).filter(Boolean);

        if (type === "email") {
          // Fixed the malformed email by adding '.com'
          // const emails = ["sapna12@yopmail.com", "droob12@yopmail.com"];
          const emails = users.map((u) => u.email).filter(Boolean);

          // Ensure translations[0] exists before accessing properties to prevent crashes
          if (translations && translations.length > 0) {
            await marketingQueue.add("send-email", {
              to: emails,
              subject: translations[0].subject,
              text: translations[0].message,
            });
          } else {
            console.error("No translations found; email job not created.");
          }
        }
        if (type === "sms") {
          // --- FOR TESTING ---
          // Ensure test numbers are strings and include the '+' prefix
          // const phoneNumbers = ["917015606522", "917814726760", "917895376426"];

          // --- FOR PRODUCTION ---
          const phoneNumbers = users
            .filter((u) => u.phoneNumber && u.countryCode)
            .map((u) => {
              const code = u.countryCode.startsWith("+")
                ? u.countryCode
                : `+${u.countryCode}`;
              return `${code}${u.phoneNumber}`;
            });

          if (translations?.[0]?.message) {
            await marketingQueue.add("send-sms", {
              phoneNumbers, // Ensure your worker expects an array
              message: translations[0].message,
            });
            console.log("Sent to Queue - phoneNumbers:", phoneNumbers);
          } else {
            console.error("SMS Message content is missing from translations.");
          }
        }

        page++;
      }

      return "Bulk notification completed";
    }
  },
  { connection: redis },
);

export default marketingWorker;
