import { getFcmToken, notifyDriverFCM, sendRidePaymentPushNotification, sendRideUpdatesPushNotification } from "#utils/firebaseFunction.js";
import { Worker } from "bullmq"
import { redis } from "../../database/redis.js";
import prisma from "../../database/db.js";

const notificationWorker = new Worker('notification-queue', async (job) => {

    console.log('Notification Queue:', job.name)
    if (job.name == 'fcm-ride-notification') {

        const { fcmToken, language, ...rideData } = job.data;

        console.log('inside notification : ', fcmToken, rideData)
        await sendRideUpdatesPushNotification(fcmToken, language, rideData);
        console.log(`Ride notification sent for job ${job.id}`);
    }
    else if (job.name == 'fcm-ridepayment-notification') {

        const { fcmToken, language, ...ridePaymentData } = job.data;

        console.log('inside notification : ', fcmToken, ridePaymentData)
        await sendRidePaymentPushNotification(fcmToken, language, ridePaymentData);
        console.log(`Ride notification sent for job ${job.id}`);

    }
    else if (job.name == 'notify-admin') {

        const { translations, service } = job.data
        await prisma.notifications.create({
            data: {
                service: service,
                sendTo: 'admin',
                translations: {
                    create: translations
                }
            }
        })

    }
    else if (job.name == 'notify-schedule-ride') {
        const { rideId, driverId, userId } = job.data

        console.log()

        const ride = await prisma.rides.findUnique({
            where: {
                id: BigInt(rideId),
                isManual: false,
                cancelledBy: null
            },
            select: {
                userId: true,
                driverId: true,
                pickup: true,
                user: {
                    select: {
                        language: true
                    }
                },
                driver: {
                    select: {
                        language: true
                    }
                }
            }
        });

        console.log('ride in worker notification : ', ride.driverId, ride.userId)

        // try {
        //     const userToken = await getFcmToken(ride.userId)
        //     const driverToken = await getFcmToken(ride.driverId)
        //     const userLang = await ride?.user?.language
        //     const driverLang = await ride?.driver?.language

        //     console.log('userToken : ', userToken)
        //     console.log('driverToken : ', driverToken)

        //     // // Notify driver
        //     if (driverToken) {
        //         console.log('driverToken IF')
        //         await notifyDriverFCM(driverToken, "Upcoming Ride", `You have a ride in 20 minutes from ${ride.pickup} `);
        //     }

        //     // // Notify user
        //     if (userToken) {
        //         console.log('userToken')
        //         await notifyDriverFCM(userToken, "Your Ride Is Approaching", "Your driver will arrive in 20 minutes for pickup");
        //     }
        // } catch (error) {
        //     console.log('inside error : ', error)
        // }

        try {
            const userToken = await getFcmToken(ride.userId);
            const driverToken = await getFcmToken(ride.driverId);
            const userLang = (ride && ride.user && ride.user.language) || "en";
            const driverLang = (ride && ride.driver && ride.driver.language) || "en";

            console.log("userToken : ", userToken);
            console.log("driverToken : ", driverToken);

            // Helper function for translations
            const getTranslation = function (lang, type, ride) {
                const translations = {
                    driver: {
                        en: `You have a ride in 20 minutes from ${ride.pickup}`,
                        ar: `لديك رحلة بعد 20 دقيقة من ${ride.pickup}`
                    },
                    user: {
                        en: `Your driver will arrive in 20 minutes for pickup`,
                        ar: `سيصل سائقك خلال 20 دقيقة للاستلام`
                    }
                };
                return (translations[type][lang] || translations[type]["en"]);
            };

            // Notify driver
            if (driverToken) {
                console.log("driverToken IF");
                await notifyDriverFCM(
                    driverToken,
                    driverLang === "ar" ? "الرحلة القادمة" : "Upcoming Ride",
                    getTranslation(driverLang, "driver", ride)
                );
            }

            // Notify user
            if (userToken) {
                console.log("userToken");
                await notifyDriverFCM(
                    userToken,
                    userLang === "ar" ? "رحلتك تقترب" : "Your Ride Is Approaching",
                    getTranslation(userLang, "user", ride)
                );
            }

        } catch (error) {
            console.log("inside error : ", error);
        }




    }
    else if (job.name === 'fcm-wasl-verification') {

        const { fcmToken, language = "en", driverName } = job.data;

        console.log("🔔 WASL Verification Notification Job:", job.id);

        if (!fcmToken) {
            console.log("⚠️ No FCM token, skipping");
            return;
        }

        const messages = {
            en: {
                title: "✅ Verification Completed",
                body: `Hello ${driverName || ""}, your vehicle verification has been completed successfully.`,
            },
            ar: {
                title: "✅ اكتملت عملية التحقق",
                body: `مرحبًا ${driverName || ""}، تم إكمال التحقق من المركبة بنجاح.`,
            },
        };


        const { title, body } = messages[language] || messages.en;

        await notifyDriverFCM(fcmToken, title, body);

        console.log(`✅ WASL verification push sent for job ${job.id}`);
    }

},
    {
        connection: redis,
        concurrency: 20,
        removeOnComplete: true,
        removeOnFail: true,
    }
)

export default notificationWorker;