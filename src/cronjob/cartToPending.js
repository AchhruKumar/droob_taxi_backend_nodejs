import prisma from "../database/db.js";
import { dayjs } from "#utils/dayjs.js";
import cron from "node-cron";

console.log("⏱️ Cart to Pending cron service started");

/**
 * Runs every 1 minute
 * Checks for orders with status 'cart' that haven't been updated for 3 minutes
 * and updates them to 'pending'.
 */
cron.schedule("*/1 * * * *", async () => {
    console.log("⏱️ Checking for expired carts...");

    try {
        const timeoutThreshold = dayjs().subtract(3, "minute").toDate();

        const expiredCarts = await prisma.orders.updateMany({
            where: {
                orderStatus: "cart",
                updatedAt: {
                    lt: timeoutThreshold,
                },
            },
            data: {
                orderStatus: "pending",
            },
        });

        if (expiredCarts.count > 0) {
            console.log(`✅ Updated ${expiredCarts.count} orders from 'cart' to 'pending'`);
        }
    } catch (err) {
        console.error("❌ Cart to Pending cron error:", err);
    }
}, {
    scheduled: true,
    timezone: "UTC"
});

/**
 * Graceful shutdown
 */
const shutdown = async () => {
    console.log("🛑 Cart to Pending cron stopped");
    await prisma.$disconnect();
    process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
