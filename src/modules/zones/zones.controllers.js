import responseHandler from "#utils/responseHandler.js";
import prisma from "../../database/db.js";
import successCodes from "#utils/successCodes.js";
import errorCodes from "#utils/errorCodes.js";
import { createZoneSchema, updateZoneSchema } from "./zones.validations.js";
import { H3_RESOLUTION, polygonToCells, toH3Polygon } from "#utils/zones.js";
import { redis } from "../../database/redis.js";

const createZone = async (req, res) => {
  try {
    console.log("REQ BODY:", req.body);

    const parsed = createZoneSchema.safeParse(req.body);

    console.log("PARSED:", parsed);

    if (!parsed.success) {
      return responseHandler.error(
        res,
        errorCodes.INVALID_PAYLOAD,
        parsed.error.errors
      );
    }

    // 🔥 NORMALIZE PAYLOAD
    const data = {
      ...parsed.data,
      translations: parsed.data.translation ?? []
    };

    const result = await prisma.$transaction(async (tx) => {
      /* =========================
         1️⃣ CREATE ZONE
      ========================= */
      const zone = await tx.zone.create({
        data: {
          city: data.city,
          commission: data.commission,
          multiplier: data.multiplier,
          disableRegularPackages: data.disableRegularPackages,
          isVisible: data.isVisible,
          isActive: data.isActive,

          /* 🌍 TRANSLATIONS */
          zoneTranslations: data.translations.length
            ? {
              createMany: {
                data: data.translations.map(t => ({
                  language: t.languageCode, // ✅ FIX
                  name: t.name,
                  description: t.description
                }))
              }
            }
            : undefined,

          /* 📍 POLYGON */
          polygonPoints: data.polygon?.length
            ? {
              create: data.polygon.map((p, i) => ({
                lat: Number(p.lat),
                lng: Number(p.lng),
                pointOrder: i + 1
              }))
            }
            : undefined
        },
        include: {
          polygonPoints: true,
          zoneTranslations: true
        }
      });

      /* =========================
         2️⃣ H3 GENERATION
      ========================= */
      const h3Polygon = toH3Polygon(zone.polygonPoints);
      const h3Indexes = polygonToCells(h3Polygon, H3_RESOLUTION);

      if (!h3Indexes.length) {
        throw new Error("H3 generation failed");
      }

      await tx.zoneH3.createMany({
        data: h3Indexes.map(h3 => ({
          zoneId: zone.id,
          h3
        })),
        skipDuplicates: true
      });

      return { zone, h3Indexes };
    });

    /* =========================
       3️⃣ REDIS SYNC
    ========================= */
    const defaultName = result.zone.zoneTranslations[0]?.name ?? "";

    for (const h3 of result.h3Indexes) {
      await redis.set(`zone:h3:${h3}`, result.zone.id.toString());
    }

    await redis.set(
      `zone:data:${result.zone.id}`,
      JSON.stringify({
        id: result.zone.id.toString(),
        name: defaultName,
        multiplier: result.zone.multiplier,
        disableRegularPackages: result.zone.disableRegularPackages
      })
    );

    return responseHandler.success(
      res,
      result.zone,
      successCodes.ZONE_CREATED
    );
  } catch (error) {
    console.error("Zone Create Error:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

// const createZone = async (req, res) => {
//   try {
//     /* ===============================
//        1️⃣ VALIDATE PAYLOAD
//     =============================== */
//     const parsed = createZoneSchema.safeParse(req.body);
//     if (!parsed.success) {
//       return responseHandler.error(
//         res,
//         errorCodes.INVALID_PAYLOAD,
//         parsed.error.errors
//       );
//     }

//     // normalize translations
//     const data = {
//       ...parsed.data,
//       translations: parsed.data.translation ?? []
//     };

//     /* ===============================
//        2️⃣ TRANSACTION (DB = SOURCE OF TRUTH)
//     =============================== */
//     const result = await prisma.$transaction(async (tx) => {
//       /* ---------- CREATE ZONE ---------- */
//       const zone = await tx.zone.create({
//         data: {
//           city: data.city,
//           commission: data.commission,
//           multiplier: data.multiplier,
//           disableRegularPackages: data.disableRegularPackages,
//           isVisible: data.isVisible,
//           isActive: data.isActive,

//           // 🌍 TRANSLATIONS
//           zoneTranslations: data.translations.length
//             ? {
//                 createMany: {
//                   data: data.translations.map(t => ({
//                     language: t.languageCode,
//                     name: t.name,
//                     description: t.description ?? null
//                   }))
//                 }
//               }
//             : undefined,

//           // 📍 POLYGON POINTS
//           polygonPoints: data.polygon?.length
//             ? {
//                 create: data.polygon.map((p, i) => ({
//                   lat: Number(p.lat),
//                   lng: Number(p.lng),
//                   pointOrder: i + 1
//                 }))
//               }
//             : undefined
//         },
//         include: {
//           polygonPoints: true,
//           zoneTranslations: true
//         }
//       });

//       /* ===============================
//          3️⃣ SAFE H3 GENERATION (RES = 10)
//       =============================== */
//       let h3Indexes = [];

//       // normal polygon → H3
//       if (zone.polygonPoints.length >= 3) {
//         const h3Polygon = toH3Polygon(zone.polygonPoints);
//         h3Indexes = polygonToCells(h3Polygon, H3_RESOLUTION);
//       }

//       // 🔥 FALLBACK FOR SMALL ZONES
//       if (!h3Indexes.length && zone.polygonPoints.length) {
//         // centroid fallback
//         const centroid = zone.polygonPoints.reduce(
//           (acc, p) => {
//             acc.lat += p.lat;
//             acc.lng += p.lng;
//             return acc;
//           },
//           { lat: 0, lng: 0 }
//         );

//         const lat = centroid.lat / zone.polygonPoints.length;
//         const lng = centroid.lng / zone.polygonPoints.length;

//         const fallbackH3 = latLngToCell(lat, lng, H3_RESOLUTION);
//         h3Indexes = [fallbackH3];
//       }

//       // absolute safety (should never happen)
//       if (!h3Indexes.length) {
//         throw new Error("Invalid zone polygon – unable to assign H3");
//       }

//       await tx.zoneH3.createMany({
//         data: h3Indexes.map(h3 => ({
//           zoneId: zone.id,
//           h3
//         })),
//         skipDuplicates: true
//       });

//       return { zone, h3Indexes };
//     });

//     /* ===============================
//        4️⃣ REDIS SYNC (AFTER COMMIT)
//     =============================== */
//     const defaultName =
//       result.zone.zoneTranslations?.[0]?.name ?? "";

//     const pipeline = redis.multi();

//     for (const h3 of result.h3Indexes) {
//       pipeline.set(`zone:h3:${h3}`, result.zone.id.toString());
//     }

//     pipeline.set(
//       `zone:data:${result.zone.id}`,
//       JSON.stringify({
//         id: result.zone.id.toString(),
//         name: defaultName,
//         multiplier: result.zone.multiplier,
//         disableRegularPackages: result.zone.disableRegularPackages
//       })
//     );

//     await pipeline.exec();

//     /* ===============================
//        5️⃣ RESPONSE
//     =============================== */
//     return responseHandler.success(
//       res,
//       result.zone,
//       successCodes.ZONE_CREATED
//     );

//   } catch (error) {
//     console.error("Zone Create Error:", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };

const getAllZones = async (req, res) => {
  try {
    const lang = res.locals.lang || 'en'; // default to English
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.max(1, parseInt(req.query.limit) || 10);
    const skip = (page - 1) * limit;

    const rawSearch = req.query.search || "";
    const search = rawSearch.replace(/\s+/g, "").trim().toLowerCase();

    const zones = await prisma.zone.findMany({
      skip,
      take: limit,
      include: {
        polygonPoints: { orderBy: { pointOrder: "asc" } },
        zoneTranslations: {
          where: { language: lang }
        }
      },
      orderBy: { createdAt: "desc" }
    });

    const filteredZones = search
      ? zones.filter(z => {
        const t = z.zoneTranslations[0];
        const name = (t?.name || "").replace(/\s+/g, "").toLowerCase();
        const desc = (t?.description || "").replace(/\s+/g, "").toLowerCase();
        const city = (z.city || "").replace(/\s+/g, "").toLowerCase();

        return (
          name.includes(search) ||
          desc.includes(search) ||
          city.includes(search)
        );
      })
      : zones;

    return responseHandler.success(
      res,
      {
        zones: filteredZones.map(z => ({
          ...z,
          name: z.zoneTranslations[0]?.name ?? null,
          description: z.zoneTranslations[0]?.description ?? null,
          zoneTranslations: undefined
        })),
        total: filteredZones.length,
        page,
        limit,
        totalPages: Math.ceil(filteredZones.length / limit)
      },
      successCodes.ZONE_LIST_FETCHED
    );

  } catch (error) {
    console.error("Get All Zones Error:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const getZoneById = async (req, res) => {
  try {
    const id = BigInt(req.params.id);
    const lang = res.locals.lang || "en"; // default language

    const zone = await prisma.zone.findUnique({
      where: { id },
      include: {
        polygonPoints: { orderBy: { pointOrder: "asc" } },
        zoneTranslations: true
      }
    });

    if (!zone) {
      return responseHandler.error(res, errorCodes.ZONE_NOT_FOUND);
    }

    /* ===============================
       🌍 RESOLVE TRANSLATION (SAFE)
    =============================== */
    const translation =
      zone.zoneTranslations.find(t => t.language === lang) ||
      zone.zoneTranslations.find(t => t.language === "en") ||
      zone.zoneTranslations[0] ||
      null;

    /* ===============================
       ✅ NON-BREAKING RESPONSE
       (adds fields, does NOT remove)
    =============================== */
    const response = {
      ...zone, // 👈 unchanged structure
      name: translation?.name ?? null,
      description: translation?.description ?? null
    };

    return responseHandler.success(
      res,
      response,
      successCodes.ZONE_FETCHED
    );

  } catch (error) {
    console.error("Get Zone Error:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

// const updateZone = async (req, res) => {
//   try {
//     const id = BigInt(req.params.id);

//     const parsed = updateZoneSchema.safeParse(req.body);
//     if (!parsed.success) {
//       return responseHandler.error(
//         res,
//         errorCodes.INVALID_PAYLOAD,
//         parsed.error.errors
//       );
//     }

//     // 🔥 NORMALIZE PAYLOAD
//     const data = {
//       ...parsed.data,
//       translations: parsed.data.translation ?? parsed.data.translations ?? []
//     };

//     const exists = await prisma.zone.findUnique({ where: { id } });
//     if (!exists) {
//       return responseHandler.error(res, errorCodes.ZONE_NOT_FOUND);
//     }

//     /* =========================
//        1️⃣ OLD H3 SNAPSHOT
//     ========================= */
//     const oldH3s = await prisma.zoneH3.findMany({
//       where: { zoneId: id },
//       select: { h3: true }
//     });

//     const result = await prisma.$transaction(async (tx) => {
//       const { polygon, translations, ...zoneData } = data;

//       /* =========================
//          2️⃣ UPDATE ZONE
//       ========================= */
//       const zone = await tx.zone.update({
//         where: { id },
//         data: zoneData
//       });

//       /* =========================
//          3️⃣ UPSERT TRANSLATIONS
//       ========================= */
//       if (translations.length) {
//         for (const t of translations) {
//           await tx.zoneTranslation.upsert({
//             where: {
//               zoneId_language: {
//                 zoneId: id,
//                 language: t.languageCode // ✅ FIX
//               }
//             },
//             update: {
//               name: t.name,
//               description: t.description
//             },
//             create: {
//               zoneId: id,
//               language: t.languageCode,
//               name: t.name,
//               description: t.description
//             }
//           });
//         }
//       }

//       /* =========================
//          4️⃣ POLYGON + H3 REBUILD
//       ========================= */
//       if (polygon?.length >= 3) {
//         await tx.zonePolygonPoint.deleteMany({ where: { zoneId: id } });
//         await tx.zoneH3.deleteMany({ where: { zoneId: id } });

//         await tx.zonePolygonPoint.createMany({
//           data: polygon.map((p, i) => ({
//             zoneId: id,
//             lat: Number(p.lat),
//             lng: Number(p.lng),
//             pointOrder: i + 1
//           }))
//         });

//         const points = await tx.zonePolygonPoint.findMany({
//           where: { zoneId: id },
//           orderBy: { pointOrder: "asc" }
//         });

//         const h3Polygon = toH3Polygon(points);
//         const h3Indexes = polygonToCells(h3Polygon, H3_RESOLUTION);

//         if (!h3Indexes.length) {
//           throw new Error("H3 regeneration failed");
//         }

//         await tx.zoneH3.createMany({
//           data: h3Indexes.map(h3 => ({
//             zoneId: id,
//             h3
//           })),
//           skipDuplicates: true
//         });
//       }

//       return zone;
//     });

//     /* =========================
//        5️⃣ REDIS SYNC
//     ========================= */
//     const pipeline = redis.multi();

//     for (const { h3 } of oldH3s) {
//       pipeline.del(`zone:h3:${h3}`);
//     }

//     if (result.isActive === false) {
//       pipeline.del(`zone:data:${id}`);
//     } else {
//       const newH3s = await prisma.zoneH3.findMany({
//         where: { zoneId: id },
//         select: { h3: true }
//       });

//       const translations = await prisma.zoneTranslation.findMany({
//         where: { zoneId: id }
//       });

//       const name = translations[0]?.name ?? "";

//       for (const { h3 } of newH3s) {
//         pipeline.set(`zone:h3:${h3}`, id.toString());
//       }

//       pipeline.set(
//         `zone:data:${id}`,
//         JSON.stringify({
//           id: id.toString(),
//           name,
//           multiplier: result.multiplier,
//           disableRegularPackages: result.disableRegularPackages
//         })
//       );
//     }

//     await pipeline.exec();

//     return responseHandler.success(
//       res,
//       result,
//       successCodes.ZONE_UPDATED
//     );
//   } catch (error) {
//     console.error("Zone Update Error:", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };


// const createZone = async (req, res) => {
//   try {
//     const parsed = createZoneSchema.safeParse(req.body);
//     if (!parsed.success) {
//       return responseHandler.error(
//         res,
//         errorCodes.INVALID_PAYLOAD,
//         parsed.error.errors
//       );
//     }

//     const data = parsed.data;

//     const result = await prisma.$transaction(async (tx) => {
//       const zone = await tx.zone.create({
//         data: {
//           name: data.name,
//           description: data.description,
//           city: data.city,
//           commission: data.commission,
//           multiplier: data.multiplier,
//           disableRegularPackages: data.disableRegularPackages,
//           isVisible: data.isVisible,
//           isActive: data.isActive,
//           polygonPoints: {
//             create: data.polygon.map((p, i) => ({
//               lat: Number(p.lat),
//               lng: Number(p.lng),
//               pointOrder: i + 1
//             }))
//           }
//         },
//         include: { polygonPoints: true }
//       });

//       const h3Polygon = toH3Polygon(zone.polygonPoints);
//       const h3Indexes = polygonToCells(h3Polygon, H3_RESOLUTION);

//       if (!h3Indexes.length) {
//         throw new Error("H3 generation failed");
//       }

//       await tx.zoneH3.createMany({
//         data: h3Indexes.map(h3 => ({
//           zoneId: zone.id,
//           h3
//         })),
//         skipDuplicates: true
//       });

//       return { zone, h3Indexes };
//     });

//     /* 🔥 REDIS SYNC */
//     for (const h3 of result.h3Indexes) {
//       await redis.set(`zone:h3:${h3}`, result.zone.id.toString());
//     }

//     await redis.set(
//       `zone:data:${result.zone.id}`,
//       JSON.stringify({
//         id: result.zone.id.toString(),
//         name: result.zone.name,
//         multiplier: result.zone.multiplier,
//         disableRegularPackages: result.zone.disableRegularPackages
//       })
//     );

//     return responseHandler.success(
//       res,
//       result.zone,
//       successCodes.ZONE_CREATED
//     );

//   } catch (error) {
//     console.error("Zone Create Error:", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };

// const getAllZones = async (req, res) => {
//   try {
//     const page = Math.max(1, parseInt(req.query.page) || 1);
//     const limit = Math.max(1, parseInt(req.query.limit) || 10);
//     const skip = (page - 1) * limit;

//     // Raw search
//     const rawSearch = req.query.search || "";

//     // Normalize search: remove ALL spaces + trim
//     const search = rawSearch.replace(/\s+/g, "").trim().toLowerCase();

//     // Build search filter only if search exists
//     const where = search
//       ? {
//         OR: [
//           {
//             name: {
//               contains: search,
//               mode: "insensitive",
//             },
//           },
//           {
//             description: {
//               contains: search,
//               mode: "insensitive",
//             },
//           },
//           {
//             city: {
//               contains: search,
//               mode: "insensitive",
//             },
//           },
//         ],
//       }
//       : {};

//     const zones = await prisma.zone.findMany({
//       where,
//       skip,
//       take: limit,
//       include: {
//         polygonPoints: { orderBy: { pointOrder: "asc" } },
//       },
//       orderBy: { createdAt: "desc" },
//     });

//     // Manual cleanup for space-insensitive match
//     const filteredZones = search
//       ? zones.filter((z) => {
//         const name = (z.name || "").replace(/\s+/g, "").toLowerCase();
//         const description = (z.description || "").replace(/\s+/g, "").toLowerCase();
//         const city = (z.city || "").replace(/\s+/g, "").toLowerCase();

//         return (
//           name.includes(search) ||
//           description.includes(search) ||
//           city.includes(search)
//         );
//       })
//       : zones;

//     return responseHandler.success(
//       res,
//       {
//         zones: filteredZones,
//         total: filteredZones.length,
//         page,
//         limit,
//         totalPages: Math.ceil(filteredZones.length / limit),
//       },
//       successCodes.ZONE_LIST_FETCHED
//     );

//   } catch (error) {
//     console.error("Get All Zones Error:", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };

// const getZoneById = async (req, res) => {
//   try {
//     const id = BigInt(req.params.id);

//     const zone = await prisma.zone.findUnique({
//       where: { id },
//       include: {
//         polygonPoints: { orderBy: { pointOrder: "asc" } },
//       },
//     });

//     if (!zone) {
//       return responseHandler.error(res, errorCodes.ZONE_NOT_FOUND);
//     }

//     return responseHandler.success(res, zone, successCodes.ZONE_FETCHED);
//   } catch (error) {
//     console.error("Get Zone Error:", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };

// const updateZone = async (req, res) => {
//   try {
//     const id = BigInt(req.params.id);

//     /* ===============================
//        1️⃣ VALIDATE PAYLOAD
//     =============================== */
//     const parsed = updateZoneSchema.safeParse(req.body);

//     if (!parsed.success) {
//       return responseHandler.error(
//         res,
//         errorCodes.INVALID_PAYLOAD,
//         parsed.error.errors
//       );
//     }

//     const data = parsed.data;

//     /* ===============================
//        2️⃣ CHECK ZONE EXISTS
//     =============================== */
//     const exists = await prisma.zone.findUnique({ where: { id } });
//     if (!exists) {
//       return responseHandler.error(res, errorCodes.ZONE_NOT_FOUND);
//     }

//     /* ===============================
//        3️⃣ FETCH OLD H3s (IMPORTANT 🔥)
//     =============================== */
//     const oldH3s = await prisma.zoneH3.findMany({
//       where: { zoneId: id },
//       select: { h3: true }
//     });

//     /* ===============================
//        4️⃣ DB TRANSACTION
//     =============================== */
//     const result = await prisma.$transaction(async (tx) => {
//       const updateData = { ...data };
//       delete updateData.polygon;

//       const zone = await tx.zone.update({
//         where: { id },
//         data: updateData
//       });

//       if (data.polygon && data.polygon.length >= 3) {
//         // remove old polygon + H3
//         await tx.zonePolygonPoint.deleteMany({ where: { zoneId: id } });
//         await tx.zoneH3.deleteMany({ where: { zoneId: id } });

//         // insert polygon points
//         await tx.zonePolygonPoint.createMany({
//           data: data.polygon.map((p, i) => ({
//             zoneId: id,
//             lat: Number(p.lat),
//             lng: Number(p.lng),
//             pointOrder: i + 1
//           }))
//         });

//         const points = await tx.zonePolygonPoint.findMany({
//           where: { zoneId: id },
//           orderBy: { pointOrder: "asc" }
//         });

//         const h3Polygon = toH3Polygon(points);
//         const h3Indexes = polygonToCells(h3Polygon, H3_RESOLUTION);

//         if (!h3Indexes.length) {
//           throw new Error("H3 regeneration failed");
//         }

//         await tx.zoneH3.createMany({
//           data: h3Indexes.map(h3 => ({ zoneId: id, h3 })),
//           skipDuplicates: true
//         });
//       }

//       return zone;
//     });

//     /* ===============================
//        5️⃣ REDIS SYNC (FULLY FIXED ✅)
//     =============================== */
//     const pipeline = redis.multi();

//     // ❌ Remove ALL OLD H3s from Redis
//     for (const { h3 } of oldH3s) {
//       pipeline.del(`zone:h3:${h3}`);
//     }

//     if (result.isActive === false) {
//       // zone disabled
//       pipeline.del(`zone:data:${id}`);
//     } else {
//       // fetch NEW H3s
//       const newH3s = await prisma.zoneH3.findMany({
//         where: { zoneId: id },
//         select: { h3: true }
//       });

//       // ✅ add new H3 mappings
//       for (const { h3 } of newH3s) {
//         pipeline.set(`zone:h3:${h3}`, id.toString());
//       }

//       // ✅ update zone data
//       pipeline.set(
//         `zone:data:${id}`,
//         JSON.stringify({
//           id: id.toString(),
//           name: result.name,
//           multiplier: result.multiplier,
//           disableRegularPackages: result.disableRegularPackages
//         })
//       );
//     }

//     await pipeline.exec();

//     /* ===============================
//        6️⃣ RESPONSE
//     =============================== */
//     return responseHandler.success(
//       res,
//       result,
//       successCodes.ZONE_UPDATED
//     );

//   } catch (error) {
//     console.error("Zone Update Error:", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };

// const updateZone = async (req, res) => {
//   try {
//     /* ===============================
//        0️⃣ PARSE & VALIDATE ZONE ID
//     =============================== */
//     const zoneId = BigInt(req.params.id);

//     /* ===============================
//        1️⃣ CHECK ZONE EXISTS
//     =============================== */
//     const exists = await prisma.zone.findUnique({
//       where: { id: zoneId },
//       select: { id: true },
//     });

//     if (!exists) {
//       return responseHandler.error(res, errorCodes.ZONE_NOT_FOUND);
//     }

//     /* ===============================
//        2️⃣ VALIDATE PAYLOAD (ZOD)
//     =============================== */
//     const parsed = updateZoneSchema.safeParse(req.body);
//     if (!parsed.success) {
//       return responseHandler.error(
//         res,
//         errorCodes.INVALID_PAYLOAD,
//         parsed.error.errors
//       );
//     }

//     /* ===============================
//        3️⃣ NORMALIZE + DEDUPE TRANSLATIONS
//     =============================== */
//     const rawTranslations = parsed.data.translation ?? [];

//     const map = new Map();
//     for (const t of rawTranslations) {
//       map.set(t.languageCode, t); // dedupe by language
//     }

//     const validatedTranslations = [...map.values()].map(t => ({
//       language: t.languageCode,
//       name: t.name,
//       description: t.description ?? null,
//     }));

//     /* ===============================
//        4️⃣ EXTRACT ZONE DATA
//     =============================== */
//     const {
//       polygon,
//       translation,
//       translations: _ignore,
//       ...zoneData
//     } = parsed.data;

//     /* ===============================
//        5️⃣ SNAPSHOT OLD H3s (FOR REDIS CLEANUP)
//     =============================== */
//     const oldH3s = await prisma.zoneH3.findMany({
//       where: { zoneId },
//       select: { h3: true },
//     });

//     /* ===============================
//        6️⃣ TRANSACTION
//     =============================== */
//     const result = await prisma.$transaction(async (tx) => {
//       /* ---- UPDATE ZONE + TRANSLATIONS ---- */
//       const zone = await tx.zone.update({
//         where: { id: zoneId },
//         data: {
//           ...zoneData,

//           // 🔥 REPLACE TRANSLATIONS (CORRECT RELATION)
//           ...(validatedTranslations.length && {
//             zoneTranslations: {
//               deleteMany: {},
//               create: validatedTranslations,
//             },
//           }),
//         },
//         include: {
//           zoneTranslations: true,
//         },
//       });

//       /* ---- POLYGON + H3 REGEN ---- */
//       if (polygon?.length >= 3) {
//         await tx.zonePolygonPoint.deleteMany({
//           where: { zoneId },
//         });

//         await tx.zoneH3.deleteMany({
//           where: { zoneId },
//         });

//         await tx.zonePolygonPoint.createMany({
//           data: polygon.map((p, index) => ({
//             zoneId,
//             lat: Number(p.lat),
//             lng: Number(p.lng),
//             pointOrder: index + 1,
//           })),
//         });

//         const points = await tx.zonePolygonPoint.findMany({
//           where: { zoneId },
//           orderBy: { pointOrder: "asc" },
//         });

//         const h3Polygon = toH3Polygon(points);
//         const h3Indexes = polygonToCells(h3Polygon, H3_RESOLUTION);

//         if (!h3Indexes.length) {
//           throw new Error("H3 regeneration failed");
//         }

//         await tx.zoneH3.createMany({
//           data: h3Indexes.map(h3 => ({
//             zoneId,
//             h3,
//           })),
//           skipDuplicates: true,
//         });
//       }

//       return zone;
//     });

//     /* ===============================
//        7️⃣ REDIS SYNC
//     =============================== */
//     const pipeline = redis.multi();

//     // Remove old H3 mappings
//     for (const { h3 } of oldH3s) {
//       pipeline.del(`zone:h3:${h3}`);
//     }

//     if (result.isActive === false) {
//       pipeline.del(`zone:data:${zoneId}`);
//     } else {
//       const newH3s = await prisma.zoneH3.findMany({
//         where: { zoneId },
//         select: { h3: true },
//       });

//       const name = result.zoneTranslations?.[0]?.name ?? "";

//       for (const { h3 } of newH3s) {
//         pipeline.set(`zone:h3:${h3}`, zoneId.toString());
//       }

//       pipeline.set(
//         `zone:data:${zoneId}`,
//         JSON.stringify({
//           id: zoneId.toString(),
//           name,
//           multiplier: result.multiplier,
//           disableRegularPackages: result.disableRegularPackages,
//         })
//       );
//     }

//     await pipeline.exec();

//     /* ===============================
//        8️⃣ RESPONSE
//     =============================== */
//     return responseHandler.success(
//       res,
//       result,
//       successCodes.ZONE_UPDATED
//     );

//   } catch (error) {
//     console.error("Zone Update Error:", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR);
//   }
// };

const updateZone = async (req, res) => {
  try {
    /* ===============================
       0️⃣ PARSE ZONE ID
    =============================== */
    const zoneId = BigInt(req.params.id);

    /* ===============================
       1️⃣ CHECK ZONE EXISTS
    =============================== */
    const exists = await prisma.zone.findUnique({
      where: { id: zoneId },
      select: { id: true }
    });

    if (!exists) {
      return responseHandler.error(res, errorCodes.ZONE_NOT_FOUND);
    }

    /* ===============================
       2️⃣ VALIDATE PAYLOAD
    =============================== */
    const parsed = updateZoneSchema.safeParse(req.body);
    if (!parsed.success) {
      return responseHandler.error(
        res,
        errorCodes.INVALID_PAYLOAD,
        parsed.error.errors
      );
    }

    /* ===============================
       3️⃣ NORMALIZE & DEDUPE TRANSLATIONS
    =============================== */
    const translationMap = new Map();
    for (const t of parsed.data.translation ?? []) {
      translationMap.set(t.languageCode, t);
    }

    const validatedTranslations = [...translationMap.values()].map(t => ({
      language: t.languageCode,
      name: t.name,
      description: t.description ?? null
    }));

    const {
      polygon,
      translation,
      translations: _ignore,
      ...zoneData
    } = parsed.data;

    /* ===============================
       4️⃣ FETCH CURRENT POLYGON + H3
    =============================== */
    const [oldPolygon, oldH3s] = await Promise.all([
      prisma.zonePolygonPoint.findMany({
        where: { zoneId },
        orderBy: { pointOrder: "asc" },
        select: { lat: true, lng: true }
      }),
      prisma.zoneH3.findMany({
        where: { zoneId },
        select: { h3: true }
      })
    ]);

    /* ===============================
       5️⃣ DETECT POLYGON CHANGE
    =============================== */
    const polygonChanged =
      polygon &&
      (
        polygon.length !== oldPolygon.length ||
        polygon.some((p, i) =>
          Number(p.lat) !== Number(oldPolygon[i]?.lat) ||
          Number(p.lng) !== Number(oldPolygon[i]?.lng)
        )
      );

    /* ===============================
       6️⃣ TRANSACTION (DB = SOURCE OF TRUTH)
    =============================== */
    const result = await prisma.$transaction(async (tx) => {
      /* ---- UPDATE ZONE + TRANSLATIONS ---- */
      const zone = await tx.zone.update({
        where: { id: zoneId },
        data: {
          ...zoneData,
          ...(validatedTranslations.length && {
            zoneTranslations: {
              deleteMany: {},
              create: validatedTranslations
            }
          })
        },
        include: { zoneTranslations: true }
      });

      /* ---- REGENERATE POLYGON + H3 (ONLY IF CHANGED) ---- */
      if (polygonChanged && polygon.length >= 3) {
        await tx.zonePolygonPoint.deleteMany({ where: { zoneId } });
        await tx.zoneH3.deleteMany({ where: { zoneId } });

        await tx.zonePolygonPoint.createMany({
          data: polygon.map((p, index) => ({
            zoneId,
            lat: Number(p.lat),
            lng: Number(p.lng),
            pointOrder: index + 1
          }))
        });

        const h3Polygon = toH3Polygon(polygon);
        const h3Indexes = polygonToCells(h3Polygon, H3_RESOLUTION);

        if (!h3Indexes.length) {
          throw new Error("H3 regeneration failed");
        }

        await tx.zoneH3.createMany({
          data: h3Indexes.map(h3 => ({ zoneId, h3 })),
          skipDuplicates: true
        });
      }

      return zone;
    });

    /* ===============================
       7️⃣ REDIS SYNC (ONLY WHAT CHANGED)
    =============================== */
    const pipeline = redis.multi();

    // Remove old H3 mappings ONLY if polygon changed
    if (polygonChanged) {
      for (const { h3 } of oldH3s) {
        pipeline.del(`zone:h3:${h3}`);
      }
    }

    if (result.isActive === false) {
      pipeline.del(`zone:data:${zoneId}`);
    } else {
      const activeH3s = polygonChanged
        ? await prisma.zoneH3.findMany({
            where: { zoneId },
            select: { h3: true }
          })
        : oldH3s;

      for (const { h3 } of activeH3s) {
        pipeline.set(`zone:h3:${h3}`, zoneId.toString());
      }

      pipeline.set(
        `zone:data:${zoneId}`,
        JSON.stringify({
          id: zoneId.toString(),
          name: result.zoneTranslations?.[0]?.name ?? "",
          multiplier: result.multiplier,
          disableRegularPackages: result.disableRegularPackages
        })
      );
    }

    await pipeline.exec();

    /* ===============================
       8️⃣ RESPONSE
    =============================== */
    return responseHandler.success(
      res,
      result,
      successCodes.ZONE_UPDATED
    );

  } catch (error) {
    console.error("Zone Update Error:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const deleteZone = async (req, res) => {
  try {
    const id = BigInt(req.params.id);

    const zone = await prisma.zone.findUnique({
      where: { id },
      include: { zoneH3s: true }
    });

    if (!zone) {
      return responseHandler.error(res, errorCodes.ZONE_NOT_FOUND);
    }

    /* ===============================
       1️⃣ DELETE FROM DB (CASCADE)
    =============================== */
    await prisma.zone.delete({ where: { id } });

    /* ===============================
       2️⃣ CLEAN REDIS (CRITICAL)
    =============================== */

    // Remove all H3 → zone mappings
    for (const { h3 } of zone.zoneH3s) {
      await redis.del(`zone:h3:${h3}`);
    }

    // Remove zone metadata
    await redis.del(`zone:data:${id}`);

    return responseHandler.success(
      res,
      {},
      successCodes.ZONE_DELETED
    );

  } catch (error) {
    console.error("Delete Zone Error:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const getSurgeHeatmap = async (req, res) => {
  try {
    /* ===============================
       FETCH ALL ACTIVE SURGE KEYS
    =============================== */
    const keys = await redis.keys("surge:h3:*");

    if (!keys.length) {
      return res.json({
        cells: [],
        count: 0
      });
    }

    /* ===============================
       PIPELINE FETCH (FAST)
    =============================== */
    const pipe = redis.pipeline();
    keys.forEach(k => pipe.get(k));

    const results = await pipe.exec();

    const cells = [];

    results.forEach(([, value], idx) => {
      if (!value) return;

      const data = JSON.parse(value);
      const h3 = keys[idx].replace("surge:h3:", "");

      cells.push({
        h3,
        multiplier: Number(data.multiplier),
        demand: Number(data.demand),
        supply: Number(data.supply)
      });
    });

    return res.json({
      cells,
      count: cells.length
    });

  } catch (err) {
    console.error("❌ Heatmap Error:", err);
    return res.status(500).json({
      message: "Failed to load surge heatmap"
    });
  }
};

const getSurgeHistory = async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Number(req.query.limit || 20));
    const skip = (page - 1) * limit;
    const { h3 } = req.query;

    const where = h3 ? { h3 } : {};

    /* ===============================
       PARALLEL QUERIES
    =============================== */
    const [list, total] = await Promise.all([
      prisma.surgeHistory.findMany({
        where,
        orderBy: { startedAt: "desc" },
        skip,
        take: limit
      }),
      prisma.surgeHistory.count({ where })
    ]);

    const formatted = list.map(r => ({
      h3: r.h3,
      multiplier: Number(r.multiplier),
      demand: r.demand,
      supply: r.supply,
      startedAt: r.startedAt,
      endedAt: r.endedAt,
      durationSeconds: r.endedAt
        ? Math.floor((r.endedAt - r.startedAt) / 1000)
        : null
    }));

    return res.json({
      list: formatted,
      page,
      limit,
      total
    });

  } catch (err) {
    console.error("❌ Surge History Error:", err);
    return res.status(500).json({
      message: "Failed to load surge history"
    });
  }
};


export default {
  createZone,
  getAllZones,
  getZoneById,
  updateZone,
  deleteZone,
  getSurgeHeatmap,
  getSurgeHistory
};
