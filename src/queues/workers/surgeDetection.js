import { latLngToCell } from "h3-js";
import prisma from "../../database/db.js";
import { redis } from "../../database/redis.js";

/* ===============================
   CONFIG
=============================== */
const H3_RESOLUTION = 10;
const SURGE_TTL = 900;
const LOCK_KEY = 987654321n;
const ACTIVE_STATUSES = ["requested", "accepted", "arriving"];

/* ===============================
   SURGE RULE
=============================== */
const resolveMultiplier = (demand, supply, maxSurge) => {
  if (supply === 0) return maxSurge;

  const ratio = demand / supply;
  if (ratio >= 2) return Math.min(2, maxSurge);
  if (ratio >= 1.6) return Math.min(1.5, maxSurge);
  if (ratio >= 1.3) return Math.min(1.25, maxSurge);
  return 1;
};

/* ===============================
   SURGE WORKER
=============================== */
export const surgeWorker = async () => {
  const now = new Date();

  /* ===============================
     DISTRIBUTED LOCK
  =============================== */
  const lock = await prisma.$queryRaw`
    SELECT pg_try_advisory_lock(${LOCK_KEY}) AS locked
  `;

  if (!lock[0]?.locked) {
    console.log("⏭️ Surge skipped (lock held)");
    return;
  }

  try {
    console.log("🔥 Surge worker started", now.toISOString());

    /* ===============================
       MAX SURGE CAP
    =============================== */
    const commission = await prisma.commission.findFirst({
      orderBy: { createdAt: "desc" },
      select: { maxSurgeMultiplier: true }
    });

    const maxSurge = Number(commission?.maxSurgeMultiplier ?? 2);

    /* ===============================
       FETCH ACTIVE RIDES
    =============================== */
    const rides = await prisma.rides.findMany({
      where: { status: { in: ACTIVE_STATUSES } },
      select: {
        pickupLat: true,
        pickupLng: true
      }
    });

    if (!rides.length) {
      console.log("ℹ️ No active rides");
      return;
    }

    /* ===============================
       DEMAND AGGREGATION (IN-MEMORY)
    =============================== */
    const demandMap = new Map();

    for (const r of rides) {
      const h3 = latLngToCell(
        Number(r.pickupLat),
        Number(r.pickupLng),
        H3_RESOLUTION
      );

      demandMap.set(h3, (demandMap.get(h3) || 0) + 1);
    }

    const redisPipe = redis.pipeline();

    /* ===============================
       PROCESS EACH H3
    =============================== */
    for (const [h3, demand] of demandMap.entries()) {
      const supply = await redis.scard(`drivers:h3:${h3}`);
      const multiplier = resolveMultiplier(demand, supply, maxSurge);
      const redisKey = `surge:h3:${h3}`;

      console.log(`📍 H3 ${h3} | demand=${demand} supply=${supply} → x${multiplier}`);

      if (multiplier <= 1) {
        redisPipe.del(redisKey);

        await prisma.surgeHistory.updateMany({
          where: { h3, endedAt: null },
          data: { endedAt: now }
        });

        continue;
      }

      redisPipe.set(
        redisKey,
        JSON.stringify({ multiplier, demand, supply }),
        "EX",
        SURGE_TTL
      );

      const last = await prisma.surgeHistory.findFirst({
        where: { h3, endedAt: null },
        orderBy: { startedAt: "desc" }
      });

      if (!last || Number(last.multiplier) !== multiplier) {
        if (last) {
          await prisma.surgeHistory.update({
            where: { id: last.id },
            data: { endedAt: now }
          });
        }

        await prisma.surgeHistory.create({
          data: {
            h3,
            multiplier,
            demand,
            supply,
            reason: "high_demand",
            startedAt: now
          }
        });
      }
    }

    await redisPipe.exec();
    console.log("✅ Surge worker completed");

  } catch (err) {
    console.error("❌ Surge worker error:", err);
  } finally {
    await prisma.$queryRaw`
      SELECT pg_advisory_unlock(${LOCK_KEY})
    `;
  }
};
