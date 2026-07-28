import errorCodes from "#utils/errorCodes.js";
import successCodes from "#utils/successCodes.js";
import responseHandler from "#utils/responseHandler.js";
import prisma from "../../database/db.js";
import handleZodErrors from "#utils/errorHandler.js";

const createKioskDevice = async (req, res) => {
  try {
    let {
      zoneId,
      gateNumber,
      terminalNumber,
      printingEnabled,
      posEnabled,
      address,
      locationType,
      isActive,
      gatePhoto,
      translations,
    } = req.body;

    if (!zoneId || !gateNumber) {
      return responseHandler.error(res, "Missing required fields");
    }

    zoneId = BigInt(zoneId);
    printingEnabled = Boolean(printingEnabled);
    posEnabled = Boolean(posEnabled);
    isActive = Boolean(isActive);

    if (!Array.isArray(translations)) {
      return responseHandler.error(res, "Invalid translations format");
    }

    const existingKiosk = await prisma.kiosk.findFirst({
      where: {
        zoneId,
        gateNumber: gateNumber.trim(),
      },
    });

    if (existingKiosk) {
      return responseHandler.error(
        res,
        "Kiosk already exists for this Zone and Gate Number",
      );
    }

    const newKiosk = await prisma.kiosk.create({
      data: {
        zoneId,
        gateNumber: gateNumber.trim(),
        terminalNumber: terminalNumber || null,
        printingEnabled,
        locationType,
        posEnabled,
        address,
        gatePhoto,
        isActive,
        translations: {
          create: translations.map((item) => ({
            language: item.languageCode,
            locationType: item.locationType,
          })),
        },
      },
      include: { translations: true },
    });

    return responseHandler.success(res, newKiosk, "Kiosk created successfully");
  } catch (error) {
    console.error("Create Kiosk Error:", error);
    return responseHandler.error(res, "Something went wrong");
  }
};

const getKioskList = async (req, res) => {
  try {
    let { page = 1, limit = 10 } = req.query;

    page = parseInt(page);
    limit = parseInt(limit);

    const skip = (page - 1) * limit;

    // ✅ fetch kiosks
    const kioskDeviceList = await prisma.kiosk.findMany({
      skip,
      take: limit,
      orderBy: {
        createdAt: "desc",
      },
    });

    // ✅ count kiosks (FIXED)
    const total = await prisma.kiosk.count();

    return responseHandler.success(
      res,
      {
        kioskDeviceList,
        total,
        totalPages: Math.ceil(total / limit),
        page,
        limit,
      },
      successCodes.KIOSK_DATA_FETCHED, // better constant
    );
  } catch (error) {
    console.error(error);
    return handleZodErrors(res, error);
  }
};

const getKioskDeviceById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return responseHandler.error(res, "Kiosk ID is required");
    }

    const kiosk = await prisma.kiosk.findUnique({
      where: {
        id: BigInt(id), // convert if your id is BigInt
      },
      include: {
        translations: true, // include translations
      },
    });

    if (!kiosk) {
      return responseHandler.error(res, "Kiosk not found");
    }

    return responseHandler.success(res, kiosk, successCodes.KIOSK_DATA_FETCHED);
  } catch (error) {
    console.error("Get Kiosk By ID Error:", error);
    return responseHandler.error(res, "Something went wrong");
  }
};

const updateKioskDevice = async (req, res) => {
  try {
    const { id } = req.params; // ✅ FIX HERE

    let {
      zoneId,
      gateNumber,
      terminalNumber,
      printingEnabled,
      posEnabled,
      address,
      locationType,
      isActive,
      gatePhoto,
      translations,
    } = req.body;

    if (!id) {
      return responseHandler.error(res, "Kiosk ID is required");
    }

    const kioskId = BigInt(id);

    const existingKiosk = await prisma.kiosk.findUnique({
      where: { id: kioskId },
      include: { translations: true },
    });

    if (!existingKiosk) {
      return responseHandler.error(res, "Kiosk not found");
    }

    if (zoneId !== undefined) zoneId = BigInt(zoneId);
    if (printingEnabled !== undefined)
      printingEnabled = Boolean(printingEnabled);
    if (posEnabled !== undefined) posEnabled = Boolean(posEnabled);
    if (isActive !== undefined) isActive = Boolean(isActive);

    // Duplicate check
    if (zoneId !== undefined && gateNumber) {
      const duplicateKiosk = await prisma.kiosk.findFirst({
        where: {
          zoneId,
          gateNumber: gateNumber.trim(),
          NOT: { id: kioskId },
        },
      });

      if (duplicateKiosk) {
        return responseHandler.error(
          res,
          "Another kiosk already exists for this Zone and Gate Number",
        );
      }
    }

    const updatedKiosk = await prisma.kiosk.update({
      where: { id: kioskId },
      data: {
        zoneId: zoneId !== undefined ? zoneId : existingKiosk.zoneId,
        gateNumber: gateNumber ? gateNumber.trim() : existingKiosk.gateNumber,
        terminalNumber:
          terminalNumber !== undefined
            ? terminalNumber
            : existingKiosk.terminalNumber,
        printingEnabled:
          printingEnabled !== undefined
            ? printingEnabled
            : existingKiosk.printingEnabled,
        posEnabled:
          posEnabled !== undefined ? posEnabled : existingKiosk.posEnabled,
        isActive: isActive !== undefined ? isActive : existingKiosk.isActive,
        address: address !== undefined ? address : existingKiosk.address,
        locationType:
          locationType !== undefined
            ? locationType
            : existingKiosk.locationType,
        gatePhoto:
          gatePhoto !== undefined ? gatePhoto : existingKiosk.gatePhoto,

        translations: translations
          ? {
              deleteMany: {},
              create: translations.map((item) => ({
                language: item.languageCode,
                locationType: item.locationType,
              })),
            }
          : undefined,
      },
      include: { translations: true },
    });

    return responseHandler.success(
      res,
      updatedKiosk,
      "Kiosk updated successfully",
    );
  } catch (error) {
    console.error("Update Kiosk Error:", error);
    return responseHandler.error(res, "Something went wrong");
  }
};

export default {
  createKioskDevice,
  getKioskList,
  updateKioskDevice,
  getKioskDeviceById,
};
