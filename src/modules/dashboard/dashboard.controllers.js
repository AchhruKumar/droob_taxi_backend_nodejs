import errorCodes from "#utils/errorCodes.js";
import successCodes from "#utils/successCodes.js";
import responseHandler from "#utils/responseHandler.js";
import prisma from "../../database/db.js";
import handleZodErrors from "#utils/errorHandler.js";

const getDashboardCounts = async (req, res) => {
    try {

        const users = await prisma.profiles.count({
            where: {
                roleName: {
                    not: 'admin',
                },
                auth: {
                    isDeleted: false
                }
            },
        });
        const customers = await prisma.profiles.count({ where: { roleName: "user", auth: { isDeleted: false } } });
        const drivers = await prisma.profiles.count({ where: { roleName: "driver", auth: { isDeleted: false } } });
        const enquires = await prisma.supportTickets.count();
        const vehicles = await prisma.vehicles.count();
        const rides = await prisma.rides.count({
            where: {
                status: {
                    notIn: ['not_found', 'requested', 'retry', 'no_show']
                }
            }
        });

        const [result] = await prisma.$queryRawUnsafe(`
            SELECT
                COUNT(DISTINCT s."userId") AS total_subscribed_drivers,
                COUNT(DISTINCT t."userId") AS total_topups,
                COUNT(DISTINCT s."userId") - COUNT(DISTINCT t."userId") AS commission_based_drivers
            FROM "userSubscription" s
            LEFT JOIN "userTopUp" t
                ON s."userId" = t."userId"
                AND t."planStatus" = 'active'
                AND t."isActive" = TRUE
                AND t."usedRideCount" < t."rideCount"
                AND (t."endDate" IS NULL OR t."endDate" > NOW())
            WHERE
                s."planStatus" = 'active'
                AND s."isActive" = TRUE
                AND (s."endDate" IS NULL OR s."endDate" > NOW());
            `);

        console.log('result :::', result);


        return responseHandler.success(res, {
            users,
            customers,
            drivers,
            enquires,
            vehicles,
            rides,
            ...result
        }, successCodes.DASHBOARD_COUNTS_FETCHED);

    } catch (error) {
        return handleZodErrors(res, error);
    }
}

export default {
    getDashboardCounts
}