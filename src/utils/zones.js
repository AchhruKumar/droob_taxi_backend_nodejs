import h3 from "h3-js";
import { redis } from "../database/redis.js";
import prisma from "../database/db.js";

const { latLngToCell, polygonToCells } = h3;

/**
 * H3 resolution used across the system
 */
const H3_RESOLUTION = 10;
const SURGE_TTL_SECONDS = 600;     // 5 minutes
const SURGE_FACTOR = 0.3;          // tuning coefficient
let cachedCommission = null;
let lastFetch = 0;
const COMMISSION_CACHE_TTL = 60 * 1000; // 1 minute

/**
 * Detect zone by lat/lng using H3 (REDIS-FIRST)
 * ❌ NO PRISMA
 * ✅ O(1)
 */
const detectZoneByH3 = async (lat, lng) => {
  if (!lat || !lng) return null;

  const h3Index = latLngToCell(
    Number(lat),
    Number(lng),
    H3_RESOLUTION
  );

  // 1️⃣ Resolve zoneId via Redis
  const zoneId = await redis.get(`zone:h3:${h3Index}`);
  if (!zoneId) return null;

  // 2️⃣ Fetch zone metadata from Redis
  const zoneData = await redis.get(`zone:data:${zoneId}`);
  if (!zoneData) return null;

  return JSON.parse(zoneData);
};

/**
 * Convert polygon points from DB → H3 polygon format
 * IMPORTANT:
 * h3-js v4+ expects [lat, lng]
 */
const toH3Polygon = (points) => {
  if (!Array.isArray(points) || points.length < 3) {
    throw new Error("Polygon must have at least 3 points");
  }

  return points.map(p => [
    Number(p.lat),
    Number(p.lng)
  ]);
};

const warmUpZones = async () => {
  try {
    /* ===============================
       1️⃣ CLEAR OLD ZONE CACHE
    =============================== */

    const pipelineClear = redis.multi();
    let hasClearCommands = false;

    // Remove all zone:h3:* mappings
    const h3Keys = await redis.keys("zone:h3:*");
    if (h3Keys.length) {
      pipelineClear.del(...h3Keys);
      hasClearCommands = true;
    }

    // Remove all zone:data:* entries
    const zoneDataKeys = await redis.keys("zone:data:*");
    if (zoneDataKeys.length) {
      pipelineClear.del(...zoneDataKeys);
      hasClearCommands = true;
    }

    if (hasClearCommands) {
      await pipelineClear.exec();
    }

    /* ===============================
       2️⃣ REBUILD FROM DB (ACTIVE ONLY)
    =============================== */

    const zones = await prisma.zone.findMany({
      where: { isActive: true },
      include: {
        zoneH3s: {
          select: { h3: true }
        }
      }
    });

    const pipelineSet = redis.multi();
    let hasSetCommands = false;

    for (const zone of zones) {
      // Map all H3 → zoneId
      for (const { h3 } of zone.zoneH3s) {
        pipelineSet.set(`zone:h3:${h3}`, zone.id.toString());
        hasSetCommands = true;
      }

      // Cache zone metadata
      pipelineSet.set(
        `zone:data:${zone.id}`,
        JSON.stringify({
          id: zone.id.toString(),
          name: zone.name,
          multiplier: zone.multiplier,
          disableRegularPackages: zone.disableRegularPackages
        })
      );
      hasSetCommands = true;
    }

    if (hasSetCommands) {
      await pipelineSet.exec();
    }

    console.log(`✅ Zone cache warmed (${zones.length} active zones)`);
  } catch (error) {
    console.error("❌ Zone warmup failed:", error);
    throw error;
  }
};

const getCommissionConfig = async () => {
  const now = Date.now();

  if (cachedCommission && now - lastFetch < COMMISSION_CACHE_TTL) {
    return cachedCommission;
  }

  const commission = await prisma.commission.findFirst();

  cachedCommission = {
    maxSurgeMultiplier: Number(commission?.maxSurgeMultiplier || 1)
  };

  lastFetch = now;
  return cachedCommission;
};

const getSurgeByH3 = async (lat, lng) => {
  if (!lat || !lng) return null;

  // ✅ SAME FUNCTION AS createRideRequest
  const h3Index = getH3Data(Number(lat), Number(lng));

  const key = `surge:h3:${h3Index}`;
  const raw = await redis.get(key);

  if (!raw) {
    console.log("⚠️ NO SURGE DATA FOR H3:", h3Index);
    return null;
  }

  const surge = JSON.parse(raw);

  console.log("📊 SURGE SNAPSHOT:", {
    h3Index,
    demand: surge.demand,
    supply: surge.supply,
    multiplier: surge.multiplier
  });

  return {
    h3: h3Index,
    multiplier: Number(surge.multiplier || 1),
    demand: Number(surge.demand || 0),
    supply: Number(surge.supply || 0)
  };
};

const calculateMultiplier = async (demand, supply) => {
  // 🔐 Fetch once (DB or cache)
  const { maxSurgeMultiplier } = await getCommissionConfig();

  // ✅ Hard safety defaults (NO NaN, NO zero lock)
  const SURGE_FACTOR = Number(process.env.SURGE_FACTOR ?? 0.1);
  const MAX_SURGE = Number(maxSurgeMultiplier ?? 3);

  demand = Number(demand);
  supply = Number(supply);

  // 🧪 DEBUG (KEEP THIS UNTIL VERIFIED IN PROD)
  console.log("🧮 SURGE INPUT:", {
    demand,
    supply,
    SURGE_FACTOR,
    MAX_SURGE
  });

  // 🛑 No surge for very low demand
  if (demand < 3) {
    return 1;
  }

  // 🛑 Prevent divide-by-zero
  const effectiveSupply = Math.max(supply, 1);

  /*
    Surge curve:
    demand 3, supply 0  → 1.2x
    demand 5, supply 0  → 1.4x
    demand 10, supply 0 → 2.0x
  */
  const rawMultiplier = 1 + ((demand - effectiveSupply) / effectiveSupply) * SURGE_FACTOR;

  // ✅ Clamp + round ONCE
  const finalMultiplier = Math.min(
    Number(rawMultiplier.toFixed(2)),
    MAX_SURGE
  );

  console.log("📈 SURGE OUTPUT:", {
    rawMultiplier,
    finalMultiplier
  });

  return Math.max(finalMultiplier, 1);
};

const increaseDemand = async (h3Index) => {
  const key = `surge:h3:${h3Index}`;
  console.log("🔑 REDIS KEY USED:", key);

  const raw = await redis.get(key);
  const surge = raw ? JSON.parse(raw) : { demand: 0, supply: 0 };

  surge.demand += 1;
  surge.multiplier = await calculateMultiplier(
    surge.demand,
    surge.supply
  );
  surge.updatedAt = Date.now();

  await redis.set(
    key,
    JSON.stringify(surge),
    "EX",
    SURGE_TTL_SECONDS
  );

  console.log("🔥 DEMAND UPDATED:", surge);
};

const decreaseDemand = async (h3Index) => {
  const key = `surge:h3:${h3Index}`;
  const raw = await redis.get(key);
  if (!raw) return;

  const surge = JSON.parse(raw);

  surge.demand = Math.max(0, surge.demand - 1);
  surge.multiplier = await calculateMultiplier(
    surge.demand,
    surge.supply
  );
  surge.updatedAt = Date.now();

  await redis.set(key, JSON.stringify(surge), "EX", SURGE_TTL_SECONDS);
};

const increaseSupply = async (h3Index) => {
  const key = `surge:h3:${h3Index}`;
  const raw = await redis.get(key);

  const surge = raw ? JSON.parse(raw) : { demand: 0, supply: 0 };

  surge.supply += 1;
  surge.multiplier = await calculateMultiplier(
    surge.demand,
    surge.supply
  );
  surge.updatedAt = Date.now();

  await redis.set(key, JSON.stringify(surge), "EX", SURGE_TTL_SECONDS);
};

const decreaseSupply = async (h3Index) => {
  const key = `surge:h3:${h3Index}`;
  const raw = await redis.get(key);
  if (!raw) return;

  const surge = JSON.parse(raw);

  surge.supply = Math.max(0, surge.supply - 1);
  surge.multiplier = await calculateMultiplier(
    surge.demand,
    surge.supply
  );
  surge.updatedAt = Date.now();

  await redis.set(key, JSON.stringify(surge), "EX", SURGE_TTL_SECONDS);
};

const getH3Data = (pickupLat, pickupLng) => {
  const pickupH3 = latLngToCell(
    Number(pickupLat),
    Number(pickupLng),
    H3_RESOLUTION
  );
  return pickupH3;
}

export {
  getH3Data,
  H3_RESOLUTION,
  detectZoneByH3,
  polygonToCells,
  toH3Polygon,
  warmUpZones,
  getSurgeByH3,
  increaseDemand,
  decreaseDemand,
  increaseSupply,
  decreaseSupply
};
