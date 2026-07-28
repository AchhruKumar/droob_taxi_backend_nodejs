import { Worker } from "bullmq";
import prisma from "../../database/prisma.js";
import { redis } from "../../database/redis.js";
import { registerTripToWASL, normalizeWaslError } from "../../utils/wasl.js";

const WASL_TRIP_QUEUE = "wasl-trip-queue";

const worker = new Worker(
    WASL_TRIP_QUEUE,
    async (job) => {
        if (job.name !== "submit-wasl-trip") return;

        const { tripId } = job.data;

        console.log("🚀 WASL Trip Worker started:", tripId);

        /**
         * 1️⃣ Fetch Ride with all dependencies
         */
        const ride = await prisma.rides.findUnique({
            where: { id: BigInt(tripId) },
            include: {
                driver: {
                    include: {
                        Vehicles: true,
                    },
                },
                rating: true,
                ride_payment: true,
            },
        });

        if (!ride) {
            throw new Error(`Ride not found: ${tripId}`);
        }

        if (!ride.driver || !ride.driver.Vehicles) {
            throw new Error("Driver or Vehicle missing for WASL trip");
        }

        const vehicle = ride.driver.Vehicles;

        if (!vehicle.sequenceNumber) {
            throw new Error("Vehicle sequence number missing");
        }

        /**
         * 2️⃣ Build WASL Trip Payload (STRICT)
         */
        const payload = {
            sequenceNumber: vehicle.sequenceNumber,
            driverId: ride.driver.nationalId,
            tripId: String(ride.id),
            distanceInMeters: Math.max(1, Number(ride.distance)),
            durationInSeconds: Math.max(1, ride.duration),
            customerRating: ride.rating?.userRating !== null ? Number(ride.rating.userRating) : 0,
            customerWaitingTimeInSeconds: 0, // calculate if you track it
            originCityNameInArabic: ride.pickup,
            destinationCityNameInArabic: ride.dropoff,
            originLatitude: Number(ride.pickupLat),
            originLongitude: Number(ride.pickupLng),
            destinationLatitude: Number(ride.dropoffLat),
            destinationLongitude: Number(ride.dropoffLng),
            startedWhen: ride.createdAt.toISOString(),
            pickupTimestamp: ride.rideStartedAt?.toISOString(),
            dropoffTimestamp: ride.rideEndedAt?.toISOString(),
            tripCost: ride.ride_payment?.totalFare ? Number(ride.ride_payment.totalFare) : undefined,
        };

        /**
         * 3️⃣ Submit to WASL
         */
        const response = await registerTripToWASL(payload);

        /**
         * 4️⃣ Handle WASL Response
         */
        if (!response.success) {
            const reason = normalizeWaslError(response.error);

            console.error("❌ WASL Trip Failed:", response.resultCode, reason);

            await prisma.rides.update({
                where: { id: ride.id },
                data: {
                    waslSubmissionError: response.resultCode,
                },
            });

            throw new Error(`WASL Trip Failed: ${response.resultCode}`);
        }

        /**
         * 5️⃣ Mark Success
         */
        await prisma.rides.update({
            where: { id: ride.id },
            data: {
                waslSubmissionError: null,
            },
        });

        console.log("✅ WASL Trip Submitted Successfully:", tripId);
    },
    {
        connection: redis,
        concurrency: 5,
        removeOnComplete: true,
        removeOnFail: false,
    }
);

export default worker;
