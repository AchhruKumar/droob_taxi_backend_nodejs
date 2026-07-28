import handleZodErrors from "#utils/errorHandler.js";
import responseHandler from "#utils/responseHandler.js";
import successCodes from "#utils/successCodes.js";
import prisma from "../../database/db.js";
import { Prisma } from "../../generated/prisma/index.js";
import errorCodes from "#utils/errorCodes.js";
import { requestFood } from "../../queues/services/index.js";
import { io } from "../../socket/socket.js";
import { dayjs, utcTime } from "#utils/dayjs.js";
import {
  documentSchema,
  vehicleSchema,
  vehicleTypeSchema,
  vehicleBrandSchema,
  resturantCategorySchema,
  resturantSubCategorySchema,
  resturantUserSchema,
  resturantMenuSchema,
  restaurantVehicleSchema,
  attributeSchema,
} from "./restaurant.validation.js";
import {
  generatePresignedDownloadUrl,
  generatePresignedUploadUrl,
} from "#utils/s3.js";
import { name } from "ejs";
import { redis } from "../../database/redis.js";
import { trimStringsDeep } from "#utils/common.js";
import { notificationQueue } from "../../queues/index.js";
import twillio from "#utils/twillio.js";
import { generateHashedPassword } from "#utils/index.js";
import { emailVerifiedTemplate } from "#utils/emailTemplates/emailVerified.js";
import { addrestaurantDetails } from "#utils/emailTemplates/addrestaurantData.js";
import { sendEmail } from "#utils/emailServer.js";
import moment from "moment-timezone";
import axios from "axios";
import { sendFoodOrderUpdatesPushNotification } from "#utils/firebaseFunction.js";
import { distance } from "@turf/turf";

const deleteVehicleType = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if this vehicle type is in use
    const vehiclesUsingType = await prisma.vehicles.findFirst({
      where: { vehicleTypeId: BigInt(id) },
    });

    if (vehiclesUsingType) {
      return responseHandler.error(res, errorCodes.VEHICLE_TYPE_IN_USE);
    }

    // Proceed with deletion if not in use
    const detail = await prisma.vehicleTypes.delete({
      where: { id: BigInt(id) },
    });

    return responseHandler.success(res, {}, successCodes.VEHICLE_TYPE_DELETED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const vehicleTypeEnable = async (req, res) => {
  try {
    const { id } = req.params;
    const detail = await prisma.vehicleTypes.update({
      where: {
        id: BigInt(id),
      },
      data: {
        isActive: true,
      },
    });
    return responseHandler.success(
      res,
      detail,
      `Vehicle Type Enabled Successfully`,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const vehicleTypeDisable = async (req, res) => {
  try {
    const { id } = req.params;
    const detail = await prisma.vehicleTypes.update({
      where: {
        id: BigInt(id),
      },
      data: {
        isActive: false,
      },
    });
    return responseHandler.success(
      res,
      detail,
      `Vehicle Type Disabled Successfully`,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const createVehicleTypeWithPricing = async (req, res) => {
  try {
    const validateBody = vehicleTypeSchema.parse(trimStringsDeep(req.body));

    // Check if category exists
    const categoryExists = await prisma.vehicleCategory.findUnique({
      where: { id: validateBody.categoryId },
    });

    if (!categoryExists) {
      return responseHandler.error(res, errorCodes.VEHICLE_CATEGORY_NOT_FOUND);
    }

    // Check for duplicate translations
    const existingTranslation = await prisma.vehicleTypesTranslation.findFirst({
      where: {
        OR: validateBody.translation.map((t) => ({ name: t.name })),
      },
    });

    if (existingTranslation) {
      return responseHandler.error(res, errorCodes.VEHICLE_TYPE_ALREADY_EXISTS);
    }

    const vehicleType = await prisma.vehicleTypes.create({
      data: {
        categoryId: validateBody.categoryId,
        for: validateBody.for,
        VehiclePricing: {
          create: validateBody.pricing,
        },
        translations: {
          create: validateBody.translation,
        },
      },
      include: {
        VehiclePricing: true,
        translations: true,
        category: true,
      },
    });

    return responseHandler.success(
      res,
      vehicleType,
      successCodes.VEHICLE_TYPE_CREATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const vehicleUpdateWithPricing = async (req, res) => {
  try {
    const { id } = req.params;
    const validateBody = vehicleTypeSchema
      .extend({ pricing: vehicleTypeSchema.shape.pricing.partial() })
      .partial()
      .parse(req.body);

    const existingVehicleType = await prisma.vehicleTypes.findUnique({
      where: { id: BigInt(id) },
      include: { translations: true },
    });

    if (!existingVehicleType) {
      return responseHandler.error(res, errorCodes.VEHICLE_TYPE_NOT_FOUND);
    }

    await prisma.$transaction(async (txn) => {
      // Update main vehicle type
      await txn.vehicleTypes.update({
        where: { id: BigInt(id) },
        data: {
          categoryId: validateBody.categoryId,
          for: validateBody.for,
        },
      });

      // Update pricing if provided
      if (validateBody.pricing) {
        await txn.vehiclePricing.update({
          where: { vehicleTypeId: BigInt(id) },
          data: validateBody.pricing,
        });
      }

      // Update or create translations
      if (validateBody.translation) {
        for (const t of validateBody.translation) {
          const existingTranslation =
            await txn.vehicleTypesTranslation.findFirst({
              where: {
                vehicleTypeId: BigInt(id),
                languageCode: t.languageCode,
              },
            });

          if (existingTranslation) {
            await txn.vehicleTypesTranslation.update({
              where: { id: existingTranslation.id },
              data: { name: t.name },
            });
          } else {
            await txn.vehicleTypesTranslation.create({
              data: { vehicleTypeId: BigInt(id), ...t },
            });
          }
        }
      }
    });

    // Fetch updated vehicle type
    const updatedVehicleType = await prisma.vehicleTypes.findUnique({
      where: { id: BigInt(id) },
      include: { VehiclePricing: true, translations: true },
    });

    return responseHandler.success(
      res,
      updatedVehicleType,
      successCodes.VEHICLE_TYPE_UPDATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getAllVehicleTypesWithPricing = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "" } = req.query;
    const userLang = res.locals.lang || "en";

    const pageNumber = Math.max(1, parseInt(page, 10));
    const pageSize = Math.max(1, parseInt(limit, 10));
    const skip = (pageNumber - 1) * pageSize;

    // Build translation filter
    const translationFilter = {
      languageCode: userLang,
      ...(search
        ? { name: { contains: search.trim(), mode: "insensitive" } }
        : {}),
    };

    // Fetch total count
    const totalCount = await prisma.vehicleTypes.count({
      where: {
        isActive: true,
        translations: { some: translationFilter },
      },
    });

    // Fetch paginated data
    const vehicleTypes = await prisma.vehicleTypes.findMany({
      where: {
        isActive: true,
        translations: { some: translationFilter },
      },
      include: {
        category: {
          select: {
            id: true,
            translations: {
              where: { languageCode: userLang },
              select: { name: true, description: true },
            },
          },
        },
        VehiclePricing: true,
        translations: {
          where: { languageCode: userLang },
          select: { name: true },
        },
      },
      skip,
      take: pageSize,
      orderBy: { createdAt: "desc" },
    });

    // Transform response
    const data = vehicleTypes.map((v) => ({
      id: v.id,
      name: v.translations[0]?.name || null,
      for: v.for,
      maxPassengers: v.maxPassengers,
      isActive: v.isActive,
      category: {
        id: v.category.id,
        name: v.category.translations[0]?.name || null,
        description: v.category.translations[0]?.description || null,
      },
      pricing: v.VehiclePricing || null,
    }));

    return responseHandler.success(
      res,
      {
        data,
        total: totalCount,
        page: pageNumber,
        limit: pageSize,
        totalPages: Math.ceil(totalCount / pageSize),
      },
      successCodes.VEHICLE_TYPES_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getVehicleTypeByID = async (req, res) => {
  try {
    const { id } = req.params;
    const userLang = res.locals.lang || "en";

    const vehicleType = await prisma.vehicleTypes.findUnique({
      where: { id: BigInt(id) },
      include: {
        category: true,
        VehiclePricing: true,
        translations: true,
      },
    });

    if (!vehicleType) {
      return responseHandler.error(res, errorCodes.VEHICLE_TYPE_NOT_FOUND);
    }

    // Pick translation for user's language
    const translation =
      vehicleType.translations.find((t) => t.languageCode === userLang) ||
      vehicleType.translations[0]; // fallback

    const detail = {
      id: vehicleType.id,
      name: translation?.name || "",
      for: vehicleType.for,
      maxPassengers: vehicleType.maxPassengers,
      isActive: vehicleType.isActive,
      category: {
        id: vehicleType.category.id,
        name: vehicleType.category.name,
      },
      pricing: vehicleType.VehiclePricing || null,
    };

    return responseHandler.success(
      res,
      detail,
      successCodes.VEHICLE_TYPES_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Vehicle

const createRestaurantVehicle = async (req, res) => {
  try {
    const validatedData = restaurantVehicleSchema.parse(req.body);

    const vehicle = await prisma.restaurantVehicles.create({
      data: validatedData,
    });

    return responseHandler.success(
      res,
      vehicle,
      "Restaurant Vehicle Created Successfully",
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getAllRestaurantVehicles = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "" } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    const where = {
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { vehicleNumber: { contains: search, mode: "insensitive" } },
        { model: { contains: search, mode: "insensitive" } },
        { type: { contains: search, mode: "insensitive" } },
      ],
    };

    const [vehicles, total] = await Promise.all([
      prisma.restaurantVehicles.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.restaurantVehicles.count({ where }),
    ]);

    return responseHandler.success(
      res,
      {
        vehicles,
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(total / take),
      },
      "Restaurant Vehicles Fetched Successfully",
    );
  } catch (error) {
    console.error("Error fetching restaurant vehicles:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getRestaurantVehicleById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!id || isNaN(id)) {
      return responseHandler.error(res, errorCodes.INVALID_FIELDS);
    }

    const vehicle = await prisma.restaurantVehicles.findUnique({
      where: { id: BigInt(id) },
    });

    if (!vehicle) {
      return responseHandler.error(res, errorCodes.VEHICLE_NOT_FOUND);
    }

    return responseHandler.success(
      res,
      vehicle,
      "Vehicle Details Fetched Successfully",
    );
  } catch (error) {
    console.error("Error fetching vehicle details:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const createVehicle = async (req, res) => {
  try {
    console.log(req.user);
    const validatedData = vehicleSchema.parse(req.body);
    const driverId = BigInt(req.user.id); // Ensure BigInt

    // Check if license plate already exists
    const existingVehicle = await prisma.vehicles.findUnique({
      where: { licensePlate: validatedData.licensePlate },
    });
    if (existingVehicle)
      return responseHandler.error(res, errorCodes.VEHICLE_ALREADY_EXISTS);

    // Create new vehicle
    const vehicle = await prisma.vehicles.create({
      data: { driverId, ...validatedData },
    });

    try {
      const payload = {
        service: "vehicle",
        translations: [
          {
            languageCode: "en",
            title: "New vehicle onboarding request",
          },
          {
            languageCode: "ar",
            title: "طلب تسجيل مركبة جديدة",
          },
        ],
      };

      await notificationQueue.add("notify-admin", payload, {
        jobId: `admin-vehicle-${Date.now()}`,
      });
    } catch (notifyErr) {
      console.warn("vehicle notification error", notifyErr.message);
    }

    return responseHandler.success(res, vehicle, successCodes.VEHICLE_CREATED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getUserVehicles = async (req, res) => {
  try {
    const driverId = BigInt(req.user.id);

    const vehicles = await prisma.vehicles.findUnique({
      where: { driverId },
      include: {
        vehicleType: true,
      },
    });

    return responseHandler.success(
      res,
      vehicles ? vehicles : [],
      successCodes.VEHICLE_LIST_FETCHED,
    );
  } catch (error) {
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getVehicleById = async (req, res) => {
  try {
    const { id: vehicleId } = req.params;

    if (!vehicleId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const vehicle = await prisma.vehicles.findUnique({
      where: { id: vehicleId },
      select: {
        id: true,
        make: true,
        model: true,
        year: true,
        licensePlate: true,
        drivingLicense: true,
        color: true,
        maxRiders: true,
        isApproved: true,
        approvalStatus: true,
        createdAt: true,
        updatedAt: true,
        vehicleType: {
          select: {
            id: true,
            name: true,
          },
        },
        driver: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    if (!vehicle)
      return responseHandler.error(res, errorCodes.VEHICLE_NOT_FOUND);

    return responseHandler.success(res, vehicle, successCodes.VEHICLE_FETCHED);
  } catch (error) {
    console.error("Error fetching vehicle:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

// const getAllVehiclesForAdmin = async (req, res) => {
//     try {
//         console.log('Fetching vehicles');

//         // Extract pagination params with default values
//         const page = parseInt(req.query.page) || 1; // Default: page 1
//         const limit = parseInt(req.query.limit) || 10; // Default: 10 per page
//         const skip = (page - 1) * limit;

//         // Extract filtering options
//         const { make, model, year, color, vehicleTypeId } = req.query;

//         // Extract search keyword
//         const search = req.query.search || '';

//         // Construct filters
//         const filters = {
//             AND: [
//                 make ? { make: { contains: make, mode: 'insensitive' } } : {},
//                 model ? { model: { contains: model, mode: 'insensitive' } } : {},
//                 year ? { year: parseInt(year) } : {},
//                 color ? { color: { contains: color, mode: 'insensitive' } } : {},
//                 vehicleTypeId ? { vehicleTypeId: BigInt(vehicleTypeId) } : {},
//                 search ? {
//                     OR: [
//                         { make: { contains: search, mode: 'insensitive' } },
//                         { model: { contains: search, mode: 'insensitive' } },
//                         { licensePlate: { contains: search, mode: 'insensitive' } }
//                     ]
//                 } : {}
//             ]
//         };

//         // Fetch total count for pagination
//         const totalCount = await prisma.vehicles.count({ where: filters });

//         // Fetch vehicles with filters, pagination, and sorting
//         const vehicles = await prisma.vehicles.findMany({
//             where: filters,
//             select: {
//                 id: true,
//                 driverId: true,
//                 make: true,
//                 model: true,
//                 year: true,
//                 licensePlate: true,
//                 color: true,
//                 maxRiders: true,
//                 isApproved: true,
//                 approvalStatus: true,
//                 createdAt: true,
//                 updatedAt: true,
//                 vehicleType: {
//                     select: {
//                         id: true,
//                         name: true
//                     }
//                 },
//                 driver: {
//                     select: {
//                         id: true,
//                         firstName: true,
//                         lastName: true
//                     }
//                 }
//             },
//             skip,
//             take: limit,
//             orderBy: { createdAt: 'desc' } // Sorting by newest first
//         });

//         console.log('Vehicles fetched:', vehicles.length);

//         // Return paginated response
//         return responseHandler.success(res, {
//             vehicles,
//             total: totalCount,
//             page,
//             limit,
//         }, successCodes.VEHICLE_LIST_FETCHED);

//     } catch (error) {
//         console.error('Error fetching vehicles:', error);
//         return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
//     }
// };

const getAllVehiclesForAdmin = async (req, res) => {
  try {
    console.log("Fetching vehicles");

    // Extract pagination params with default values
    const page = parseInt(req.query.page) || 1; // Default: page 1
    const limit = parseInt(req.query.limit) || 10; // Default: 10 per page
    const skip = (page - 1) * limit;

    // Extract filtering options
    const { make, model, year, color, vehicleTypeId } = req.query;

    // Extract search keyword
    const search = req.query.search || "";

    // Extract the user's language (default to "en")
    const userLang = res.locals.lang || "en";

    // Construct filters
    const filters = {
      AND: [
        make ? { make: { contains: make, mode: "insensitive" } } : {},
        model ? { model: { contains: model, mode: "insensitive" } } : {},
        year ? { year: parseInt(year) } : {},
        color ? { color: { contains: color, mode: "insensitive" } } : {},
        vehicleTypeId ? { vehicleTypeId: BigInt(vehicleTypeId) } : {},
        search
          ? {
              OR: [
                { make: { contains: search, mode: "insensitive" } },
                { model: { contains: search, mode: "insensitive" } },
                { licensePlate: { contains: search, mode: "insensitive" } },
              ],
            }
          : {},
      ],
    };

    // Fetch total count for pagination
    const totalCount = await prisma.vehicles.count({ where: filters });

    // Fetch vehicles with filters, pagination, and sorting
    const vehicles = await prisma.vehicles.findMany({
      where: filters,
      select: {
        id: true,
        driverId: true,
        make: true,
        model: true,
        year: true,
        licensePlate: true,
        color: true,
        maxRiders: true,
        isApproved: true,
        approvalStatus: true,
        createdAt: true,
        updatedAt: true,
        vehicleType: {
          select: {
            id: true,
            translations: {
              where: {
                languageCode: userLang,
              },
              select: {
                name: true,
              },
            },
          },
        },
        driver: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
      skip,
      take: limit,
      orderBy: { createdAt: "desc" }, // Sorting by newest first
    });

    console.log("Vehicles fetched:", vehicles.length);

    // Return paginated response with translations
    return responseHandler.success(
      res,
      {
        vehicles: vehicles.map((vehicle) => {
          // Ensure there's a translation for the vehicle type, otherwise, fallback to English
          const vehicleTypeName =
            vehicle.vehicleType.translations.length > 0
              ? vehicle.vehicleType.translations[0].name
              : "Unknown"; // Fallback name if no translation is found

          // Remove translations and set the translated name directly
          const { translations, ...vehicleTypeWithoutTranslations } =
            vehicle.vehicleType;
          vehicle.vehicleType = {
            ...vehicleTypeWithoutTranslations,
            name: vehicleTypeName, // Set the translated name without the translations field
          };

          return vehicle;
        }),
        total: totalCount,
        page,
        limit,
      },
      successCodes.VEHICLE_LIST_FETCHED,
    );
  } catch (error) {
    console.error("Error fetching vehicles:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const updateVehicle = async (req, res) => {
  try {
    const vehicleId = BigInt(req.params.id);
    const validatedData = vehicleSchema.partial().parse(req.body);
    const driverId = BigInt(req.user.id);

    // Check if vehicle exists
    const existingVehicle = await prisma.vehicles.findUnique({
      where: { id: vehicleId, driverId },
    });

    if (!existingVehicle)
      return responseHandler.error(res, errorCodes.VEHICLE_NOT_FOUND);

    // Update vehicle
    const updatedVehicle = await prisma.vehicles.update({
      where: { id: vehicleId },
      data: validatedData,
    });

    return responseHandler.success(
      res,
      updatedVehicle,
      successCodes.VEHICLE_UPDATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const deleteVehicle = async (req, res) => {
  try {
    const vehicleId = BigInt(req.params.id);
    const driverId = BigInt(req.user.id);

    // Check if vehicle exists
    const existingVehicle = await prisma.vehicles.findUnique({
      where: { id: vehicleId, driverId },
    });

    if (!existingVehicle)
      return responseHandler.error(res, errorCodes.VEHICLE_NOT_FOUND);

    // Delete vehicle
    await prisma.vehicles.delete({
      where: { id: vehicleId },
    });

    return responseHandler.success(res, {}, successCodes.VEHICLE_DELETED);
  } catch (error) {
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const approveVehicle = async (req, res) => {
  try {
    const { driverId } = req.params;
    console.log("driverIds", req.params);

    const [vehicle, documents] = await prisma.$transaction([
      prisma.vehicles.update({
        where: { driverId: BigInt(driverId) },
        data: { isApproved: true, approvalStatus: "approved" },
      }),
      prisma.documents.updateMany({
        where: { driverId: BigInt(driverId) },
        data: { status: "approved", isApproved: true },
      }),
    ]);

    return responseHandler.success(
      res,
      { vehicle, documents },
      successCodes.VEHICLE_APPROVED,
    );
  } catch (error) {
    console.log("Error approving vehicle:", error);
    return responseHandler.error(
      res,
      errorCodes.INTERNAL_SERVER_ERROR,
      error.message,
    );
  }
};

const rejectVehicle = async (req, res) => {
  try {
    const { driverId } = req.params;
    const { note } = req.body; // Optional rejection note

    return await prisma.$transaction(async (txn) => {
      const profile = await txn.profiles.findUnique({
        where: {
          id: BigInt(driverId),
        },
        select: {
          authId: true,
          auth: {
            select: {
              countryCode: true,
              phoneNumber: true,
            },
          },
        },
      });

      console.log("should delete", profile);

      if (!profile.authId) {
        console.log("!profile.authId");
        await txn.profiles.delete({
          where: {
            id: BigInt(driverId),
          },
        });
      } else {
        console.log("profile.authId else");
        const result = await txn.auth.delete({
          where: {
            id: profile.authId,
          },
        });

        if (result) {
          await twillio.sendSMS(
            `${profile.auth.countryCode}${profile.auth.phoneNumber}`,
            note,
          );
          console.log("Message Send");
        } else {
          console.log("Message Not send");
        }
      }

      return responseHandler.success(res, {}, successCodes.VEHICLE_REJECTED);
    });

    // const [vehicle, documents] = await prisma.$transaction([

    //     // Check if vehicle exists
    //     prisma.vehicles.update({
    //         where: { driverId: BigInt(driverId) },
    //         data: { isApproved: false, approvalStatus: "rejected" },
    //     }),
    //     prisma.documents.updateMany({
    //         where: { driverId: BigInt(driverId) },
    //         data: { status: "rejected", isApproved: false, note: note || null },
    //     })

    // ])
  } catch (error) {
    console.log("approve all vehicles :", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

// Document

// Create a single document
const createDocument = async (req, res) => {
  try {
    const { id } = req.user;
    const validatedData = documentSchema.parse({ driverId: id, ...req.body });

    const document = await prisma.documents.create({ data: validatedData });

    return responseHandler.success(
      res,
      document,
      successCodes.DOCUMENT_CREATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Create multiple documents
const createMultipleDocuments = async (req, res) => {
  try {
    const documents = req.body.documents;
    const { id: driverId } = req.user;

    if (!Array.isArray(documents) || documents.length === 0) {
      return responseHandler.error(
        res,
        errorCodes.INVALID_INPUT,
        "Documents array is required",
      );
    }

    const validatedDocuments = documents.map((doc) =>
      documentSchema.parse({ driverId, ...doc }),
    );

    const createdDocuments = await prisma.documents.createMany({
      data: validatedDocuments,
    });

    return responseHandler.success(
      res,
      createdDocuments,
      successCodes.DOCUMENTS_CREATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Update a document
const updateDocument = async (req, res) => {
  try {
    const { id } = req.params;
    const validatedData = updateDocumentSchema.parse(req.body);

    const updatedDocument = await prisma.documents.update({
      where: { id: BigInt(id) },
      data: validatedData,
    });

    return responseHandler.success(
      res,
      updatedDocument,
      successCodes.DOCUMENT_UPDATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Approve/Reject document with optional note
const approveDocument = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate document existence
    const document = await prisma.documents.findUnique({
      where: { id: BigInt(id) },
    });
    if (!document) {
      return responseHandler.error(res, errorCodes.DOCUMENT_NOT_FOUND);
    }

    // Update status to APPROVED
    const updatedDocument = await prisma.documents.update({
      where: { id: BigInt(id) },
      data: { status: "approved", isApproved: true },
    });

    return responseHandler.success(
      res,
      updatedDocument,
      successCodes.DOCUMENT_APPROVED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const rejectDocument = async (req, res) => {
  try {
    const { id } = req.params;
    const { note } = req.body; // Optional rejection note

    // Validate document existence
    const document = await prisma.documents.findUnique({
      where: { id: BigInt(id) },
    });
    if (!document) {
      return responseHandler.error(res, errorCodes.DOCUMENT_NOT_FOUND);
    }

    // Update status to REJECTED
    const updatedDocument = await prisma.documents.update({
      where: { id: BigInt(id) },
      data: { status: "rejected", isApproved: false, note: note || null },
    });

    return responseHandler.success(
      res,
      updatedDocument,
      successCodes.DOCUMENT_REJECTED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Delete a document
const deleteDocument = async (req, res) => {
  try {
    const { id } = req.params;

    await prisma.documents.delete({ where: { id: BigInt(id) } });

    return responseHandler.success(res, null, successCodes.DOCUMENT_DELETED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Get all documents by driverId
const getAllDriverDocuments = async (req, res) => {
  try {
    const driverId = req.params.id;
    const { documentType, status, page = 1, limit = 10 } = req.query;

    // Convert to appropriate data types
    const pageNumber = parseInt(page);
    const pageSize = parseInt(limit);

    // Validate driverId
    if (!driverId || isNaN(driverId)) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    // Construct the filter object dynamically
    const filters = {
      driverId: BigInt(driverId),
      ...(documentType ? { documentType } : {}),
      ...(status ? { status } : {}),
    };

    // Fetch documents with pagination & filtering
    const documents = await prisma.documents.findMany({
      where: filters,
      skip: (pageNumber - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: "desc" }, // Order by latest created document
    });

    // Get total document count for pagination
    const totalDocuments = await prisma.documents.count({ where: filters });

    return responseHandler.success(
      res,
      {
        documents,
        total: totalDocuments,
        page: Number(pageNumber),
        totalPages: Math.ceil(totalDocuments / pageSize),
        limit: Number(limit),
      },
      successCodes.DOCUMENTS_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Vehicle Category

// const createVehicleCategory = async (req, res) => {
//     try {
//         const validateBody = vehicleCategorySchema.parse(req.body);

//         // Check if category with same name already exists
//         const existing = await prisma.vehicleCategory.findUnique({
//             where: {
//                 name: validateBody.name
//             }
//         });

//         if (existing) {
//             return responseHandler.error(res, errorCodes.VEHICLE_CATEGORY_ALREADY_EXISTS);
//         }

//         const category = await prisma.vehicleCategory.create({
//             data: validateBody
//         });

//         return responseHandler.success(res, category, successCodes.VEHICLE_CATEGORY_CREATED);
//     } catch (error) {
//         return handleZodErrors(res, error);
//     }
// };

// const getAllVehicleCategories = async (req, res) => {
//     try {
//         const { page = 1, limit = 10, search = "" } = req.query;

//         const skip = (parseInt(page) - 1) * parseInt(limit);
//         const take = parseInt(limit);

//         const [categories, totalCount] = await Promise.all([
//             prisma.vehicleCategory.findMany({
//                 where: {
//                     name: {
//                         contains: search,
//                         mode: "insensitive"
//                     }
//                 },
//                 skip,
//                 take,
//                 orderBy: {
//                     createdAt: 'desc'
//                 }
//             }),
//             prisma.vehicleCategory.count({
//                 where: {
//                     name: {
//                         contains: search,
//                         mode: "insensitive"
//                     }
//                 }
//             })
//         ]);

//         if (categories.length === 0) {
//             return responseHandler.error(res, errorCodes.NO_VEHICLE_CATEGORIES_FOUND);
//         }

//         return responseHandler.success(res, {
//             categories,
//             total: totalCount,
//             page: parseInt(page),
//             limit: parseInt(limit),
//             totalPages: Math.ceil(totalCount / limit)
//         }, successCodes.VEHICLE_CATEGORY_LIST_FETCHED);
//     } catch (error) {
//         return handleZodErrors(res, error);
//     }
// };

// const updateVehicleCategory = async (req, res) => {
//     try {
//         const { id } = req.params;
//         const validateBody = vehicleCategorySchema.partial().parse(req.body);

//         // Check if category exists
//         const existingCategory = await prisma.vehicleCategory.findUnique({
//             where: { id: BigInt(id) }
//         });

//         if (!existingCategory) {
//             return responseHandler.error(res, errorCodes.VEHICLE_CATEGORY_NOT_FOUND);
//         }

//         // Update category
//         const updatedCategory = await prisma.vehicleCategory.update({
//             where: { id: BigInt(id) },
//             data: validateBody
//         });

//         return responseHandler.success(res, updatedCategory, successCodes.VEHICLE_CATEGORY_UPDATED);
//     } catch (error) {
//         return handleZodErrors(res, error);
//     }
// }

// const deleteRestaurantCategory = async (req, res) => {
//     try {
//         const { id } = req.params;

//         // Check if category exists
//         const existingCategory = await prisma.vehicleCategory.findUnique({
//             where: { id: BigInt(id) },
//             include: { vehicleTypes: true }
//         });

//         if (!existingCategory) {
//             return responseHandler.error(res, errorCodes.VEHICLE_CATEGORY_NOT_FOUND);
//         }

//         // Check if the category is in use
//         if (existingCategory.vehicleTypes.length > 0) {
//             return responseHandler.error(res, errorCodes.VEHICLE_CATEGORY_IN_USE);
//         }

//         // Delete category
//         await prisma.vehicleCategory.delete({
//             where: { id: BigInt(id) }
//         });

//         return responseHandler.success(res, {}, successCodes.VEHICLE_CATEGORY_DELETED);
//     } catch (error) {
//         return handleZodErrors(res, error);
//     }
// }

// const getAllVehicleTypesByCategory = async (req, res) => {
//     try {
//         const { categoryId } = req.params;

//         // Fetch vehicle types by category ID
//         const vehicleTypes = await prisma.vehicleTypes.findMany({
//             where: { categoryId: BigInt(categoryId) },
//             select: {
//                 id: true,
//                 isActive: true
//             }
//         });

//         if (!vehicleTypes.length) {
//             return responseHandler.error(res, errorCodes.VEHICLE_TYPE_NOT_FOUND);
//         }

//         return responseHandler.success(res, vehicleTypes, successCodes.VEHICLE_TYPES_FETCHED);
//     } catch (error) {
//         return handleZodErrors(res, error);
//     }
// }

const createRestaurantMainCategory = async (req, res) => {
  try {
    const { translation, image } = req.body;

    if (
      !translation ||
      !Array.isArray(translation) ||
      translation.length === 0
    ) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const validatedTranslations = [];
    for (const t of translation) {
      const validated = resturantCategorySchema.parse(t);
      validatedTranslations.push(validated);
    }

    const existingTranslation = await prisma.resturantMainCategory.findFirst({
      where: {
        translations: {
          some: {
            OR: validatedTranslations.map((t) => ({
              name: t.name,
            })),
          },
        },
      },
    });

    if (existingTranslation) {
      return responseHandler.error(
        res,
        errorCodes.RESTAURANT_CATEGORY_ALREADY_EXISTS,
      );
    }

    const category = await prisma.resturantMainCategory.create({
      data: {
        image,
        translations: {
          create: validatedTranslations,
        },
      },
      include: { translations: true },
    });

    return responseHandler.success(
      res,
      category,
      successCodes.RESTAURANT_CATEGORY_CREATED,
    );
  } catch (error) {
    console.error("Error creating category:", error);
    return handleZodErrors(res, error);
  }
};

const getRestaurantMainCategoryById = async (req, res) => {
  try {
    const { id } = req.params;
    const userLang = res.locals.lang || "en";

    if (!id || isNaN(id)) {
      return responseHandler.error(res, errorCodes.INVALID_FIELDS);
    }

    const category = await prisma.resturantMainCategory.findUnique({
      where: { id: BigInt(id) },
      include: {
        translations: {
          where: { languageCode: userLang },
          select: {
            id: true,
            languageCode: true,
            name: true,
            description: true,
          },
        },
      },
    });

    if (!category) {
      return responseHandler.error(
        res,
        errorCodes.RESATURANT_CATEGORY_NOT_FOUND,
      );
    }

    const translation = category.translations[0] || null;

    return responseHandler.success(
      res,
      {
        id: category.id.toString(),
        image: category.image,
        name: translation.name || null,
        description: translation.description || null,
      },
      successCodes.DATA_FETCHED,
    );
  } catch (error) {
    console.error("Error in getRestaurantMainCategoryById:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const createRestaurantCategory = async (req, res) => {
  try {
    const { translation, categoryId, media } = req.body;
    if (
      !translation ||
      !Array.isArray(translation) ||
      translation.length === 0
    ) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const validatedTranslations = [];
    for (const t of translation) {
      const validated = resturantSubCategorySchema.parse(t);
      validatedTranslations.push(validated);
    }

    const mainCategory = await prisma.resturantMainCategory.findUnique({
      where: {
        id: BigInt(categoryId),
      },
    });

    console.log(mainCategory, "chdjkbsdjldbslds");
    if (!mainCategory) {
      return responseHandler.error(
        res,
        errorCodes.RESATURANT_CATEGORY_NOT_FOUND,
      );
    }

    const existingTranslation = await prisma.resturantCategory.findFirst({
      where: {
        translations: {
          some: {
            OR: validatedTranslations.map((t) => ({
              name: t.name,
              languageCode: t.languageCode,
            })),
          },
        },
      },
    });

    if (existingTranslation) {
      return responseHandler.error(
        res,
        errorCodes.RESTAURANT_CATEGORY_ALREADY_EXISTS,
      );
    }

    const category = await prisma.resturantCategory.create({
      data: {
        media,
        resturantcategoryMainId: categoryId,
        translations: {
          create: validatedTranslations,
        },
      },
      include: { translations: true },
    });

    return responseHandler.success(
      res,
      category,
      successCodes.RESTAURANT_CATEGORY_CREATED,
    );
  } catch (error) {
    console.error("Error creating category:", error);
    return handleZodErrors(res, error);
  }
};

const createRestaurantMenu = async (req, res) => {
  try {
    const {
      translation,
      categoryId,
      subCategoryId,
      media,
      price,
      isMenuCustomized,
      type,
      finalPrice, // ✅ Fixed: Matches frontend camelCase naming schema
      attributes, // ✅ Added: Array holding attributes & options payload
    } = req.body;

    // 1. Basic array input check
    if (
      !translation ||
      !Array.isArray(translation) ||
      translation.length === 0
    ) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    // 2. Validate translation formats via your local Zod schema structure
    const validatedTranslations = [];
    for (const t of translation) {
      const validated = resturantMenuSchema.parse(t);
      validatedTranslations.push(validated);
    }

    // 3. Confirm main category validity
    const mainCategory = await prisma.resturantMainCategory.findUnique({
      where: {
        id: BigInt(categoryId),
      },
    });
    if (!mainCategory) {
      return responseHandler.error(
        res,
        errorCodes.RESATURANT_CATEGORY_NOT_FOUND,
      );
    }

    // 4. Confirm sub category validity
    const subcategoryDetails = await prisma.resturantCategory.findUnique({
      where: {
        id: BigInt(subCategoryId),
      },
    });
    if (!subcategoryDetails) {
      return responseHandler.error(
        res,
        errorCodes.RESATURANT_CATEGORY_NOT_FOUND,
      );
    }

    // 5. Query context user and verify associated restaurant link
    const { authId } = req.user;
    const findUser = await prisma.auth.findUnique({
      where: {
        id: BigInt(authId),
      },
      include: {
        resturant: {
          select: {
            id: true,
          },
        },
      },
    });

    if (!findUser || !findUser.resturant) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    // 6. Logic to calculate base fallback vs. variant custom price
    // If base price is "0" because customizations are active, prioritize frontend finalPrice string mapping
    const calculatedFinalPrice =
      Number(price) === 0 && finalPrice
        ? finalPrice
        : Math.ceil(Number(price) * 1.15).toString();

    // 7. Write complete database records down via relational transactions
    // Inside your createRestaurantMenu controller:

    const menu = await prisma.restaurantMenu.create({
      data: {
        resturantId: BigInt(findUser.resturant.id),
        categoryId: BigInt(categoryId),
        subCategoryId: BigInt(subCategoryId),
        media,
        price: price.toString(),
        finalPrice: calculatedFinalPrice,
        isMenuCustomized: isMenuCustomized,
        type,
        translations: {
          create: validatedTranslations,
        },

        // 🔄 Map incoming payload to match the new schema keys
        menuAttributes: {
          create: (attributes || []).map((attr) => ({
            attributeId: BigInt(attr.attributeId),
            variants: {
              create: attr.variants.map((v) => ({
                nameEn: v.nameEn, // 🔄 Maps to schema nameEn column
                nameAr: v.nameAr, // 🔄 Maps to schema nameAr column
                price: Number(v.price),
                finalPrice: Number(v.finalPrice),
              })),
            },
          })),
        },
      },
      include: {
        translations: true,
        menuAttributes: {
          include: {
            variants: true, // Automatically pulls back the nested variants array in response
          },
        },
      },
    });
    // 8. Deliver final operational dataset output object response
    return responseHandler.success(
      res,
      menu,
      successCodes.RESTAURANT_MENU_CREATED,
    );
  } catch (error) {
    console.error("Error creating restaurant menu record structure:", error);
    return handleZodErrors(res, error);
  }
};

const editRestaurantMenu = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      translation,
      categoryId,
      subCategoryId,
      media,
      price,
      type,
      isMenuCustomized, // 👈 New boolean customization flag
      attributes, // 👈 New customized variants payload array
    } = req.body;

    // 1. Structural Parameter Validations
    if (
      !id ||
      isNaN(id) ||
      !translation ||
      !Array.isArray(translation) ||
      translation.length === 0
    ) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    // Parse root language text configurations via Zod Schema ruleset
    const validatedTranslations = translation.map((t) =>
      resturantMenuSchema.parse(t),
    );

    // 2. Foreign Keys Database Reference Validations
    const mainCategory = await prisma.resturantMainCategory.findUnique({
      where: { id: BigInt(categoryId) },
    });
    if (!mainCategory) {
      return responseHandler.error(
        res,
        errorCodes.RESATURANT_CATEGORY_NOT_FOUND,
      );
    }

    const subcategoryDetails = await prisma.resturantCategory.findUnique({
      where: { id: BigInt(subCategoryId) },
    });
    if (!subcategoryDetails) {
      return responseHandler.error(
        res,
        errorCodes.RESATURANT_CATEGORY_NOT_FOUND,
      );
    }

    // 3. User Authorization & Existing Entity Scopes Execution Check
    const { authId } = req.user;
    const findUser = await prisma.auth.findUnique({
      where: { id: BigInt(authId) },
      include: {
        resturant: { select: { id: true } },
      },
    });

    if (!findUser || !findUser.resturant) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    const existingMenu = await prisma.restaurantMenu.findUnique({
      where: { id: BigInt(id) },
    });

    if (!existingMenu) {
      return responseHandler.error(res, errorCodes.RESTAURANT_MENU_NOT_FOUND);
    }

    // Calculate root consumer price matching local 15% VAT pricing configurations
    const basePriceNum = parseFloat(price);
    const calculatedFinalPrice =
      !isNaN(basePriceNum) && !isMenuCustomized
        ? (basePriceNum * 1.15).toFixed(2)
        : null;

    // 4. Atomic Database Update Operations Execution Transaction Pipeline
    await prisma.$transaction(async (txn) => {
      // Step A: Clear existing translation entries cleanly to avoid primary constraint overlaps
      await txn.restaurantMenuTranslation.deleteMany({
        where: { restaurantMenuId: BigInt(id) },
      });

      // Step B: Wipe old customization variants blocks completely if entity modifications apply
      // Cascade rules setup inside schema model definitions automatically purge child variations
      await txn.restaurantMenuAttribute.deleteMany({
        where: { menuId: BigInt(id) },
      });

      // Step C: Execute root database update mutations
      await txn.restaurantMenu.update({
        where: { id: BigInt(id) },
        data: {
          resturantId: findUser.resturant.id,
          categoryId: BigInt(categoryId),
          subCategoryId: BigInt(subCategoryId),
          media,
          price: isMenuCustomized ? "0" : price,
          finalPrice: isMenuCustomized ? "0.00" : calculatedFinalPrice,
          type,
          isMenuCustomized: !!isMenuCustomized,
          translations: {
            create: validatedTranslations.map((t) => ({
              languageCode: t.languageCode,
              name: t.name,
              description: t.description,
            })),
          },
        },
      });

      // Step D: Intercept and build complex nested parameters tables if configuration metrics apply
      if (isMenuCustomized && Array.isArray(attributes)) {
        for (const attr of attributes) {
          await txn.restaurantMenuAttribute.create({
            data: {
              menuId: BigInt(id),
              attributeId: BigInt(attr.attributeId),
              variants: {
                create: (attr.variants || []).map((v) => ({
                  nameEn: v.nameEn,
                  nameAr: v.nameAr,
                  price: v.price,
                  finalPrice: v.finalPrice,
                })),
              },
            },
          });
        }
      }
    });

    return responseHandler.success(res, {}, successCodes.RESTAURANT_UPDATED);
  } catch (error) {
    console.error(
      "Error editing restaurant menu transaction pipeline execution:",
      error,
    );
    return handleZodErrors(res, error);
  }
};

const setAvailabilityOfDish = async (req, res) => {
  try {
    const { id } = req.params;
    console.log(id, "csdjbkdsjs");
    const { isAvailable } = req.body;
    if (!id) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const { authId } = req.user;

    const findUser = await prisma.auth.findUnique({
      where: { id: BigInt(authId) },
      include: {
        resturant: {
          select: { id: true },
        },
      },
    });

    if (!findUser || !findUser.resturant) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    const existingMenu = await prisma.restaurantMenu.findUnique({
      where: { id: BigInt(id) },
    });

    if (!existingMenu) {
      return responseHandler.error(res, errorCodes.RESTAURANT_MENU_NOT_FOUND);
    }

    await prisma.$transaction(async (txn) => {
      const menu = await txn.restaurantMenu.update({
        where: { id: BigInt(id) },
        data: {
          isAvailable,
        },
        include: { translations: true },
      });

      return menu;
    });

    return responseHandler.success(res, {}, successCodes.RESTAURANT_UPDATED);
  } catch (error) {
    console.error("Error editing restaurant menu:", error);
    return handleZodErrors(res, error);
  }
};

const getRestaurantMenuById = async (req, res) => {
  try {
    const { id } = req.params;
    const userLang = res.locals.lang || "en";

    if (!id || isNaN(id)) {
      return responseHandler.error(res, errorCodes.INVALID_FIELDS);
    }

    const menu = await prisma.restaurantMenu.findUnique({
      where: { id: BigInt(id) },
      include: {
        // 1. Fetch all root translations (EN and AR) for the frontend edit/confirmation state
        translations: {
          select: {
            id: true,
            languageCode: true,
            name: true,
            description: true,
          },
        },
        // 2. Exact match on 'resturant' naming schema definition
        resturant: {
          select: {
            id: true,
            name: true,
          },
        },
        category: {
          select: {
            id: true,
            translations: {
              where: { languageCode: userLang },
              select: {
                languageCode: true,
                name: true,
              },
            },
          },
        },
        subCategory: {
          select: {
            id: true,
            translations: {
              where: { languageCode: userLang },
              select: {
                languageCode: true,
                name: true,
              },
            },
          },
        },
        // 3. Include intermediate attributes and nested core variant records
        menuAttributes: {
          include: {
            attribute: {
              select: {
                id: true,
                nameEn: true, // Assuming master Attribute model uses nameEn/nameAr
              },
            },
            variants: {
              select: {
                id: true,
                nameEn: true, // Directly on the model as per schema
                nameAr: true, // Directly on the model as per schema
                price: true,
                finalPrice: true,
              },
            },
          },
        },
      },
    });

    if (!menu) {
      return responseHandler.error(res, errorCodes.RESTAURANT_MENU_NOT_FOUND);
    }

    // Process relational variants database fields safely into the React Hook Form structure
    const formattedAttributes = (menu.menuAttributes || []).map((ma) => ({
      attributeId: ma.attributeId.toString(),
      attributeName: ma.attribute?.nameEn || "Variant Set",
      variants: (ma.variants || []).map((v) => ({
        id: v.id.toString(),
        name: v.nameEn || "", // Maps to frontend 'name' field
        nameAr: v.nameAr || "", // Maps to frontend 'nameAr' field
        price: v.price.toString(), // Decimal converted to safe string format
        finalPrice: v.finalPrice.toString(),
      })),
    }));

    return responseHandler.success(
      res,
      {
        id: menu.id.toString(),
        media: menu.media,
        price: menu.price,
        finalPrice: menu.finalPrice,
        type: menu.type,
        isMenuCustomized: menu.isMenuCustomized || false,

        // Expose complete localization arrays for UI hydration parsing checks
        translation: menu.translations.map((t) => ({
          name: t.name,
          description: t.description,
          languageCode: t.languageCode,
        })),

        attributes: formattedAttributes,

        restaurant: menu.resturant
          ? {
              id: menu.resturant.id.toString(),
              name: menu.resturant.name,
            }
          : null,

        // Direct primary foreign key parameters expected by EditFood's initial values setup
        categoryId: menu.categoryId?.toString() || null,
        subCategoryId: menu.subCategoryId?.toString() || null,

        mainCategory: {
          id: menu.category?.id?.toString() || null,
          name: menu.category?.translations[0]?.name || null,
        },
        subCategory: {
          id: menu.subCategory?.id?.toString() || null,
          name: menu.subCategory?.translations[0]?.name || null,
        },
      },
      successCodes.DATA_FETCHED,
    );
  } catch (error) {
    console.error("Error fetching restaurant menu by ID:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

// const getRestaurantMenuById = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const userLang = res.locals.lang || "en";

//     if (!id || isNaN(id)) {
//       return responseHandler.error(res, errorCodes.INVALID_FIELDS);
//     }

//     const menu = await prisma.restaurantMenu.findUnique({
//       where: { id: BigInt(id) },
//       include: {
//         translations: {
//           where: { languageCode: userLang },
//           select: {
//             id: true,
//             languageCode: true,
//             name: true,
//             description: true,
//           },
//         },
//         resturant: {
//           select: {
//             id: true,
//             name: true,
//           },
//         },
//         category: {
//           select: {
//             id: true,
//             translations: {
//               where: { languageCode: userLang },
//               select: {
//                 languageCode: true,
//                 name: true,
//               },
//             },
//           },
//         },
//         subCategory: {
//           select: {
//             id: true,
//             translations: {
//               where: { languageCode: userLang },
//               select: {
//                 languageCode: true,
//                 name: true,
//               },
//             },
//           },
//         },
//       },
//     });

//     if (!menu) {
//       return responseHandler.error(res, errorCodes.RESTAURANT_MENU_NOT_FOUND);
//     }

//     return responseHandler.success(
//       res,
//       {
//         id: menu.id.toString(),
//         media: menu.media,
//         price: menu.price,
//         type: menu.type,

//         translation: menu.translations[0] || null,
//         restaurant: {
//           id: menu.resturant.id.toString(),
//           name: menu.resturant.name,
//         },
//         mainCategory: {
//           id: menu?.category?.id?.toString(),
//           name: menu?.category?.translations[0]?.name || null,
//         },
//         subCategory: {
//           id: menu?.subCategory?.id?.toString(),
//           name: menu?.subCategory?.translations[0]?.name || null,
//         },
//       },
//       successCodes.DATA_FETCHED,
//     );
//   } catch (error) {
//     console.error("Error fetching restaurant menu by ID:", error);
//     return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
//   }
// };

const getRestaurantCategoryById = async (req, res) => {
  try {
    const { id } = req.params;
    const userLang = res.locals.lang || "en";

    if (!id || isNaN(id)) {
      return responseHandler.error(res, errorCodes.INVALID_FIELDS);
    }

    const category = await prisma.resturantCategory.findUnique({
      where: { id: BigInt(id) },
      include: {
        translations: {
          where: { languageCode: userLang },
          select: {
            id: true,
            languageCode: true,
            name: true,
            description: true,
          },
        },
        ResturantMainCategory: {
          include: {
            translations: {
              where: { languageCode: userLang },
              select: {
                id: true,
                languageCode: true,
                name: true,
                description: true,
              },
            },
          },
        },
      },
    });

    if (!category) {
      return responseHandler.error(
        res,
        errorCodes.RESATURANT_CATEGORY_NOT_FOUND,
      );
    }

    const translation = category.translations[0] || null;
    const mainCategoryTranslation =
      category.ResturantMainCategory.translations[0] || null;

    return responseHandler.success(
      res,
      {
        id: category.id.toString(),
        name: translation?.name || null,
        description: translation?.description || null,
        media: category?.media || null,

        mainCategory: category.ResturantMainCategory
          ? {
              id: category.ResturantMainCategory.id,
              image: category.ResturantMainCategory.image,
              name: mainCategoryTranslation.name,
              description: mainCategoryTranslation.description,
            }
          : null,
      },
      successCodes.DATA_FETCHED,
    );
  } catch (error) {
    console.error("Error in getRestaurantCategoryById:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const editRestaurantCategory = async (req, res) => {
  try {
    const { id, translation, categoryId, media } = req.body;

    if (!id) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const existingCategory = await prisma.resturantCategory.findUnique({
      where: { id: BigInt(id) },
      include: { translations: true },
    });

    if (!existingCategory) {
      return responseHandler.error(
        res,
        errorCodes.RESATURANT_CATEGORY_NOT_FOUND,
      );
    }

    let validatedTranslations = [];
    if (translation && Array.isArray(translation) && translation.length > 0) {
      validatedTranslations = translation.map((t) =>
        resturantSubCategorySchema.parse(t),
      );
    }

    if (categoryId) {
      const mainCategory = await prisma.resturantMainCategory.findUnique({
        where: { id: BigInt(categoryId) },
      });

      if (!mainCategory) {
        return responseHandler.error(
          res,
          errorCodes.RESATURANT_CATEGORY_NOT_FOUND,
        );
      }
    }

    if (validatedTranslations.length > 0) {
      const duplicate = await prisma.resturantCategory.findFirst({
        where: {
          id: { not: BigInt(id) },
          translations: {
            some: {
              OR: validatedTranslations.map((t) => ({
                name: t.name,
                languageCode: t.languageCode,
              })),
            },
          },
        },
      });

      if (duplicate) {
        return responseHandler.error(
          res,
          errorCodes.RESTAURANT_CATEGORY_ALREADY_EXISTS,
        );
      }
    }

    const updatedCategory = await prisma.resturantCategory.update({
      where: { id: BigInt(id) },
      data: {
        ...(media && { media }),
        ...(categoryId && { resturantcategoryMainId: BigInt(categoryId) }),
        ...(validatedTranslations.length > 0 && {
          translations: {
            deleteMany: {},
            create: validatedTranslations,
          },
        }),
      },
      include: { translations: true },
    });

    return responseHandler.success(
      res,
      updatedCategory,
      successCodes.RESTAURAN_CATEGORY_UPDATED,
    );
  } catch (error) {
    console.error("Error editing category:", error);
    return handleZodErrors(res, error);
  }
};

const createVehicleCategory = async (req, res) => {
  try {
    const { translation } = req.body;
    // expected: { translation: [ { name, description?, languageCode } ] }

    if (
      !translation ||
      !Array.isArray(translation) ||
      translation.length === 0
    ) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    // Validate each translation using vehicleCategorySchema
    const validatedTranslations = [];
    for (const t of translation) {
      const validated = vehicleCategorySchema.parse(t);
      validatedTranslations.push(validated);
    }

    // Check if any category translation already exists
    const existingTranslation = await prisma.resturant.findFirst({
      where: {
        OR: validatedTranslations.map((t) => ({ name: t.name })),
      },
    });

    if (existingTranslation) {
      return responseHandler.error(
        res,
        errorCodes.VEHICLE_CATEGORY_ALREADY_EXISTS,
      );
    }

    // Create category with translations
    const category = await prisma.vehicleCategory.create({
      data: {
        translations: {
          create: validatedTranslations,
        },
      },
      include: { translations: true },
    });

    return responseHandler.success(
      res,
      category,
      successCodes.RESTAURANT_CATEGORY_CREATED,
    );
  } catch (error) {
    console.error("Error creating category:", error);
    return handleZodErrors(res, error);
  }
};

const getAllrestaurantMainCategories = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";
    const { page = 1, limit = 10, search = "" } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    const [categories, totalCount] = await Promise.all([
      prisma.resturantMainCategory.findMany({
        where: {
          translations: {
            some: {
              languageCode: userLang,
              name: { contains: search, mode: "insensitive" },
            },
          },
        },
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          translations: {
            where: { languageCode: userLang },
            select: { name: true, description: true },
          },
        },
      }),
      prisma.resturantMainCategory.count({
        where: {
          translations: {
            some: {
              languageCode: userLang,
              name: { contains: search, mode: "insensitive" },
            },
          },
        },
      }),
    ]);

    // if (!categories.length) {
    //   return responseHandler.error(
    //     res,
    //     errorCodes.NO_RESTURANT_CATEGORIES_FOUND
    //   );
    // }

    const result = categories.map((c) => {
      const translation = c.translations[0];
      return {
        id: c.id,
        image: c.image,
        name: translation?.name || null,
        description: translation?.description || null,
      };
    });

    return responseHandler.success(
      res,
      {
        categories: result.length > 0 ? result : [],
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / take),
      },
      successCodes.RESTAURANT_CATEGORY_LIST_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getAllrestaurantMainSubCategories = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";
    const { page = 1, limit = 10, search = "" } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    const [categories, totalCount] = await Promise.all([
      prisma.resturantCategory.findMany({
        where: {
          translations: {
            some: {
              languageCode: userLang,
              name: { contains: search, mode: "insensitive" },
            },
          },
        },
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          translations: {
            where: { languageCode: userLang },
            select: {
              name: true,
              description: true,
            },
          },
          ResturantMainCategory: {
            select: {
              id: true,
              image: true,
              translations: {
                where: { languageCode: userLang },
                select: {
                  name: true,
                },
              },
            },
          },
        },
      }),

      prisma.resturantCategory.count({
        where: {
          translations: {
            some: {
              languageCode: userLang,
              name: { contains: search, mode: "insensitive" },
            },
          },
        },
      }),
    ]);

    // if (!categories.length) {
    //   return responseHandler.error(
    //     res,
    //     errorCodes.NO_RESTURANT_CATEGORIES_FOUND
    //   );
    // }

    const result = categories.map((c) => {
      const translation = c.translations[0];
      const mainCategoryTranslation = c.ResturantMainCategory.translations[0];

      return {
        id: c.id,
        media: c.media,
        name: translation?.name || null,
        description: translation?.description || null,
        categoryId: c.ResturantMainCategory.id,
        categoryName: mainCategoryTranslation?.name || null,
        categoryImage: c.ResturantMainCategory.image || null,
      };
    });

    return responseHandler.success(
      res,
      {
        categories: result.length > 0 ? result : [],
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / take),
      },
      successCodes.RESTAURANT_CATEGORY_LIST_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const updateResturantCategory = async (req, res) => {
  try {
    const id = BigInt(req.params.id);
    const { translation, image } = req.body;

    if (
      !translation ||
      !Array.isArray(translation) ||
      translation.length === 0
    ) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const validatedTranslations = [];
    for (const t of translation) {
      try {
        const validated = resturantCategorySchema.parse(t);
        validatedTranslations.push(validated);
      } catch (err) {
        return responseHandler.error(res, {
          code: "INVALID_CATEGORY",
          message:
            err.errors?.[0]?.message || "Invalid category name or languageCode",
        });
      }
    }

    const existingCategory = await prisma.resturantMainCategory.findUnique({
      where: { id: BigInt(id) },
      include: { translations: true },
    });

    if (!existingCategory) {
      return responseHandler.error(
        res,
        errorCodes.RESATURANT_CATEGORY_NOT_FOUND,
      );
    }

    const updatedCategory = await prisma.resturantMainCategory.update({
      where: { id },
      data: {
        image,
        translations: {
          deleteMany: {},
          create: validatedTranslations,
        },
      },
      include: { translations: true },
    });

    return responseHandler.success(
      res,
      updatedCategory,
      successCodes.RESTAURAN_CATEGORY_UPDATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const deleteRestaurantCategory = async (req, res) => {
  try {
    const id = BigInt(req.params.id);

    const existingCategory = await prisma.resturantMainCategory.findUnique({
      where: { id },
      include: { ResturantCategory: true },
    });
    console.log("existingCategory", existingCategory);

    if (!existingCategory) {
      return responseHandler.error(
        res,
        errorCodes.RESATURANT_CATEGORY_NOT_FOUND,
      );
    }

    if (existingCategory.ResturantCategory.length > 0) {
      return responseHandler.error(res, errorCodes.RESTURANT_CATEGORY_IN_USE);
    }

    await prisma.resturandCategoryMainTranslation.deleteMany({
      where: { resturantcategoryMainId: id },
    });

    await prisma.resturantMainCategory.delete({
      where: { id },
    });
    return responseHandler.success(
      res,
      {},
      successCodes.RESTAURANT_CATEGORY_DELETED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const deleteRestaurantmainCategory = async (req, res) => {
  try {
    const id = BigInt(req.params.id);

    const existingCategory = await prisma.resturantCategory.findUnique({
      where: { id },
    });

    if (!existingCategory) {
      return responseHandler.error(
        res,
        errorCodes.RESATURANT_CATEGORY_NOT_FOUND,
      );
    }

    await prisma.resturantCategoryTranslation.deleteMany({
      where: { resturantcategoryId: id },
    });

    await prisma.resturantCategory.delete({
      where: { id },
    });
    return responseHandler.success(
      res,
      {},
      successCodes.RESTAURANT_CATEGORY_DELETED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getRestaurantById = async (req, res) => {
  try {
    const { id } = req.params;
    console.log(id, "sdjsbnjkdnsjkldns");
    const userLang = res.locals.lang || "en";

    if (!id || isNaN(id)) {
      return responseHandler.error(res, errorCodes.INVALID_FIELDS);
    }

    // 🔍 Fetch restaurant with nested relations
    const restaurant = await prisma.resturant.findUnique({
      where: { id: BigInt(id) },
      include: {
        RestaurantMenu: {
          include: {
            translations: {
              where: { languageCode: userLang },
              select: {
                id: true,
                languageCode: true,
                name: true,
                description: true,
              },
            },
            category: {
              select: {
                id: true,
                image: true,
                translations: {
                  where: { languageCode: userLang },
                  select: { name: true, languageCode: true },
                },
              },
            },
            subCategory: {
              select: {
                id: true,
                translations: {
                  where: { languageCode: userLang },
                  select: { name: true, languageCode: true },
                },
              },
            },
          },
        },
        workingHours: true,
        holidays: true,
        files: true,
        auth: {
          select: {
            id: true,
            email: true,
            phoneNumber: true,
            countryCode: true,
            profile: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
      },
    });

    if (!restaurant) {
      return responseHandler.error(res, errorCodes.RESTAURANT_NOT_FOUND);
    }
    console.log(restaurant.auth, "csvbdsdjdsd");
    // 🧩 Format response
    const formattedMenus = restaurant.RestaurantMenu.map((menu) => ({
      id: menu.id.toString(),
      media: menu.media,
      price: menu.price,
      isAvailable: menu.isAvailable,
      translation: menu.translations[0] || null,
      category: menu.category
        ? {
            id: menu.category.id.toString(),
            image: menu.category.image,
            name: menu.category.translations[0]?.name || null,
          }
        : null,
      subCategory: menu.subCategory
        ? {
            id: menu.subCategory.id.toString(),
            name: menu.subCategory.translations[0]?.name || null,
          }
        : null,
      owner: restaurant.auth
        ? {
            id: restaurant.auth.id.toString(),
            email: restaurant.auth.email,
            phoneNumber: restaurant.auth.phoneNumber,
            countryCode: restaurant.auth.countryCode,
            firstName: restaurant.auth.profile?.firstName || null,
            lastName: restaurant.auth.profile?.lastName || null,
          }
        : null,
    }));

    // ✅ Return structured restaurant + menus
    return responseHandler.success(
      res,
      {
        id: restaurant.id.toString(),
        name: restaurant.name,
        location: restaurant.location,
        lat: restaurant.lat,
        long: restaurant.long,
        availableTimeStart: restaurant.availableTimeStart,
        availableTimeEnd: restaurant.availableTimeEnd,
        mediaFiles: restaurant.files || [],
        menus: formattedMenus,
        owner: restaurant.auth
          ? {
              ...restaurant.auth,
              id: restaurant.auth.id.toString(),
              profile: restaurant.auth.profile
                ? {
                    ...restaurant.auth.profile,
                    id: restaurant.auth.profile.id.toString(),
                  }
                : null,
            }
          : null,
        workingHours:
          restaurant.workingHours?.map((wh) => ({
            ...wh,
            id: wh.id.toString(),
            resturantId: wh.resturantId.toString(),
          })) || [],
        holidays:
          restaurant.holidays?.map((h) => ({
            ...h,
            id: h.id.toString(),
            resturantId: h.resturantId.toString(),
          })) || [],
      },
      successCodes.DATA_FETCHED,
    );
  } catch (error) {
    console.error("Error fetching restaurant by ID:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getAllVehicleTypesByCategory = async (req, res) => {
  try {
    const { categoryId } = req.params;
    const { search = "" } = req.query; // ✅ added search query param
    const userLang = res.locals.lang || "en";

    const vehicleTypes = await prisma.vehicleTypes.findMany({
      where: {
        categoryId: BigInt(categoryId),
        isActive: true,
        translations: {
          some: {
            languageCode: userLang,
            name: { contains: search, mode: "insensitive" }, // ✅ search applied
          },
        },
      },
      include: {
        translations: {
          where: { languageCode: userLang },
          take: 1,
        },
      },
    });

    if (!vehicleTypes.length) {
      return responseHandler.error(res, errorCodes.VEHICLE_TYPE_NOT_FOUND);
    }

    const data = vehicleTypes.map((v) => ({
      id: v.id,
      name: v.translations[0]?.name || "",
      isActive: v.isActive,
    }));

    return responseHandler.success(
      res,
      data,
      successCodes.VEHICLE_TYPES_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Vehicle Brands

// const getAllBrands = async (req, res) => {
//     try {
//         const brands = await prisma.vehicleBrand.findMany({
//             orderBy: { createdAt: 'desc' }
//         });

//         if (!brands) {
//             return responseHandler.error(res, errorCodes.BRAND_NOT_FOUND);
//         }

//         return responseHandler.success(res, brands, successCodes.BRAND_FETCHED);
//     } catch (error) {
//         return handleZodErrors(res, error);
//     }
// };

// const getBrands = async (req, res) => {
//     try {
//         const page = parseInt(req.query.page) || 1;
//         const limit = parseInt(req.query.limit) || 10;
//         const skip = (page - 1) * limit;

//         const [brands, totalCount] = await Promise.all([
//             prisma.vehicleBrand.findMany({
//                 skip,
//                 take: limit,
//                 orderBy: { createdAt: 'desc' }
//             }),
//             prisma.vehicleBrand.count()
//         ]);

//         if (!brands || brands.length === 0) {
//             return responseHandler.error(res, errorCodes.BRAND_NOT_FOUND);
//         }

//         return responseHandler.success(res, {
//             brands,
//             total: totalCount,
//             page,
//             limit,
//             totalPages: Math.ceil(totalCount / limit),
//         }, successCodes.BRAND_FETCHED);

//     } catch (error) {
//         return handleZodErrors(res, error);
//     }
// };

// const getBrandById = async (req, res) => {
//     const id = BigInt(req.params.id);

//     try {
//         const brand = await prisma.vehicleBrand.findUnique({ where: { id } });

//         if (!brand) {
//             return responseHandler.error(res, errorCodes.BRAND_NOT_FOUND);
//         }

//         return responseHandler.success(res, brand, successCodes.BRAND_FETCHED);
//     } catch (error) {
//         return handleZodErrors(res, error);
//     }
// };

// const createBrand = async (req, res) => {
//     try {
//         const validated = vehicleBrandSchema.parse(req.body);

//         const transaltedObj = await translateObject(validated,["name"],["en","ar"])

//         const existing = await prisma.vehicleBrand.findUnique({
//             where: { name: validated.name.toLowerCase() }
//         });

//         if (existing) {
//             return responseHandler.error(res, errorCodes.BRAND_ALREADY_EXISTS);
//         }

//         const brand = await prisma.vehicleBrand.create({ data: { name: validated.name.toLowerCase() } });
//         // return responseHandler.success(res, brand, successCodes.BRAND_CREATED);

//         return responseHandler.success(res, transaltedObj, successCodes.BRAND_CREATED);
//     } catch (error) {
//         console.log('transale : ',error)
//         return handleZodErrors(res, error);
//     }
// };

// const updateBrand = async (req, res) => {
//     try {
//         const id = BigInt(req.params.id);
//         const validated = vehicleBrandSchema.parse(req.body);

//         const brand = await prisma.vehicleBrand.update({
//             where: { id },
//             data: {
//                 name: validated.name.toLowerCase()
//             },
//         });

//         return responseHandler.success(res, brand, successCodes.BRAND_UPDATED);
//     } catch (error) {
//         return handleZodErrors(res, error);
//     }
// };

// const deleteBrand = async (req, res) => {
//     try {
//         const id = BigInt(req.params.id);
//         await prisma.vehicleBrand.delete({ where: { id } });
//         return responseHandler.success(res, {}, successCodes.BRAND_DELETED);
//     } catch (error) {
//         return responseHandler.error(res, errorCodes.BRAND_DELETE_ERROR);
//     }
// };

const getBrands = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";

    const brands = await prisma.vehicleBrand.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        translations: {
          where: { languageCode: userLang },
          select: { name: true },
        },
      },
    });

    if (!brands || brands.length === 0) {
      return responseHandler.error(res, errorCodes.BRAND_NOT_FOUND);
    }

    // Flatten output → { id, name }
    const result = brands.map((b) => ({
      id: b.id,
      name: b.translations[0]?.name || null,
    }));

    return responseHandler.success(res, result, successCodes.BRAND_FETCHED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getAllBrands = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const search = req.query.search?.trim() || "";

    // Build the translations filter
    const translationFilter = { languageCode: userLang };
    if (search) {
      translationFilter.name = { contains: search, mode: "insensitive" };
    }

    // Fetch brands with translations in userLang and matching search
    const [brands, totalCount] = await Promise.all([
      prisma.vehicleBrand.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        where: {
          translations: {
            some: translationFilter,
          },
        },
        include: {
          translations: {
            where: { languageCode: userLang },
            select: { name: true },
          },
        },
      }),
      prisma.vehicleBrand.count({
        where: {
          translations: {
            some: translationFilter,
          },
        },
      }),
    ]);

    if (!brands || brands.length === 0) {
      return responseHandler.error(res, errorCodes.BRAND_NOT_FOUND);
    }

    // Flatten output: only id + name
    const result = brands.map((b) => ({
      id: b.id,
      name: b.translations[0]?.name || null,
    }));

    return responseHandler.success(
      res,
      {
        data: result,
        total: totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit),
      },
      successCodes.BRAND_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getBrandById = async (req, res) => {
  const id = BigInt(req.params.id);
  const userLang = res.locals.lang || "en";

  try {
    const brand = await prisma.vehicleBrand.findUnique({
      where: { id },
      include: {
        translations: {
          where: { languageCode: userLang },
          select: { name: true },
        },
      },
    });

    if (!brand) {
      return responseHandler.error(res, errorCodes.BRAND_NOT_FOUND);
    }

    const result = {
      id: brand.id,
      name: brand.translations[0]?.name || null,
    };

    return responseHandler.success(res, result, successCodes.BRAND_FETCHED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const createBrand = async (req, res) => {
  try {
    const { translation } = req.body;
    // expected: { translation: [ { name: "tata", languageCode: "en" }, { name: "تاتا", languageCode: "ar" } ] }

    if (
      !translation ||
      !Array.isArray(translation) ||
      translation.length === 0
    ) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    // Step 0: Validate each translation using new schema
    const validatedTranslations = [];
    for (const t of translation) {
      const validated = vehicleBrandSchema.parse(t);
      validatedTranslations.push(validated);
    }

    // Step 1: Check if any translation already exists
    const existingTranslation = await prisma.vehicleBrandTranslation.findFirst({
      where: {
        OR: validatedTranslations.map((t) => ({ name: t.name })),
      },
    });

    if (existingTranslation) {
      return responseHandler.error(res, errorCodes.BRAND_ALREADY_EXISTS);
    }

    // Step 2: Create brand with translations
    const brand = await prisma.vehicleBrand.create({
      data: {
        translations: {
          create: validatedTranslations,
        },
      },
      include: { translations: true },
    });

    return responseHandler.success(res, brand, successCodes.BRAND_CREATED);
  } catch (error) {
    console.error("Error creating brand:", error);
    return handleZodErrors(res, error);
  }
};

const updateBrand = async (req, res) => {
  try {
    const id = BigInt(req.params.id);
    const { translation } = req.body;
    // expected: { translation: [ { name: "tata", languageCode: "en" }, { name: "تاتا", languageCode: "ar" } ] }

    if (
      !translation ||
      !Array.isArray(translation) ||
      translation.length === 0
    ) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    console.log("transaltion : ", translation);
    // Validate each translation using your new schema
    const validatedTranslations = [];
    for (const t of translation) {
      const validated = vehicleBrandSchema.parse(t);
      validatedTranslations.push(validated);
    }

    // Update translations: delete old ones and create new
    const brand = await prisma.vehicleBrand.update({
      where: { id },
      data: {
        translations: {
          deleteMany: {}, // remove old translations
          create: validatedTranslations, // add new translations
        },
      },
      include: { translations: true },
    });

    return responseHandler.success(res, brand, successCodes.BRAND_UPDATED);
  } catch (error) {
    console.error("Error updating brand:", error);
    return handleZodErrors(res, error);
  }
};

const deleteBrand = async (req, res) => {
  try {
    const id = BigInt(req.params.id);

    // Delete the brand along with all translations
    await prisma.vehicleBrand.delete({
      where: { id },
    });

    return responseHandler.success(res, {}, successCodes.BRAND_DELETED);
  } catch (error) {
    console.error("Error deleting brand:", error);
    return responseHandler.error(res, errorCodes.BRAND_DELETE_ERROR);
  }
};

const createResturantOwnerWithDetails = async (req, res) => {
  try {
    const validatedData = resturantUserSchema.parse(req.body);
    const {
      email,
      firstName,
      lastName,
      roleName,
      name,
      location,
      lat,
      long,
      media,
      phoneNumber,
      countryCode,
      cuisine,
    } = req.body;

    const existingUser = await prisma.auth.findUnique({
      where: { email },
    });

    if (existingUser) {
      return responseHandler.error(
        res,
        errorCodes.USER_ALREADY_REGISTERED_NOT_VERIFIED,
      );
    }
    const { randomPassword, hashedPassword } = await generateHashedPassword();

    const result = await prisma.$transaction(async (txn) => {
      const role = await txn.roles.findFirst({
        where: { name: roleName },
        select: { id: true, name: true },
      });

      if (!role) {
        throw new Error("Role not found");
      }

      const authUser = await txn.auth.create({
        data: {
          email,
          password: hashedPassword,
          roleId: role.id,
          isEmailVerified: true,
          isPhoneVerified: true,
          phoneNumber,
          countryCode,
          profile: {
            create: {
              firstName,
              lastName,
              roleName: role.name,
            },
          },
        },
        select: {
          id: true,
          email: true,
          role: { select: { id: true, name: true } },
          profile: true,
        },
      });

      const resturant = await txn.resturant.create({
        data: {
          authId: authUser.id,
          name,
          location,
          lat,
          long,
          cuisine,
          isApproved: true,
          files: {
            create: Array.isArray(media)
              ? media.map((url) => ({ media: url }))
              : [],
          },
        },
        include: {
          files: true,
        },
      });

      return { authUser, resturant };
    });

    const url = process.env.FRONTEND_URL;
    const emailPayload = {
      firstName: firstName,
      email: email,
      password: randomPassword,
      loginUrl: `${url}`,
    };

    const templates = addrestaurantDetails(emailPayload);
    const lang = res.locals.lang;
    const html =
      lang === "ar" ? templates.arabicDescription : templates.description;

    sendEmail({
      to: validatedData.email,
      subject: "Welcome Email",
      text: "",
      html,
    }).catch((err) => console.error("Email sending failed:", err));

    return responseHandler.success(res, result, successCodes.USER_CREATED);
  } catch (error) {
    console.error("Error in createResturantOwnerWithDetails:", error);
    return handleZodErrors(res, error);
  }
};

const editResturantOwnerDetails = async (req, res) => {
  try {
    const {
      authId,
      firstName,
      lastName,
      name,
      location,
      lat,
      long,
      media,
      cuisine,
    } = req.body;

    const existingAuth = await prisma.auth.findUnique({
      where: { id: BigInt(authId) },
    });

    if (!existingAuth) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    const result = await prisma.$transaction(async (txn) => {
      const updatedAuth = await txn.auth.update({
        where: { id: BigInt(authId) },
        data: {
          profile: {
            update: {
              firstName,
              lastName,
            },
          },
        },
        select: {
          id: true,
          email: true,
          profile: true,
        },
      });

      const existingResturant = await txn.resturant.findUnique({
        where: { authId: BigInt(authId) },
      });

      if (!existingResturant) {
        throw new Error("Restaurant not found");
      }

      const updatedResturant = await txn.resturant.update({
        where: { authId: BigInt(authId) },
        data: {
          name,
          location,
          lat,
          long,
          cuisine,
          files: {
            deleteMany: {},
          },
        },
      });

      const updatedFiles = await txn.resturantFiles.createMany({
        data: Array.isArray(media)
          ? media.map((url) => ({
              resturantId: updatedResturant.id,
              media: url,
            }))
          : [],
      });

      return { updatedAuth, updatedResturant, updatedFiles };
    });

    return responseHandler.success(res, result, successCodes.USER_UPDATED);
  } catch (error) {
    console.error("Error in editResturantOwnerDetails:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const updateRestaurantAvailability = async (req, res) => {
  try {
    const { isAvailable } = req.body;
    console.log("requestuserdetails", req.user);
    const authId = BigInt(req.user.authId);
    console.log("restaurantid", authId);

    const restaurant = await prisma.resturant.findUnique({
      where: { authId: authId },
    });
    console.log("restaurant", restaurant);

    if (!restaurant) {
      return responseHandler.error(res, errorCodes.RESTAURANT_NOT_FOUND);
    }

    const updatedRestaurant = await prisma.resturant.update({
      where: { id: restaurant.id },
      data: { isAvailable },
    });

    return responseHandler.success(
      res,
      { isAvailable: updatedRestaurant.isAvailable },
      successCodes.RESTAURANT_UPDATED,
    );
  } catch (error) {
    console.error("Error in updateRestaurantAvailability:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const approveByAdmin = async (req, res) => {
  try {
    const { isApproved, authId } = req.body;

    const existingAuth = await prisma.auth.findUnique({
      where: { id: BigInt(authId) },
    });

    if (!existingAuth) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    const result = await prisma.$transaction(async (txn) => {
      const existingResturant = await txn.resturant.findUnique({
        where: { authId: BigInt(authId) },
      });

      if (!existingResturant) {
        throw new Error("Restaurant not found");
      }

      const updatedResturant = await txn.resturant.update({
        where: { authId: BigInt(authId) },
        data: {
          isApproved,
        },
      });

      return { updatedResturant };
    });

    return responseHandler.success(res, result, successCodes.USER_UPDATED);
  } catch (error) {
    console.error("Error in editResturantOwnerDetails:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const editResturantOwnerDetailsForUSer = async (req, res) => {
  try {
    const {
      authId,
      firstName,
      profileImg,
      phoneNumber,
      lastName,
      name,
      location,
      lat,
      long,
      media,
      availableTimeStart,
      availableTimeEnd,
      countryCode,
      workingHours,
      holidays,
      cuisine,
    } = req.body;

    console.log(countryCode, "Received country code from frontend");

    const existingAuth = await prisma.auth.findUnique({
      where: { id: BigInt(authId) },
    });

    if (!existingAuth) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    const result = await prisma.$transaction(async (txn) => {
      // Step 1: Update auth & profile
      const updatedAuth = await txn.auth.update({
        where: { id: BigInt(authId) },
        data: {
          phoneNumber,
          countryCode,
          profile: {
            update: {
              firstName,
              lastName,
              profileImg,
            },
          },
        },
        select: {
          id: true,
          email: true,
          phoneNumber: true,
          countryCode: true,
          profile: {
            select: {
              firstName: true,
              lastName: true,
              profileImg: true,
            },
          },
        },
      });

      // Step 2: Ensure restaurant exists
      const existingResturant = await txn.resturant.findUnique({
        where: { authId: BigInt(authId) },
      });

      if (!existingResturant) {
        throw new Error("Restaurant not found");
      }

      // Step 3: Update restaurant info
      const updatedResturant = await txn.resturant.update({
        where: { authId: BigInt(authId) },
        data: {
          name,
          location,
          lat,
          long,
          availableTimeStart,
          availableTimeEnd,
          cuisine,
        },
      });

      // Step 4: Replace restaurant files
      await txn.resturantFiles.deleteMany({
        where: { resturantId: updatedResturant.id },
      });

      if (Array.isArray(media) && media.length > 0) {
        await txn.resturantFiles.createMany({
          data: media.map((url) => ({
            resturantId: updatedResturant.id,
            media: url,
          })),
        });
      }

      // Step 5: Update working hours
      if (Array.isArray(workingHours)) {
        await txn.restaurantWorkingHours.deleteMany({
          where: { resturantId: updatedResturant.id },
        });

        if (workingHours.length > 0) {
          await txn.restaurantWorkingHours.createMany({
            data: workingHours.map((wh) => ({
              resturantId: updatedResturant.id,
              day: wh.day,
              isOpen: wh.isOpen,
              openTime: wh.openTime,
              closeTime: wh.closeTime,
            })),
          });
        }
      }

      // Step 6: Update holidays
      if (Array.isArray(holidays)) {
        await txn.restaurantHolidays.deleteMany({
          where: { resturantId: updatedResturant.id },
        });

        if (holidays.length > 0) {
          await txn.restaurantHolidays.createMany({
            data: holidays.map((date) => ({
              resturantId: updatedResturant.id,
              holidayDate: date,
            })),
          });
        }
      }

      // Step 7: Re-fetch restaurant with files, working hours, and holidays
      const restaurantWithDetails = await txn.resturant.findUnique({
        where: { id: updatedResturant.id },
        include: {
          files: {
            select: {
              id: true,
              media: true,
              createdAt: true,
            },
          },
          workingHours: true,
          holidays: true,
        },
      });

      return { updatedAuth, updatedResturant: restaurantWithDetails };
    });

    return responseHandler.success(res, result, successCodes.USER_UPDATED);
  } catch (error) {
    console.error("Error in editResturantOwnerDetailsForUser:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getResturantOwnerDetailsByAuthId = async (req, res) => {
  try {
    const { id } = req.params;
    console.log(id, typeof id, "checking authId");

    if (!id || isNaN(id)) {
      return responseHandler.error(res, errorCodes.INVALID_FIELDS);
    }

    const userDetails = await prisma.auth.findUnique({
      where: { id: BigInt(id) },
      select: {
        id: true,
        email: true,
        profile: {
          select: {
            firstName: true,
            lastName: true,
            roleName: true,
            profileImg: true,
          },
        },
        resturant: {
          select: {
            id: true,
            name: true,
            location: true,
            lat: true,
            long: true,
            cuisine: true,
            files: {
              select: {
                id: true,
                media: true,
                createdAt: true,
              },
            },
            workingHours: true,
            holidays: true,
          },
        },
      },
    });

    if (!userDetails) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    const formattedResponse = {
      authId: userDetails.id.toString(),
      email: userDetails.email,
      profile: {
        firstName: userDetails.profile?.firstName || null,
        lastName: userDetails.profile?.lastName || null,
        role: userDetails.profile?.roleName || null,
        profileImage: userDetails.profile?.profileImg || null,
      },
      restaurant: userDetails.resturant
        ? {
            id: userDetails.resturant.id.toString(),
            name: userDetails.resturant.name,
            location: userDetails.resturant.location,
            coordinates: {
              latitude: userDetails.resturant.lat,
              longitude: userDetails.resturant.long,
            },
            cuisine: userDetails.resturant.cuisine,
            mediaFiles: userDetails.resturant.files.map((file) => ({
              id: file.id.toString(),
              media: file.media,
              createdAt: file.createdAt,
            })),
            workingHours: userDetails.resturant.workingHours.map((wh) => ({
              ...wh,
              id: wh.id.toString(),
              resturantId: wh.resturantId.toString(),
            })),
            holidays: userDetails.resturant.holidays.map((h) => ({
              ...h,
              id: h.id.toString(),
              resturantId: h.resturantId.toString(),
            })),
          }
        : null,
    };

    return responseHandler.success(
      res,
      formattedResponse,
      successCodes.DATA_FETCHED,
    );
  } catch (error) {
    console.error("Error in getResturantOwnerDetailsByAuthId:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

// const getAllRegisteredRestaurants = async (req, res) => {
//   try {
//     const {
//       page = 1,
//       limit = 10,
//       search = "",
//       menuSearch = "",
//       subCategoryId,
//       lat,
//       long,
//       timezone = "Asia/Kolkata",
//     } = req.query;

//     const userLang = res.locals.lang || "en";
//     const skip = (parseInt(page) - 1) * parseInt(limit);
//     const take = parseInt(limit);

//     const restaurantWhere = {
//       AND: [
//         search
//           ? { name: { contains: search, mode: "insensitive" } }
//           : undefined,
//         lat ? { lat: lat.toString() } : undefined,
//         long ? { long: long.toString() } : undefined,
//       ].filter(Boolean),
//     };

//     const menuWhere = {
//       AND: [
//         menuSearch
//           ? {
//               translations: {
//                 some: {
//                   name: { contains: menuSearch, mode: "insensitive" },
//                 },
//               },
//             }
//           : undefined,
//         subCategoryId ? { subCategoryId: BigInt(subCategoryId) } : undefined,
//       ].filter(Boolean),
//     };

//     const [restaurants, totalCount] = await Promise.all([
//       prisma.resturant.findMany({
//         where: {
//           ...restaurantWhere,
//           RestaurantMenu: {
//             some: menuWhere.AND.length > 0 ? menuWhere : undefined,
//           },
//         },
//         skip,
//         take,
//         orderBy: { createdAt: "desc" },
//         include: {
//           auth: {
//             select: {
//               id: true,
//               email: true,
//               phoneNumber: true,
//               profile: {
//                 select: {
//                   firstName: true,
//                   lastName: true,
//                   roleName: true,
//                   profileImg: true,
//                 },
//               },
//             },
//           },
//           files: {
//             select: {
//               id: true,
//               media: true,
//               createdAt: true,
//             },
//           },
//           RestaurantMenu: {
//             where: menuWhere.AND.length > 0 ? menuWhere : undefined,
//             include: {
//               translations: true,
//               category: true,
//               subCategory: true,
//             },
//           },
//         },
//       }),
//       prisma.resturant.count({
//         where: {
//           ...restaurantWhere,
//           RestaurantMenu: {
//             some: menuWhere.AND.length > 0 ? menuWhere : undefined,
//           },
//         },
//       }),
//     ]);

//     let distanceResults = {};
//     if (lat && long && restaurants.length > 0) {
//       const destinations = restaurants
//         .map((r) => `${r.lat},${r.long}`)
//         .join("|");

//       const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${lat},${long}&destinations=${destinations}&key=${process.env.GOOGLE_API_KEY}`;

//       const { data } = await axios.get(url);

//       if (data?.rows?.[0]?.elements) {
//         restaurants.forEach((r, index) => {
//           distanceResults[r.id] = data.rows[0].elements[index];
//         });
//       }
//     }

//     const now = moment().tz(timezone);

//     const formattedRestaurants = restaurants.map((restaurant) => {
//       // ✅ Distance
//       const distanceData = distanceResults[restaurant.id];
//       const distance = distanceData?.distance?.text || null;
//       const duration = distanceData?.duration?.text || null;

//       // ✅ Open/Closed status
//       let status = "Closed Now";
//       let closesAt = "";

//       if (restaurant.availableTimeStart && restaurant.availableTimeEnd) {
//         const openingTime = moment(restaurant.availableTimeStart, "HH:mm").tz(
//           timezone
//         );
//         const closingTime = moment(restaurant.availableTimeEnd, "HH:mm").tz(
//           timezone
//         );

//         if (now.isBetween(openingTime, closingTime)) {
//           status = "Open Now";
//           closesAt = `Closes at ${closingTime.format("hh:mm A")}`;
//         } else {
//           status = "Closed Now";
//           closesAt = `Opens at ${openingTime.format("hh:mm A")}`;
//         }
//       }

//       return {
//         restaurantId: restaurant.id.toString(),
//         name: restaurant.name,
//         location: restaurant.location,
//         isApproved: restaurant.isApproved,
//         coordinates: { lat: restaurant.lat, long: restaurant.long },
//         distance,
//         duration,
//         status,
//         closesAt,
//         mediaFiles: restaurant.files.map((file) => ({
//           id: file.id.toString(),
//           url: file.media,
//           uploadedAt: file.createdAt,
//         })),
//         owner: {
//           authId: restaurant.auth?.id?.toString(),
//           email: restaurant.auth?.email,
//           phoneNumber: restaurant.auth?.phoneNumber,
//           profile: {
//             firstName: restaurant.auth?.profile?.firstName || null,
//             lastName: restaurant.auth?.profile?.lastName || null,
//             role: restaurant.auth?.profile?.roleName || null,
//             profileImage: restaurant.auth?.profile?.profileImg || null,
//           },
//         },
//         menuItems: restaurant.RestaurantMenu.map((menu) => {
//           const translation =
//             menu.translations.find((t) => t.languageCode === userLang) ||
//             menu.translations[0] ||
//             {};

//           return {
//             menuId: menu.id.toString(),
//             media: menu.media,
//             price: menu.price,
//             isAvailable: menu.isAvailable,
//             category: menu.category
//               ? { id: menu.category.id.toString(), name: menu.category.name }
//               : null,
//             subCategory: menu.subCategory
//               ? {
//                   id: menu.subCategory.id.toString(),
//                   name: menu.subCategory.name,
//                 }
//               : null,
//             translation: {
//               languageCode: translation.languageCode || userLang,
//               name: translation.name || null,
//               description: translation.description || null,
//             },
//           };
//         }),
//       };
//     });

//     return responseHandler.success(
//       res,
//       {
//         restaurants: formattedRestaurants,
//         total: totalCount,
//         page: parseInt(page),
//         limit: parseInt(limit),
//         totalPages: Math.ceil(totalCount / take),
//       },
//       successCodes.DATA_FETCHED
//     );
//   } catch (error) {
//     console.error(
//       "Error in getAllRegisteredRestaurants:",
//       error?.response?.data || error
//     );
//     return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
//   }
// };

const getAllRegisteredRestaurants = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "", // ✅ Added to capture 'search' from URL
      menuSearch = "",
      categoryId,
      restaurantId,
      lat,
      long,
      radius,
      type,
      timezone = "Asia/Kolkata",
      userType, // ✅ Captures 'restaurant' from URL
    } = req.query;
    const userLang = res.locals.lang || "en";

    // ✅ Fallback to make sure either 'search' or 'menuSearch' works
    const activeSearch = search || menuSearch;

    // ✅ Determine if the request is from the restaurant panel
    const isRestaurantUser = userType === "restaurant";

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);
    let categoryIdsArray = [];
    if (categoryId) {
      categoryIdsArray = categoryId
        .toString()
        .split(",")
        .map((id) => BigInt(id.trim()));
    }

    // ✅ Menu filters (Updated to use activeSearch)
    const menuWhereConditions = [
      activeSearch
        ? {
            translations: {
              some: {
                name: { contains: activeSearch, mode: "insensitive" },
              },
            },
          }
        : undefined,
      categoryIdsArray.length > 0
        ? { categoryId: { in: categoryIdsArray } }
        : undefined,
      type ? { type } : undefined,
    ].filter(Boolean);
    const menuWhere =
      menuWhereConditions.length > 0 ? { AND: menuWhereConditions } : null;

    // ✅ Base conditions (Updated logic for role filtering)
    const baseWhereConditions = [
      // 🌟 IF customer: Enforce { isApproved: true }. IF restaurant: Bypass it.
      !isRestaurantUser ? { isApproved: true } : undefined,

      restaurantId ? { id: BigInt(restaurantId) } : undefined,
      activeSearch
        ? {
            OR: [
              {
                name: {
                  contains: activeSearch,
                  mode: "insensitive",
                },
              },
              menuWhere
                ? {
                    RestaurantMenu: {
                      some: menuWhere,
                    },
                  }
                : {},
            ],
          }
        : undefined,
      !activeSearch && menuWhere
        ? {
            RestaurantMenu: {
              some: menuWhere,
            },
          }
        : undefined,
    ].filter(Boolean);

    const baseWhere =
      baseWhereConditions.length > 0
        ? {
            AND: baseWhereConditions,
          }
        : {};

    let restaurants = [];
    let totalCount = 0;
    let allCategories = [];
    if (lat && long) {
      const userLat = parseFloat(lat);
      const userLong = parseFloat(long);
      const radiusInKm = radius ? parseFloat(radius) : 20;

      const matchingRestaurants = await prisma.resturant.findMany({
        where: baseWhere,
        select: { id: true },
      });
      const matchingIds = matchingRestaurants.map((r) => r.id);
      if (matchingIds.length === 0) {
        return responseHandler.success(
          res,
          {
            restaurants: [],
            total: 0,
            page: parseInt(page),
            limit: parseInt(limit),
            totalPages: 0,
          },
          successCodes.DATA_FETCHED,
        );
      }

      const idList = matchingIds.map((id) => id.toString()).join(",");
      const restaurantsRaw = await prisma.$queryRawUnsafe(`
        SELECT r.id, r.name, r.location, r.lat, r.long, r."isAvailable", (
          6371 * acos(
            cos(radians(${userLat})) * cos(radians(CAST(r."lat" AS DOUBLE PRECISION))) *
            cos(radians(CAST(r."long" AS DOUBLE PRECISION)) - radians(${userLong})) +
            sin(radians(${userLat})) * sin(radians(CAST(r."lat" AS DOUBLE PRECISION)))
          )
        ) AS distance
        FROM "Resturant" r
        WHERE r.id IN (${idList})
        AND (
          6371 * acos(
            cos(radians(${userLat})) * cos(radians(CAST(r."lat" AS DOUBLE PRECISION))) *
            cos(radians(CAST(r."long" AS DOUBLE PRECISION)) - radians(${userLong})) +
            sin(radians(${userLat})) * sin(radians(CAST(r."lat" AS DOUBLE PRECISION)))
          )
        ) < ${radiusInKm}
        ORDER BY distance ASC
        LIMIT ${take} OFFSET ${skip};
      `);
      const countResult = await prisma.$queryRawUnsafe(`
        SELECT COUNT(*)::int AS total
        FROM "Resturant" r
        WHERE r.id IN (${idList})
        AND (
          6371 * acos(
            cos(radians(${userLat})) * cos(radians(CAST(r."lat" AS DOUBLE PRECISION))) *
            cos(radians(CAST(r."long" AS DOUBLE PRECISION)) - radians(${userLong})) +
            sin(radians(${userLat})) * sin(radians(CAST(r."lat" AS DOUBLE PRECISION)))
          )
        ) < ${radiusInKm};
      `);
      totalCount = countResult[0]?.total || 0;

      const allNearbyMatchingRaw = await prisma.$queryRawUnsafe(`
        SELECT r.id
        FROM "Resturant" r
        WHERE r.id IN (${idList})
        AND (
          6371 * acos(
            cos(radians(${userLat})) * cos(radians(CAST(r."lat" AS DOUBLE PRECISION))) *
            cos(radians(CAST(r."long" AS DOUBLE PRECISION)) - radians(${userLong})) +
            sin(radians(${userLat})) * sin(radians(CAST(r."lat" AS DOUBLE PRECISION)))
          )
        ) < ${radiusInKm};
      `);
      const finalNearbyIds = allNearbyMatchingRaw.map((r) => r.id);
      if (finalNearbyIds.length > 0) {
        const uniqueCategoryIds = await prisma.restaurantMenu.findMany({
          where: { resturantId: { in: finalNearbyIds } },
          select: { categoryId: true },
          distinct: ["categoryId"],
        });
        const catIds = uniqueCategoryIds
          .map((c) => c.categoryId)
          .filter(Boolean);
        const categoryData = await prisma.resturantMainCategory.findMany({
          where: { id: { in: catIds } },
          include: { translations: true },
        });
        allCategories = categoryData.map((cat) => ({
          id: cat.id.toString(),
          image: cat.image,
          name:
            (
              cat.translations.find((t) => t.languageCode === userLang) ||
              cat.translations[0]
            )?.name || null,
        }));
      }
      restaurants = await Promise.all(
        restaurantsRaw.map(async (r) => {
          const rest = await prisma.resturant.findUnique({
            where: { id: r.id },
            include: {
              auth: {
                select: {
                  id: true,
                  email: true,
                  phoneNumber: true,
                  countryCode: true,
                  profile: {
                    select: {
                      firstName: true,
                      lastName: true,
                      roleName: true,
                      profileImg: true,
                    },
                  },
                },
              },
              files: {
                select: { id: true, media: true, createdAt: true },
              },
              ResturantReview: {
                select: { rating: true },
              },
              RestaurantMenu: {
                where: menuWhere || undefined,
                include: {
                  translations: true,
                  category: {
                    include: { translations: true },
                  },
                  subCategory: {
                    include: { translations: true },
                  },
                  menuAttributes: {
                    include: {
                      attribute: true,
                      variants: true,
                    },
                  },
                },
              },
            },
          });
          return rest ? { ...rest, sqlDistance: r.distance } : null;
        }),
      );
      restaurants = restaurants.filter(Boolean);
    } else {
      [restaurants, totalCount] = await Promise.all([
        prisma.resturant.findMany({
          where: baseWhere,
          skip,
          take,
          orderBy: { createdAt: "desc" },
          include: {
            auth: {
              select: {
                id: true,
                email: true,
                phoneNumber: true,
                countryCode: true,
                profile: {
                  select: {
                    firstName: true,
                    lastName: true,
                    roleName: true,
                    profileImg: true,
                  },
                },
              },
            },
            files: {
              select: { id: true, media: true, createdAt: true },
            },
            ResturantReview: {
              select: { rating: true },
            },
            RestaurantMenu: {
              where: menuWhere || undefined,
              include: {
                translations: true,
                category: {
                  include: { translations: true },
                },
                subCategory: {
                  include: { translations: true },
                },
                menuAttributes: {
                  include: {
                    attribute: true,
                    variants: true,
                  },
                },
              },
            },
          },
        }),
        prisma.resturant.count({
          where: baseWhere,
        }),
      ]);
    }

    let distanceResults = {};
    if (lat && long && restaurants.length > 0) {
      const destinations = restaurants
        .map((r) => `${r.lat},${r.long}`)
        .join("|");
      const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${lat},${long}&destinations=${destinations}&key=${process.env.GOOGLE_API_KEY}`;
      const { data } = await axios.get(url);
      if (data?.rows?.[0]?.elements) {
        restaurants.forEach((r, index) => {
          distanceResults[r.id] = data.rows[0].elements[index];
        });
      }
    }
    const now = moment().tz(timezone);
    const formattedRestaurants = restaurants.map((restaurant) => {
      const distanceData = distanceResults[restaurant.id];
      const distance = distanceData?.distance?.text || null;
      const duration = distanceData?.duration?.text || null;
      const totalRatingCount = restaurant.ResturantReview?.length || 0;
      const averageRating =
        totalRatingCount > 0
          ? (
              restaurant.ResturantReview.reduce(
                (sum, rev) => sum + rev.rating,
                0,
              ) / totalRatingCount
            ).toFixed(1)
          : "0.0";
      const cuisineSet = new Set();
      restaurant.RestaurantMenu?.forEach((menu) => {
        if (menu.category) {
          const categoryTranslation =
            menu.category.translations.find(
              (t) => t.languageCode === userLang,
            ) || menu.category.translations[0];
          if (categoryTranslation?.name) {
            cuisineSet.add(categoryTranslation.name);
          }
        }
      });
      const cuisine = Array.from(cuisineSet);
      const finalDistance =
        distance ||
        (restaurant.sqlDistance
          ? `${parseFloat(restaurant.sqlDistance).toFixed(1)} km`
          : null);
      let status = "Closed Now";
      let closesAt = "";
      if (restaurant.availableTimeStart && restaurant.availableTimeEnd) {
        const openingTime = moment(restaurant.availableTimeStart, "HH:mm").tz(
          timezone,
        );
        const closingTime = moment(restaurant.availableTimeEnd, "HH:mm").tz(
          timezone,
        );
        if (now.isBetween(openingTime, closingTime)) {
          status = "Open Now";
          closesAt = `Closes at ${closingTime.format("hh:mm A")}`;
        } else {
          status = "Closed Now";
          closesAt = `Opens at ${openingTime.format("hh:mm A")}`;
        }
      }
      return {
        restaurantId: restaurant.id.toString(),
        name: restaurant.name,
        location: restaurant.location,
        isAvailable: restaurant.isAvailable,
        isApproved: restaurant.isApproved,
        coordinates: { lat: restaurant.lat, long: restaurant.long },
        rating: averageRating,
        totalRatingCount,
        cuisine: restaurant.cuisine
          ? restaurant.cuisine.split(",").map((c) => c.trim())
          : cuisine,
        type: Array.from(
          new Set(restaurant.RestaurantMenu.map((m) => m.type).filter(Boolean)),
        ),
        distance: finalDistance,
        duration,
        status,
        closesAt,
        mediaFiles: restaurant.files.map((file) => ({
          id: file.id.toString(),
          url: file.media,
          uploadedAt: file.createdAt,
        })),
        owner: {
          authId: restaurant.auth?.id?.toString(),
          email: restaurant.auth?.email,
          phoneNumber: restaurant.auth?.phoneNumber,
          countryCode: restaurant.auth?.countryCode,
          profile: {
            firstName: restaurant.auth?.profile?.firstName || null,
            lastName: restaurant.auth?.profile?.lastName || null,
            role: restaurant.auth?.profile?.roleName || null,
            profileImage: restaurant.auth?.profile?.profileImg || null,
          },
        },
        menuItems: restaurant.RestaurantMenu.map((menu) => {
          const translation =
            menu.translations.find((t) => t.languageCode === userLang) ||
            menu.translations[0] ||
            {};
          return {
            menuId: menu.id.toString(),
            media: menu.media,
            price: menu.price,
            isAvailable: menu.isAvailable,
            type: menu.type,
            category: menu.category
              ? {
                  id: menu.category.id.toString(),
                  image: menu.category.image,
                  name:
                    (
                      menu.category.translations.find(
                        (t) => t.languageCode === userLang,
                      ) || menu.category.translations[0]
                    )?.name || null,
                }
              : null,
            subCategory: menu.subCategory
              ? {
                  id: menu.subCategory.id.toString(),
                  name:
                    (
                      menu.subCategory.translations.find(
                        (t) => t.languageCode === userLang,
                      ) || menu.subCategory.translations[0]
                    )?.name || null,
                }
              : null,
            translation: {
              languageCode: translation.languageCode || userLang,
              name: translation.name || null,
              description: translation.description || null,
            },
            menuAttributes: (menu.menuAttributes || []).map((attr) => ({
              id: attr.id.toString(),
              attributeName:
                userLang === "ar"
                  ? attr.attribute?.nameAr || attr.attribute?.nameEn
                  : attr.attribute?.nameEn || attr.attribute?.nameAr,
              attributeId: attr.attributeId.toString(),
              variants: (attr.variants || []).map((v) => ({
                id: v.id.toString(),
                name:
                  userLang === "ar"
                    ? v?.nameAr || v?.nameEn
                    : v?.nameEn || v?.nameAr,

                price: v.price.toString(),
                finalPrice: v.finalPrice.toString(),
              })),
            })),
          };
        }),
      };
    });
    return responseHandler.success(
      res,
      {
        restaurants: formattedRestaurants,
        allCategories,
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / take),
      },
      successCodes.DATA_FETCHED,
    );
  } catch (error) {
    console.error(
      "Error in getAllRegisteredRestaurants:",
      error?.response?.data || error,
    );
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getMenuListOfRestaurant = async (req, res) => {
  try {
    const {
      restaurantId,
      page = 1,
      limit = 10,
      search = "",
      subCategoryId,
    } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    if (!restaurantId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const userLang = res.locals.lang || "en";

    const restaurant = await prisma.resturant.findUnique({
      where: { id: BigInt(restaurantId) },
      include: {
        auth: {
          select: {
            id: true,
            email: true,
            profile: {
              select: {
                firstName: true,
                lastName: true,
                roleName: true,
                profileImg: true,
              },
            },
          },
        },
        files: {
          select: {
            id: true,
            media: true,
            createdAt: true,
          },
        },
      },
    });

    if (!restaurant) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    const currentTime = new Date();
    const todayStr = currentTime.toISOString().split("T")[0];

    const openingTime = restaurant.availableTimeStart
      ? new Date(`${todayStr}T${restaurant.availableTimeStart}`)
      : null;
    const closingTime = restaurant.availableTimeEnd
      ? new Date(`${todayStr}T${restaurant.availableTimeEnd}`)
      : null;

    let status = "Closed Now";
    if (openingTime && closingTime) {
      status =
        currentTime >= openingTime && currentTime <= closingTime
          ? "Open Now"
          : "Closed Now";
    }

    const closesAt = restaurant.availableTimeEnd
      ? `Closes at ${restaurant.availableTimeEnd}`
      : "";

    const subCategoriesRaw = await prisma.restaurantMenu.groupBy({
      by: ["subCategoryId"],
      where: {
        resturantId: BigInt(restaurantId),
        isAvailable: true,
      },
      _count: {
        id: true,
      },
    });

    const subCategoryIds = subCategoriesRaw
      .map((row) => row.subCategoryId)
      .filter(Boolean);

    const subCategoriesData = await prisma.resturantCategory.findMany({
      where: { id: { in: subCategoryIds } },
      include: {
        translations: true,
      },
    });

    const menuWhere = {
      resturantId: BigInt(restaurantId),
      isAvailable: true,
      ...(search
        ? {
            translations: {
              some: {
                name: { contains: search, mode: "insensitive" },
              },
            },
          }
        : {}),
      ...(subCategoryId ? { subCategoryId: BigInt(subCategoryId) } : {}),
    };

    const [menuItems, totalCount] = await Promise.all([
      prisma.restaurantMenu.findMany({
        where: menuWhere,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          translations: true,
          category: true,
          subCategory: true,
          menuAttributes: {
            include: {
              attribute: true,
              variants: true,
            },
          },
        },
      }),
      prisma.restaurantMenu.count({
        where: menuWhere,
      }),
    ]);

    const formattedRestaurant = {
      restaurantId: restaurant.id.toString(),
      name: restaurant.name,
      address: restaurant.location,
      ratings: "4.3 ★",
      status,
      closesAt,
      mediaFiles: restaurant.files.map((file) => file.media),
    };

    const groupedMenus = subCategoriesData.map((subCat) => {
      const countObj = subCategoriesRaw.find(
        (sc) => sc.subCategoryId === subCat.id,
      );

      const translation =
        subCat.translations.find((t) => t.languageCode === userLang) ||
        subCat.translations[0];

      const subMenuItems = menuItems
        .filter((menu) => menu.subCategoryId === subCat.id)
        .map((menu) => {
          const translation =
            menu.translations.find((t) => t.languageCode === userLang) ||
            menu.translations[0] ||
            {};

          // 🛠️ Parse incoming menu prices cleanly
          let displayPrice = menu.price;
          let displayFinalPrice = menu.finalPrice;

          // 🔄 Core Logic: If menu base price is 0, extract from the first variant instead
          if (parseFloat(menu.price) === 0 || !menu.price) {
            // Find the first attribute that contains at least one variant
            const firstAttributeWithVariants = (menu.menuAttributes || []).find(
              (attr) => attr.variants && attr.variants.length > 0,
            );

            if (firstAttributeWithVariants) {
              const firstVariant = firstAttributeWithVariants.variants[0];
              displayPrice = firstVariant.price;
              displayFinalPrice = firstVariant.finalPrice;
            }
          }

          return {
            menuId: menu.id.toString(),
            media: menu.media,
            price: displayPrice,
            finalPrice: displayFinalPrice,
            restaurantId: restaurant.id.toString(),
            restaurantname: restaurant.name,
            isAvailable: menu.isAvailable,
            type: menu.type,
            translation: {
              languageCode: translation.languageCode || userLang,
              name: translation.name || null,
              description: translation.description || null,
            },
            menuAttributes: (menu.menuAttributes || []).map((attr) => ({
              id: attr.id.toString(),
              attributeName:
                userLang === "ar"
                  ? attr.attribute?.nameAr || attr.attribute?.nameEn
                  : attr.attribute?.nameEn || attr.attribute?.nameAr,
              attributeId: attr.attributeId.toString(),
              variants: (attr.variants || []).map((v) => ({
                id: v.id.toString(),
                name:
                  userLang === "ar"
                    ? v?.nameAr || v?.nameEn
                    : v?.nameEn || v?.nameAr,
                price: v.price.toString(),
                finalPrice: v.finalPrice.toString(),
              })),
            })),
          };
        });

      return {
        subCategoryId: subCat.id.toString(),
        name: translation && translation.name ? translation.name : "Unnamed",
        count: countObj ? countObj._count.id : 0,
        menuItems: subMenuItems,
      };
    });

    return responseHandler.success(
      res,
      {
        restaurant: formattedRestaurant,
        menu: groupedMenus,
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / take),
      },
      successCodes.DATA_FETCHED,
    );
  } catch (error) {
    console.error("Error in getMenuListOfRestaurant:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getOwnMenuList = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";
    const {
      page = 1,
      limit = 10,
      search = "",
      startDate,
      endDate,
      categoryId,
    } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);
    const { authId } = req.user;

    const getRestaurantDetails = await prisma.resturant.findUnique({
      where: { authId: BigInt(authId) },
    });

    if (!getRestaurantDetails) {
      return responseHandler.error(res, errorCodes.NO_RESTURANT_FOUND);
    }

    const whereConditions = {
      resturantId: getRestaurantDetails.id,
      translations: {
        some: {
          languageCode: userLang,
          name: { contains: search, mode: "insensitive" },
        },
      },
    };

    if (startDate || endDate) {
      whereConditions.createdAt = {};
      if (startDate) {
        whereConditions.createdAt.gte = new Date(startDate);
      }
      if (endDate) {
        whereConditions.createdAt.lte = new Date(endDate);
      }
    }

    if (categoryId) {
      whereConditions.categoryId = BigInt(categoryId);
    }

    const [categories, totalCount] = await Promise.all([
      prisma.restaurantMenu.findMany({
        where: whereConditions,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          translations: {
            where: { languageCode: userLang },
            select: { name: true, description: true },
          },
          category: {
            select: {
              id: true,
              image: true,
              translations: {
                where: { languageCode: userLang },
                select: { name: true },
              },
            },
          },
          subCategory: {
            select: {
              id: true,
              translations: {
                where: { languageCode: userLang },
                select: { name: true },
              },
            },
          },
          menuAttributes: {
            include: {
              variants: {
                select: {
                  id: true,
                  price: true,
                  finalPrice: true, // ✅ ADDED: Get variant final price from DB
                  nameEn: true,
                  nameAr: true,
                },
              },
            },
          },
        },
      }),

      prisma.restaurantMenu.count({
        where: whereConditions,
      }),
    ]);

    const result = categories.map((c) => {
      const translation = c.translations[0];
      const mainCategoryTranslation = c.category?.translations[0] || null;
      const subCategoryTranslation = c.subCategory?.translations[0] || null;

      // Flatten the multi-level variations safely
      const allVariants =
        c.menuAttributes?.flatMap((attr) => attr.variants || []) || [];

      const variantCount = allVariants.length;

      // Dynamic string check based on active languageCode
      const variantNames = allVariants
        ?.map((v) => {
          if (userLang === "ar") return v.nameAr || v.nameEn;
          return v.nameEn || v.nameAr;
        })
        .filter(Boolean)
        .join(", ");

      // ✅ LOGIC UPDATE: Overwrite base finalPrice if menu is customized and variants exist
      let calculatedPrice = c.price;
      let calculatedFinalPrice = c.finalPrice;

      if (c.isMenuCustomized && allVariants.length > 0) {
        const firstVariant = allVariants[0];
        // Fallback checks onto fields matching your setup
        calculatedFinalPrice =
          firstVariant.finalPrice || firstVariant.price || "0.00";
        calculatedPrice = firstVariant.price || "0";
      }

      return {
        id: c.id,
        media: c.media,
        price: calculatedPrice, // ✅ Sent fallback variant base price
        finalPrice: calculatedFinalPrice, // ✅ Sent variant final price if customized
        isMenuCustomized: c.isMenuCustomized, // ✅ Sent to feed the frontend table column block conditional logic
        name: translation?.name || null,
        description: translation?.description || null,
        categoryId: c?.category?.id,
        categoryName: mainCategoryTranslation?.name || null,
        categoryImage: c?.category?.image || null,
        subCategoryId: c?.subCategory?.id,
        subCategoryName: subCategoryTranslation?.name || null,
        createdAt: c.createdAt,
        isAvailable: c.isAvailable,
        type: c.type,

        variantCount,
        variantNamesString: variantNames || "",
      };
    });

    return responseHandler.success(
      res,
      {
        details: result.length > 0 ? result : [],
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / take),
      },
      successCodes.RESTAURANT_CATEGORY_LIST_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// const getOwnMenuList = async (req, res) => {
//   try {
//     const userLang = res.locals.lang || "en";
//     const {
//       page = 1,
//       limit = 10,
//       search = "",
//       startDate,
//       endDate,
//       categoryId,
//     } = req.query;

//     const skip = (parseInt(page) - 1) * parseInt(limit);
//     const take = parseInt(limit);
//     const { authId } = req.user;

//     const getRestaurantDetails = await prisma.resturant.findUnique({
//       where: { authId: BigInt(authId) },
//     });

//     if (!getRestaurantDetails) {
//       return responseHandler.error(res, errorCodes.NO_RESTURANT_FOUND);
//     }

//     const whereConditions = {
//       resturantId: getRestaurantDetails.id,
//       translations: {
//         some: {
//           languageCode: userLang,
//           name: { contains: search, mode: "insensitive" },
//         },
//       },
//     };

//     if (startDate || endDate) {
//       whereConditions.createdAt = {};
//       if (startDate) {
//         whereConditions.createdAt.gte = new Date(startDate);
//       }
//       if (endDate) {
//         whereConditions.createdAt.lte = new Date(endDate);
//       }
//     }

//     if (categoryId) {
//       whereConditions.categoryId = BigInt(categoryId);
//     }

//     const [categories, totalCount] = await Promise.all([
//       prisma.restaurantMenu.findMany({
//         where: whereConditions,
//         skip,
//         take,
//         orderBy: { createdAt: "desc" },
//         include: {
//           translations: {
//             where: { languageCode: userLang },
//             select: { name: true, description: true },
//           },
//           category: {
//             select: {
//               id: true,
//               image: true,
//               translations: {
//                 where: { languageCode: userLang },
//                 select: { name: true },
//               },
//             },
//           },
//           subCategory: {
//             select: {
//               id: true,
//               translations: {
//                 where: { languageCode: userLang },
//                 select: { name: true },
//               },
//             },
//           },
//         },
//       }),

//       prisma.restaurantMenu.count({
//         where: whereConditions,
//       }),
//     ]);

//     const result = categories.map((c) => {
//       console.log(c, "sdbhskdskdhskdhs");
//       const translation = c.translations[0];
//       const mainCategoryTranslation = c.category?.translations[0] || null;
//       const subCategoryTranslation = c.subCategory?.translations[0] || null;

//       return {
//         id: c.id,
//         media: c.media,
//         price: c.price,
//         finalPrice: c.finalPrice,
//         name: translation?.name || null,
//         description: translation?.description || null,
//         categoryId: c?.category?.id,
//         categoryName: mainCategoryTranslation?.name || null,
//         categoryImage: c?.category?.image || null,
//         subCategoryId: c?.subCategory?.id,
//         subCategoryName: subCategoryTranslation?.name || null,
//         createdAt: c.createdAt,
//         isAvailable: c.isAvailable,
//         type: c.type,
//       };
//     });

//     return responseHandler.success(
//       res,
//       {
//         details: result.length > 0 ? result : [],
//         total: totalCount,
//         page: parseInt(page),
//         limit: parseInt(limit),
//         totalPages: Math.ceil(totalCount / take),
//       },
//       successCodes.RESTAURANT_CATEGORY_LIST_FETCHED,
//     );
//   } catch (error) {
//     return handleZodErrors(res, error);
//   }
// };

const deleteMenuItem = async (req, res) => {
  try {
    const id = BigInt(req.params.id);

    // 1️⃣ Delete all order items linked to this menu
    await prisma.ordersItem.deleteMany({
      where: { menuItemId: id },
    });

    // 2️⃣ Delete translations (already in your code)
    await prisma.restaurantMenuTranslation.deleteMany({
      where: { restaurantMenuId: id },
    });

    // 3️⃣ Finally delete the menu itself
    await prisma.restaurantMenu.delete({
      where: { id },
    });

    return responseHandler.success(res, {}, successCodes.RESTAURANT_DELETED);
  } catch (error) {
    console.error(error);
    return handleZodErrors(res, error);
  }
};

const addCalculated = async (req, res) => {
  try {
    const {
      driverCharge,
      vatPercentage,
      deliveryFeesBelow40,
      deliveryFees40to59,
      deliveryFeesAbove60,
      adminFixedFeesPerOrder,
      adminCommisionOnValuelessThen40,
      adminCommisionOnValueAbove60,
    } = req.body;

    const result = await prisma.$transaction(async (txn) => {
      const data = await txn.resturantCalculationsData.create({
        data: {
          driverCharge,
          vatPercentage,
          deliveryFeesBelow40,
          deliveryFees40to59,
          deliveryFeesAbove60,
          adminFixedFeesPerOrder,
          adminCommisionOnValuelessThen40,
          adminCommisionOnValueAbove60,
        },
      });

      return { data };
    });

    return responseHandler.success(
      res,
      result,
      successCodes.CALCULATION_UPDATED,
    );
  } catch (error) {
    console.error(error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getCalculatedById = async (req, res) => {
  try {
    const data = await prisma.resturantCalculationsData.findMany({});

    if (!data || data.length === 0) {
      return responseHandler.error(
        res,
        errorCodes.NOT_FOUND,
        "Calculation data not found",
      );
    }

    return responseHandler.success(res, data[0], successCodes.DATA_FETCHED);
  } catch (error) {
    console.error("Error in getCalculatedById:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const editCalculated = async (req, res) => {
  try {
    const { id } = req.params; // Expecting an ID for update, or null/undefined if creating a brand new one
    const {
      driverCharge,
      vatPercentage,
      deliveryFeesBelow40,
      deliveryFees40to59,
      deliveryFeesAbove60,
      adminFixedFeesPerOrder,
      adminCommisionOnValuelessThen40,
      adminCommisionOnValueAbove60,
      adminCommisionOnValue40to59,
    } = req.body;

    console.log("bodyData", req.body);

    // Prepare the baseline data payload
    // If fields are missing in req.body for a NEW record, ensure your Prisma schema has defaults,
    // or provide fallback defaults here (e.g., driverCharge ?? 0)
    const updateOrCreateData = {
      driverCharge,
      vatPercentage,
      deliveryFeesBelow40,
      deliveryFees40to59,
      deliveryFeesAbove60,
      adminFixedFeesPerOrder,
      adminCommisionOnValuelessThen40,
      adminCommisionOnValueAbove60,
      adminCommisionOnValue40to59,
    };

    let resultData;

    // IF an ID is provided and is valid, attempt an Upsert
    if (id) {
      const idBigInt = BigInt(id);

      resultData = await prisma.resturantCalculationsData.upsert({
        where: { id: idBigInt },
        update: updateOrCreateData, // If it exists, update it with incoming body data
        create: {
          id: idBigInt, // Keep the same ID if explicitly creating with this ID
          ...updateOrCreateData,
        },
      });
    } else {
      // IF no ID is provided in the params, assume it's a completely new record creation
      resultData = await prisma.resturantCalculationsData.create({
        data: updateOrCreateData,
      });
    }

    return responseHandler.success(
      res,
      { data: resultData },
      successCodes.CALCULATION_UPDATED,
    );
  } catch (error) {
    console.error("Error in editCalculated:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

// const editCalculated = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const {
//       driverCharge,
//       vatPercentage,
//       deliveryFeesBelow40,
//       deliveryFees40to59,
//       deliveryFeesAbove60,
//       adminFixedFeesPerOrder,
//       adminCommisionOnValuelessThen40,
//       adminCommisionOnValueAbove60,
//       adminCommisionOnValue40to59,
//     } = req.body;

//     console.log('bodyData', req.body);

//     if (!id) {
//       return responseHandler.error(res, errorCodes.INVALID_INPUT, "ID is required");
//     }

//     const idBigInt = BigInt(id);

//     // Check if record exists
//     const existing = await prisma.resturantCalculationsData.findUnique({
//       where: { id: idBigInt },
//     });

//     if (!existing) {
//       return responseHandler.error(res, errorCodes.NOT_FOUND, "Calculation record not found");
//     }

//     const data = await prisma.resturantCalculationsData.update({
//       where: { id: idBigInt },
//       data: {
//         driverCharge: driverCharge ?? existing.driverCharge,
//         vatPercentage: vatPercentage ?? existing.vatPercentage,
//         deliveryFeesBelow40: deliveryFeesBelow40 ?? existing.deliveryFeesBelow40,
//         deliveryFees40to59: deliveryFees40to59 ?? existing.deliveryFees40to59,
//         deliveryFeesAbove60: deliveryFeesAbove60 ?? existing.deliveryFeesAbove60,
//         adminFixedFeesPerOrder: adminFixedFeesPerOrder ?? existing.adminFixedFeesPerOrder,
//         adminCommisionOnValuelessThen40: adminCommisionOnValuelessThen40 ?? existing.adminCommisionOnValuelessThen40,
//         adminCommisionOnValueAbove60: adminCommisionOnValueAbove60 ?? existing.adminCommisionOnValueAbove60,
//         adminCommisionOnValue40to59: adminCommisionOnValue40to59 ?? existing.adminCommisionOnValue40to59,
//       },
//     });

//     return responseHandler.success(
//       res,
//       { data },
//       successCodes.CALCULATION_UPDATED
//     );
//   } catch (error) {
//     console.error("Error in editCalculated:", error);
//     return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
//   }
// };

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

const addOrder = async (req, res) => {
  console.log("=== addOrder function called (Relational Pivot Strategy) ===");
  try {
    const {
      restaurantId,
      items, // Format: [{ menuItemId: "123", quantity: 1, variantIds: ["1", "2"] }]
      userAddressId,
      discountPrice,
      couponCode,
      addressId,
      distance,
      address,
      latitude,
      longitude,
      deliveryCharge,
      finalAmount,
    } = req.body;

    const userId = BigInt(req.user.id);
    const discount = parseFloat(discountPrice) || 0;
    const deliveryCharg = parseFloat(deliveryCharge) || 0;
    const finalAmunt = parseFloat(finalAmount) || 0;

    console.log("Request body:", {
      restaurantId,
      userAddressId,
      itemsCount: items?.length,
    });
    console.log("User ID:", userId.toString());

    if (!restaurantId || !Array.isArray(items) || items.length === 0) {
      console.log("Validation failed: missing restaurantId or items");
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    console.log("Step 1: Fetching restaurant...");
    const restaurant = await prisma.resturant.findUnique({
      where: { id: BigInt(restaurantId) },
      include: { auth: { include: { profile: true } } },
    });
    console.log(
      "Restaurant found:",
      restaurant ? `ID ${restaurant.id}` : "NOT FOUND",
    );

    if (!restaurant) {
      console.log("Restaurant not found for ID:", restaurantId);
      return responseHandler.error(res, errorCodes.RESTURAND_NOT_FOUND);
    }

    if (!restaurant.isAvailable) {
      return responseHandler.error(res, errorCodes.RESTAURANT_NOT_AVAILABLE);
    }

    console.log(
      "Step 2: Processing & validating menu items with variations using finalPrice...",
    );
    const processedItems = [];

    for (const item of items) {
      const menuId = BigInt(item.menuItemId);

      const menuItem = await prisma.restaurantMenu.findFirst({
        where: { id: menuId, resturantId: BigInt(restaurantId) },
      });

      if (!menuItem) {
        console.log(`Menu item validation failed for ID: ${item.menuItemId}`);
        return responseHandler.error(
          res,
          errorCodes.NOT_FOUND,
          `Menu item ${item.menuItemId} not found in this restaurant`,
        );
      }

      // Base price defaults to finalPrice, falls back to price
      let computedUnitPrice =
        parseFloat(menuItem.finalPrice) || parseFloat(menuItem.price) || 0;
      const uniqueVariantIds =
        item.variantIds && Array.isArray(item.variantIds)
          ? [...new Set(item.variantIds.map((id) => BigInt(id)))]
          : [];

      // If variants are chosen, resolve their values from the DB using finalPrice
      if (uniqueVariantIds.length > 0) {
        const variantRecords = await prisma.restaurantMenuVariant.findMany({
          where: { id: { in: uniqueVariantIds } },
        });

        if (variantRecords.length !== uniqueVariantIds.length) {
          console.log("One or more variation matching rows are missing in DB.");
          return responseHandler.error(
            res,
            errorCodes.NOT_FOUND,
            "One or more selected attributes or variants do not exist",
          );
        }

        // Accumulate configuration modifiers using finalPrice (VAT included)
        const variationsCost = variantRecords.reduce(
          (sum, v) => sum + (parseFloat(v.finalPrice) || 0),
          0,
        );
        computedUnitPrice += variationsCost;
      }

      const qty = parseInt(item.quantity) || 1;
      const totalItemAmount = computedUnitPrice * qty;
      const currentVatPercentage = 15; // Database standard policy fallback
      const computedWithoutVatPrice =
        computedUnitPrice / (1 + currentVatPercentage / 100);

      processedItems.push({
        menuItemId: menuId,
        quantity: qty,
        unitPrice: computedUnitPrice,
        withoutVatPrice: computedWithoutVatPrice,
        totalAmount: totalItemAmount,
        variantIds: uniqueVariantIds,
      });
    }

    console.log("Step 3: Fetching user profile...");
    const findUser = await prisma.profiles.findUnique({
      where: { id: userId },
    });
    console.log("User found:", findUser ? `ID ${findUser.id}` : "NOT FOUND");

    if (!findUser) {
      console.log("User not found for ID:", userId.toString());
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    console.log("Step 4: Fetching calculation policies...");
    const calc = await prisma.resturantCalculationsData.findMany();
    if (!calc?.length) {
      console.log("No calculation policies found");
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    const policy = calc[0];
    const driverCharge = parseFloat(policy.driverCharge) || 15;
    const vatPercentage = parseFloat(policy.vatPercentage) || 15;
    const deliveryFeesBelow40 = parseFloat(policy.deliveryFeesBelow40) || 8;
    const deliveryFees40to59 = parseFloat(policy.deliveryFees40to59) || 7;
    const deliveryFeesAbove60 = parseFloat(policy.deliveryFeesAbove60) || 6;
    const adminFixedFee = parseFloat(policy.adminFixedFeesPerOrder) || 3;
    const adminCommissionBelow40 =
      parseFloat(policy.adminCommisionOnValuelessThen40) || 20;
    const adminCommission40to59 =
      parseFloat(policy.adminCommisionOnValue40to59) || 18;
    const adminCommissionAbove60 =
      parseFloat(policy.adminCommisionOnValueAbove60) || 15;

    console.log("Step 5: Calculating dynamic order totals...");
    const productTotal = processedItems.reduce(
      (sum, item) => sum + item.totalAmount,
      0,
    );
    const productTotalWithoutVat = processedItems.reduce(
      (sum, item) => sum + item.withoutVatPrice * item.quantity,
      0,
    );

    const finance = calculateOrderFinance(productTotal, productTotalWithoutVat);
    console.log("Finance Calculation:", finance);

    let baseDeliveryFee = 0;
    if (productTotal < 40) {
      baseDeliveryFee = deliveryFeesBelow40;
    } else if (productTotal < 60) {
      baseDeliveryFee = deliveryFees40to59;
    } else {
      baseDeliveryFee = deliveryFeesAbove60;
    }

    const deliveryFeeVAT = (baseDeliveryFee * vatPercentage) / 100;
    const totalDeliveryFee = Math.ceil(baseDeliveryFee + deliveryFeeVAT);
    const netBeforeVAT = productTotal / (1 + vatPercentage / 100);

    let commissionPercentage = 0;
    if (productTotal < 40) {
      commissionPercentage = adminCommissionBelow40;
    } else if (productTotal < 60) {
      commissionPercentage = adminCommission40to59;
    } else {
      commissionPercentage = adminCommissionAbove60;
    }

    const commissionAmount = (netBeforeVAT * commissionPercentage) / 100;
    const vatOnFees =
      ((commissionAmount + adminFixedFee) * vatPercentage) / 100;
    const totalDeduction = commissionAmount + adminFixedFee + vatOnFees;
    const grandTotal = productTotal + totalDeliveryFee;

    console.log("Step 6: Checking for existing cart...");
    let existingCart = await prisma.orders.findFirst({
      where: {
        userId,
        resturantId: BigInt(restaurantId),
        orderStatus: "cart",
      },
    });
    console.log(
      "Existing cart found:",
      existingCart ? `ID ${existingCart.id}` : "No cart found",
    );

    if (existingCart) {
      console.log("Updating existing cart metadata parameters...");
      await prisma.orders.update({
        where: { id: existingCart.id },
        data: {
          addressId: addressId ? BigInt(addressId) : existingCart.addressId,
          address: address || existingCart.address,
          latitude: latitude || existingCart.latitude,
          longitude: longitude || existingCart.longitude,
          distance: distance ? parseFloat(distance) : null,
        },
      });

      console.log("Deleting old items for order ID:", existingCart.id);
      await prisma.ordersItem.deleteMany({
        where: { orderId: existingCart.id },
      });

      console.log(
        "Creating new sequential items along with pivot selections...",
      );
      for (const pItem of processedItems) {
        await prisma.ordersItem.create({
          data: {
            orderId: existingCart.id,
            menuItemId: pItem.menuItemId,
            quantity: pItem.quantity,
            unitPrice: Math.round(pItem.unitPrice), // Rounded safely to match schema Int definitions
            totalAmount: pItem.totalAmount.toFixed(2),
            selectedVariants: {
              create: pItem.variantIds.map((vId) => ({
                variantId: vId,
              })),
            },
          },
        });
      }

      console.log("Upserting order pricing models...");
      await prisma.orderOtherPrice.upsert({
        where: { orderId: existingCart.id },
        update: {
          totalAmount: grandTotal.toFixed(2),
          vatTotal: vatOnFees.toFixed(2),
          delivery: totalDeliveryFee.toFixed(2),
          adminTotal: totalDeduction.toFixed(2),
          discountAmount: discount.toFixed(2),
          couponCode: couponCode || null,
          deliveryCharge: deliveryCharg.toFixed(2),
          finalAmount: finalAmunt.toFixed(2),
        },
        create: {
          orderId: existingCart.id,
          totalAmount: grandTotal.toFixed(2),
          vatTotal: vatOnFees.toFixed(2),
          delivery: totalDeliveryFee.toFixed(2),
          adminTotal: totalDeduction.toFixed(2),
          discountAmount: discount.toFixed(2),
          couponCode: couponCode || null,
          deliveryCharge: deliveryCharg.toFixed(2),
          finalAmount: finalAmunt.toFixed(2),
        },
      });

      await prisma.orderPayment.upsert({
        where: { orderId: existingCart.id },
        update: {
          restaurantId: restaurantId,
          baseDelivery: finance.baseDelivery.toFixed(2),
          delivery: finance.delivery.toFixed(2),
          itemsTotalWithoutVat: finance.netValueBeforeVat.toFixed(2),
          itemsTotalWithVat: finance.amount.toFixed(2),
          finalAmount: finance.finalAmount.toFixed(2),
          commissionScale: (finance.commissionScale * 100).toFixed(2),
          adminFees: finance.adminFees.toFixed(2),
          adminEarning: finance.adminEarning.toFixed(2),
          captainEarning: finance.captainEarning.toFixed(2),
          totalAmount: finance.totalAmount.toFixed(2),
          vatTotal: finance.vatTotal.toFixed(2),
          discountAmount: discount.toFixed(2),
          deliveryCharge: deliveryCharg.toFixed(2),
          couponCode: couponCode || null,
        },
        create: {
          orderId: existingCart.id,
          restaurantId: restaurantId,
          baseDelivery: finance.baseDelivery.toFixed(2),
          delivery: finance.delivery.toFixed(2),
          itemsTotalWithoutVat: finance.netValueBeforeVat.toFixed(2),
          itemsTotalWithVat: finance.amount.toFixed(2),
          finalAmount: finance.finalAmount.toFixed(2),
          commissionScale: (finance.commissionScale * 100).toFixed(2),
          adminFees: finance.adminFees.toFixed(2),
          adminEarning: finance.adminEarning.toFixed(2),
          captainEarning: finance.captainEarning.toFixed(2),
          totalAmount: finance.totalAmount.toFixed(2),
          vatTotal: finance.vatTotal.toFixed(2),
          discountAmount: discount.toFixed(2),
          deliveryCharge: deliveryCharg.toFixed(2),
          couponCode: couponCode || null,
        },
      });

      console.log("Cart updated successfully");
    } else {
      console.log("Creating brand new cart structural baseline...");
      existingCart = await prisma.orders.create({
        data: {
          Profiles_Orders_userIdToProfiles: { connect: { id: findUser.id } },
          resturant: { connect: { id: restaurant.id } },
          orderStatus: "cart",
          paymentMethod: "cash",
          addressId: addressId ? BigInt(addressId) : null,
          address: address,
          latitude: latitude,
          longitude: longitude,
          distance: distance ? parseFloat(distance) : 0,

          items: {
            create: processedItems.map((pItem) => ({
              menuItemId: pItem.menuItemId,
              quantity: pItem.quantity,
              unitPrice: Math.round(pItem.unitPrice),
              totalAmount: pItem.totalAmount.toFixed(2),
              selectedVariants: {
                create: pItem.variantIds.map((vId) => ({
                  variantId: vId,
                })),
              },
            })),
          },
          OrderPayment: {
            create: {
              baseDelivery: finance.baseDelivery.toFixed(2),
              delivery: finance.delivery.toFixed(2),
              itemsTotalWithoutVat: finance.netValueBeforeVat.toFixed(2),
              itemsTotalWithVat: finance.amount.toFixed(2),
              finalAmount: finalAmunt.toFixed(2),
              restaurantId: restaurantId,
              commissionScale: (finance.commissionScale * 100).toFixed(2),
              adminFees: finance.adminFees.toFixed(2),
              adminEarning: finance.adminEarning.toFixed(2),
              captainEarning: finance.captainEarning.toFixed(2),
              totalAmount: finance.totalAmount.toFixed(2),
              vatTotal: finance.vatTotal.toFixed(2),
              discountAmount: discount.toFixed(2),
              deliveryCharge: deliveryCharg.toFixed(2),
              couponCode: couponCode || null,
            },
          },
          orderOtherPrice: {
            create: {
              totalAmount: grandTotal.toFixed(2),
              vatTotal: vatOnFees.toFixed(2),
              delivery: totalDeliveryFee.toFixed(2),
              adminTotal: totalDeduction.toFixed(2),
              deliveryCharge: deliveryCharg.toFixed(2),
              finalAmount: finalAmunt.toFixed(2),
            },
          },
        },
        include: { items: true, orderOtherPrice: true },
      });
      console.log("New cart created with ID:", existingCart.id);
    }

    console.log("=== addOrder completed successfully ===");

    const translations = {
      en: `A new order has been created`,
      ar: `تم إنشاء طلب جديد`,
    };

    const translationRecords = Object.entries(translations).map(
      ([lang, text]) => ({
        languageCode: lang,
        title: text,
      }),
    );

    await prisma.notifications.create({
      data: {
        message: "new order added",
        resturantId: BigInt(restaurantId),
        notificationType: "order",
        title: "New Order",
        orderId: BigInt(existingCart.id),
        module: "restaurant",
        orderType: "restaurant",
        isRead: false,
        service: "order",
        sendTo: "restaurant",
        translations: {
          create: translationRecords,
        },
      },
    });

    const ownerProfileId = restaurant?.auth?.profile?.id;
    if (ownerProfileId) {
      const restaurantFcmToken = await getFcmToken(ownerProfileId);
      if (restaurantFcmToken) {
        console.log(
          `🚀 [Notification] Dispatching push to Owner: ${ownerProfileId}`,
        );
        sendFoodOrderUpdatesPushNotification(restaurantFcmToken, "en", {
          orderId: existingCart.id.toString(),
          restaurantName: restaurant.name || "The Restaurant",
          status: "pending",
          totalAmount: grandTotal.toFixed(2),
        }).catch((err) =>
          console.error(
            `❌ [Notification Error] Push trace tracking failed:`,
            err,
          ),
        );
      }
    }

    return responseHandler.success(
      res,
      {
        cart: existingCart,
        breakdown: {
          productTotal: productTotal.toFixed(2),
          deliveryFee: totalDeliveryFee.toFixed(2),
          grandTotal: grandTotal.toFixed(2),
          vatOnFees: vatOnFees.toFixed(2),
          discountPrice: discount.toFixed(2),
          finalAmount: finalAmunt.toFixed(2),
        },
      },
      successCodes.CART_UPDATED,
    );
  } catch (error) {
    console.error("=== ERROR in addOrder ===");
    console.error("Error message:", error.message);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

// const addOrder = async (req, res) => {
//   console.log("=== addOrder function called ===");
//   try {
//     const {
//       restaurantId,
//       items,
//       userAddressId,
//       discountPrice,
//       couponCode,
//       addressId,
//       address,
//       latitude,
//       longitude,
//       deliveryCharge,
//       finalAmount,
//     } = req.body;

//     const userId = BigInt(req.user.id);
//     const discount = parseFloat(discountPrice) || 0;
//     const deliveryCharg = parseFloat(deliveryCharge) || 0;
//     const finalAmunt = parseFloat(finalAmount) || 0;

//     console.log("Request body:", {
//       restaurantId,
//       userAddressId,
//       itemsCount: items?.length,
//     });
//     console.log("User ID:", userId.toString());

//     if (!restaurantId || !Array.isArray(items) || items.length === 0) {
//       console.log("Validation failed: missing restaurantId or items");
//       return responseHandler.error(res, errorCodes.INVALID_INPUT);
//     }

//     console.log("Step 1: Fetching restaurant...");
//     const restaurant = await prisma.resturant.findUnique({
//       where: { id: BigInt(restaurantId) },
//       include: { auth: { include: { profile: true } } },
//     });
//     console.log(
//       "Restaurant found:",
//       restaurant ? `ID ${restaurant.id}` : "NOT FOUND",
//     );

//     if (!restaurant) {
//       console.log("Restaurant not found for ID:", restaurantId);
//       return responseHandler.error(res, errorCodes.RESTURAND_NOT_FOUND);
//     }

//     if (!restaurant.isAvailable) {
//       return responseHandler.error(res, errorCodes.RESTAURANT_NOT_AVAILABLE);
//     }

//     console.log("Step 2: Validating menu items...");
//     const uniqueItemIds = [
//       ...new Set(items.map((it) => BigInt(it.menuItemId))),
//     ];
//     console.log(
//       "Unique item IDs:",
//       uniqueItemIds.map((id) => id.toString()),
//     );

//     const validItems = await prisma.restaurantMenu.findMany({
//       where: {
//         id: { in: uniqueItemIds },
//         resturantId: BigInt(restaurantId),
//       },
//       select: { id: true },
//     });
//     console.log(
//       "Valid items found:",
//       validItems.length,
//       "Expected:",
//       uniqueItemIds.length,
//     );

//     if (validItems.length !== uniqueItemIds.length) {
//       console.log("Menu item validation failed");
//       return responseHandler.error(
//         res,
//         errorCodes.NOT_FOUND,
//         "One or more menu items not found in this restaurant",
//       );
//     }

//     console.log("Step 3: Fetching user profile...");
//     const findUser = await prisma.profiles.findUnique({
//       where: { id: userId },
//     });
//     console.log("User found:", findUser ? `ID ${findUser.id}` : "NOT FOUND");

//     if (!findUser) {
//       console.log("User not found for ID:", userId.toString());
//       return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
//     }

//     console.log("Step 4: Fetching calculation policies...");
//     const calc = await prisma.resturantCalculationsData.findMany();
//     console.log("Policies found:", calc?.length || 0);

//     if (!calc?.length) {
//       console.log("No calculation policies found");
//       return responseHandler.error(res, errorCodes.NOT_FOUND);
//     }

//     const policy = calc[0];
//     console.log("Policy data:", JSON.stringify(policy, null, 2));

//     const driverCharge = parseFloat(policy.driverCharge) || 15;
//     const vatPercentage = parseFloat(policy.vatPercentage) || 15;
//     const deliveryFeesBelow40 = parseFloat(policy.deliveryFeesBelow40) || 8;
//     const deliveryFees40to59 = parseFloat(policy.deliveryFees40to59) || 7;
//     const deliveryFeesAbove60 = parseFloat(policy.deliveryFeesAbove60) || 6;
//     const adminFixedFee = parseFloat(policy.adminFixedFeesPerOrder) || 3;
//     const adminCommissionBelow40 =
//       parseFloat(policy.adminCommisionOnValuelessThen40) || 20;
//     const adminCommission40to59 =
//       parseFloat(policy.adminCommisionOnValue40to59) || 18;
//     const adminCommissionAbove60 =
//       parseFloat(policy.adminCommisionOnValueAbove60) || 15;

//     console.log("Policy values:", {
//       driverCharge,
//       vatPercentage,
//       deliveryFeesBelow40,
//       deliveryFees40to59,
//       deliveryFeesAbove60,
//       adminFixedFee,
//       adminCommissionBelow40,
//       adminCommission40to59,
//       adminCommissionAbove60,
//     });

//     console.log("Step 5: Calculating order totals...");
//     const productTotal = items.reduce(
//       (sum, item) => sum + item.unitPrice * item.quantity,
//       0,
//     );
//     console.log("Product total:", productTotal);

//     const productTotalWithoutVat = items.reduce(
//       (sum, item) => sum + item.withoutVatPrice * item.quantity,
//       0,
//     );
//     const finance = calculateOrderFinance(productTotal, productTotalWithoutVat);

//     console.log("Finance Calculation:", finance);

//     let baseDeliveryFee = 0;
//     if (productTotal < 40) {
//       baseDeliveryFee = deliveryFeesBelow40;
//       console.log(
//         `Product total ${productTotal} < 40, using delivery fee: ${baseDeliveryFee}`,
//       );
//     } else if (productTotal < 60) {
//       baseDeliveryFee = deliveryFees40to59;
//       console.log(
//         `Product total ${productTotal} between 40-59, using delivery fee: ${baseDeliveryFee}`,
//       );
//     } else {
//       baseDeliveryFee = deliveryFeesAbove60;
//       console.log(
//         `Product total ${productTotal} >= 60, using delivery fee: ${baseDeliveryFee}`,
//       );
//     }

//     const deliveryFeeVAT = (baseDeliveryFee * vatPercentage) / 100;
//     const totalDeliveryFee = Math.ceil(baseDeliveryFee + deliveryFeeVAT);
//     console.log("Delivery calculation:", {
//       baseDeliveryFee,
//       deliveryFeeVAT,
//       totalDeliveryFee,
//     });

//     const netBeforeVAT = productTotal / (1 + vatPercentage / 100);
//     console.log("Net before VAT:", netBeforeVAT);

//     let commissionPercentage = 0;
//     if (productTotal < 40) {
//       commissionPercentage = adminCommissionBelow40;
//       console.log(`Commission for <40: ${commissionPercentage}%`);
//     } else if (productTotal < 60) {
//       commissionPercentage = adminCommission40to59;
//       console.log(`Commission for 40-59: ${commissionPercentage}%`);
//     } else {
//       commissionPercentage = adminCommissionAbove60;
//       console.log(`Commission for >=60: ${commissionPercentage}%`);
//     }

//     const commissionAmount = (netBeforeVAT * commissionPercentage) / 100;
//     const vatOnFees =
//       ((commissionAmount + adminFixedFee) * vatPercentage) / 100;
//     const totalDeduction = commissionAmount + adminFixedFee + vatOnFees;
//     const grandTotal = productTotal + totalDeliveryFee;

//     console.log("Final calculations:", {
//       commissionAmount,
//       adminFixedFee,
//       vatOnFees,
//       totalDeduction,
//       grandTotal,
//     });

//     console.log("Step 6: Checking for existing cart...");
//     let existingCart = await prisma.orders.findFirst({
//       where: {
//         userId,
//         resturantId: BigInt(restaurantId),
//         orderStatus: "cart",
//       },
//       include: { items: true, orderOtherPrice: true },
//     });
//     console.log(
//       "Existing cart found:",
//       existingCart ? `ID ${existingCart.id}` : "No cart found",
//     );

//     if (existingCart) {
//       console.log("Updating existing cart...");

//       // Update order details (address, etc.)
//       await prisma.orders.update({
//         where: { id: existingCart.id },
//         data: {
//           addressId: addressId ? BigInt(addressId) : existingCart.addressId,
//           address: address || existingCart.address,
//           latitude: latitude || existingCart.latitude,
//           longitude: longitude || existingCart.longitude,
//         },
//       });

//       console.log("Deleting old items for order ID:", existingCart.id);
//       await prisma.ordersItem.deleteMany({
//         where: { orderId: existingCart.id },
//       });

//       console.log("Creating new items for order...");
//       await prisma.ordersItem.createMany({
//         data: items.map((item) => ({
//           orderId: existingCart.id,
//           menuItemId: BigInt(item.menuItemId),
//           quantity: parseInt(item.quantity),
//           unitPrice: Math.round(parseFloat(item.unitPrice)),
//           totalAmount: (
//             parseFloat(item.unitPrice) * parseInt(item.quantity)
//           ).toFixed(2),
//         })),
//       });

//       console.log("Upserting order pricing...");

//       await prisma.orderOtherPrice.upsert({
//         where: { orderId: existingCart.id },
//         update: {
//           totalAmount: grandTotal.toFixed(2),
//           vatTotal: vatOnFees.toFixed(2),
//           delivery: totalDeliveryFee.toFixed(2),
//           adminTotal: totalDeduction.toFixed(2),
//           discountAmount: discount.toFixed(2),
//           couponCode: couponCode || null,
//           deliveryCharge: deliveryCharg.toFixed(2),
//           finalAmount: finalAmunt.toFixed(2),
//         },
//         create: {
//           orderId: existingCart.id,
//           totalAmount: grandTotal.toFixed(2),
//           vatTotal: vatOnFees.toFixed(2),
//           delivery: totalDeliveryFee.toFixed(2),
//           adminTotal: totalDeduction.toFixed(2),
//           discountAmount: discount.toFixed(2),
//           couponCode: couponCode || null,
//           deliveryCharge: deliveryCharg.toFixed(2),
//           finalAmount: finalAmunt.toFixed(2),
//         },
//       });

//       await prisma.OrderPayment.upsert({
//         where: {
//           orderId: existingCart.id,
//         },
//         update: {
//           restaurantId: restaurantId,
//           baseDelivery: finance.baseDelivery.toFixed(2),
//           delivery: finance.delivery.toFixed(2),
//           itemsTotalWithoutVat: finance.netValueBeforeVat.toFixed(2),
//           itemsTotalWithVat: finance.amount.toFixed(2),
//           finalAmount: finance.finalAmount.toFixed(2),
//           commissionScale: (finance.commissionScale * 100).toFixed(2), // store 20,18,15

//           adminFees: finance.adminFees.toFixed(2),
//           adminEarning: finance.adminEarning.toFixed(2),
//           captainEarning: finance.captainEarning.toFixed(2),

//           totalAmount: finance.totalAmount.toFixed(2),
//           vatTotal: finance.vatTotal.toFixed(2),

//           discountAmount: discount.toFixed(2),
//           deliveryCharge: deliveryCharg.toFixed(2),
//           couponCode: couponCode || null,
//         },
//         create: {
//           orderId: existingCart.id,
//           restaurantId: restaurantId,
//           baseDelivery: finance.baseDelivery.toFixed(2),
//           delivery: finance.delivery.toFixed(2),
//           itemsTotalWithoutVat: finance.netValueBeforeVat.toFixed(2),
//           itemsTotalWithVat: finance.amount.toFixed(2),
//           finalAmount: finance.finalAmount.toFixed(2),
//           commissionScale: (finance.commissionScale * 100).toFixed(2),

//           adminFees: finance.adminFees.toFixed(2),
//           adminEarning: finance.adminEarning.toFixed(2),
//           captainEarning: finance.captainEarning.toFixed(2),

//           totalAmount: finance.totalAmount.toFixed(2),
//           vatTotal: finance.vatTotal.toFixed(2),

//           discountAmount: discount.toFixed(2),
//           deliveryCharge: deliveryCharg.toFixed(2),
//           couponCode: couponCode || null,
//         },
//       });

//       console.log("Cart updated successfully");
//     } else {
//       console.log("Creating new cart...");
//       existingCart = await prisma.orders.create({
//         data: {
//           Profiles_Orders_userIdToProfiles: { connect: { id: findUser.id } },
//           resturant: { connect: { id: restaurant.id } },
//           orderStatus: "cart",
//           paymentMethod: "cash",
//           addressId: addressId ? BigInt(addressId) : null,
//           address: address,
//           latitude: latitude,
//           longitude: longitude,

//           items: {
//             create: items.map((item) => ({
//               menuItemId: BigInt(item.menuItemId),
//               quantity: parseInt(item.quantity),
//               unitPrice: Math.round(parseFloat(item.unitPrice)),
//               totalAmount: (
//                 parseFloat(item.unitPrice) * parseInt(item.quantity)
//               ).toFixed(2),
//             })),
//           },
//           OrderPayment: {
//             create: {
//               baseDelivery: finance.baseDelivery.toFixed(2),
//               delivery: finance.delivery.toFixed(2),
//               itemsTotalWithoutVat: finance.netValueBeforeVat.toFixed(2),
//               itemsTotalWithVat: finance.amount.toFixed(2),
//               finalAmount: finance.finalAmount.toFixed(2),
//               restaurantId: restaurantId,
//               commissionScale: (finance.commissionScale * 100).toFixed(2),

//               adminFees: finance.adminFees.toFixed(2),
//               adminEarning: finance.adminEarning.toFixed(2),
//               captainEarning: finance.captainEarning.toFixed(2),

//               totalAmount: finance.totalAmount.toFixed(2),
//               vatTotal: finance.vatTotal.toFixed(2),

//               discountAmount: discount.toFixed(2),
//               deliveryCharge: deliveryCharg.toFixed(2),
//               couponCode: couponCode || null,
//             },
//           },
//           orderOtherPrice: {
//             create: {
//               totalAmount: grandTotal.toFixed(2),
//               vatTotal: vatOnFees.toFixed(2),
//               delivery: totalDeliveryFee.toFixed(2),
//               adminTotal: totalDeduction.toFixed(2),
//               deliveryCharge: deliveryCharg.toFixed(2),
//               finalAmount: finalAmunt.toFixed(2),
//             },
//           },
//         },
//         include: { items: true, orderOtherPrice: true },
//       });
//       console.log("New cart created with ID:", existingCart.id);
//     }

//     console.log("=== addOrder completed successfully ===");

//     // 1. Define your translations object
//     const translations = {
//       en: `A new order has been created`,
//       ar: `تم إنشاء طلب جديد`,
//     };

//     // 2. Format it into an array of database rows
//     const translationRecords = Object.entries(translations).map(
//       ([lang, text]) => ({
//         languageCode: lang,
//         title: text, // Adjust column name ('title', 'body', or 'message') based on your schema
//       }),
//     );

//     // 3. Execute the Prisma query
//     await prisma.notifications.create({
//       data: {
//         message: "new order added",
//         resturantId: BigInt(restaurantId),
//         notificationType: "order",
//         title: "New Order",
//         orderId: BigInt(existingCart.id),
//         module: "restaurant",
//         orderType: "restaurant",
//         isRead: false,
//         service: "order",
//         sendTo: "restaurant",
//         translations: {
//           // Prisma looks at this array and creates a row for EACH item,
//           // automatically linking the generated notificationId to both.
//           create: translationRecords,
//         },
//       },
//     });

//     // send notification to restaurant
//     const ownerProfileId = restaurant?.auth?.profile?.id;
//     if (ownerProfileId) {
//       const restaurantFcmToken = await getFcmToken(ownerProfileId);
//       if (restaurantFcmToken) {
//         console.log(
//           `🚀 [Notification] Sending push to Restaurant Owner: ${ownerProfileId}`,
//         );
//         sendFoodOrderUpdatesPushNotification(restaurantFcmToken, "en", {
//           orderId: existingCart.id.toString(),
//           restaurantName: restaurant.name || "The Restaurant",
//           status: "pending",
//           totalAmount: grandTotal.toFixed(2),
//         })
//           .then(() =>
//             console.log(
//               `✅ [Notification] Push dispatched successfully to Restaurant for Order: ${existingCart.id}`,
//             ),
//           )
//           .catch((err) =>
//             console.error(
//               `❌ [Notification Error] Failed for Restaurant Order: ${existingCart.id} | Error:`,
//               err,
//             ),
//           );
//       } else {
//         console.log(
//           `⚠️ [Notification Skip] No FCM token found for Restaurant Owner: ${ownerProfileId}`,
//         );
//       }
//     }

//     return responseHandler.success(
//       res,
//       {
//         cart: existingCart,
//         breakdown: {
//           productTotal: productTotal.toFixed(2),
//           deliveryFee: totalDeliveryFee.toFixed(2),
//           grandTotal: grandTotal.toFixed(2),
//           vatOnFees: vatOnFees.toFixed(2),
//           discountPrice: discount.toFixed(2),
//           finalAmount: finalAmunt.toFixed(2),
//         },
//       },
//       successCodes.CART_UPDATED,
//     );
//   } catch (error) {
//     console.error("=== ERROR in addOrder ===");
//     console.error("Error message:", error.message);
//     console.error("Error stack:", error.stack);
//     console.error(
//       "Error details:",
//       JSON.stringify(error, Object.getOwnPropertyNames(error), 2),
//     );
//     return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
//   }
// };

const payOrderFare = async (req, res) => {
  try {
    const { id: userId, role } = req.user;
    const { orderId, paymentMethod } = req.body;

    if (role !== "user") {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    if (!orderId) {
      return responseHandler.error(res, errorCodes.ORDER_ID_REQUIRED);
    }

    if (!["cash", "wallet", "paytab"].includes(paymentMethod)) {
      return responseHandler.error(res, errorCodes.INVALID_PAYMENT_METHOD);
    }

    const order = await prisma.orders.findFirst({
      where: {
        id: BigInt(orderId),
        userId: BigInt(userId),
      },
      include: {
        items: true,
        resturant: true,
        OrderPayment: true,
      },
    });

    if (!order) {
      return responseHandler.error(res, errorCodes.ORDER_NOT_FOUND);
    }

    if (!order.OrderPayment) {
      return responseHandler.error(res, errorCodes.ORDER_PAYMENT_NOT_FOUND);
    }

    if (order.OrderPayment.paymentStatus === "paid") {
      return responseHandler.error(res, errorCodes.ORDER_PAYMENT_ALREADY_PAID);
    }

    const finalAmount = Number(order.OrderPayment.finalAmount);

    // =========================
    // CASH PAYMENT
    // =========================
    if (paymentMethod === "cash") {
      const result = await prisma.$transaction(async (tx) => {
        await tx.OrderPayment.update({
          where: {
            orderId: BigInt(orderId),
          },
          data: {
            paymentMethod: "cash",
            paymentStatus: "pending",
          },
        });

        return await tx.orders.update({
          where: {
            id: BigInt(orderId),
          },
          data: {
            paymentMethod: "cash",
            orderStatus: "pending",
          },
          include: {
            OrderPayment: true,
            items: true,
            resturant: true,
          },
        });
      });

      return responseHandler.success(res, result, successCodes.PAYMENT_SUCCESS);
    }

    // =========================
    // PAYTAB PAYMENT
    // =========================
    if (paymentMethod === "paytab") {
      await prisma.OrderPayment.update({
        where: {
          orderId: BigInt(orderId),
        },
        data: {
          paymentMethod: "paytab",
          paymentStatus: "pending",
        },
      });

      // Generate PayTabs payment URL here
      return responseHandler.success(res, {
        orderId,
        paymentMethod: "paytab",
        message: "Redirect user to PayTabs payment gateway",
      });
    }

    // =========================
    // WALLET PAYMENT
    // =========================
    const result = await prisma.$transaction(async (tx) => {
      const wallet = await tx.wallets.findUnique({
        where: {
          userId: BigInt(userId),
        },
      });

      if (!wallet) {
        throw new Error("WALLET_NOT_FOUND");
      }

      if (Number(wallet.balance) < finalAmount) {
        throw new Error("INSUFFICIENT_FUNDS");
      }

      await tx.OrderPayment.update({
        where: {
          orderId: BigInt(orderId),
        },
        data: {
          paymentMethod: "wallet",
          paymentStatus: "paid",
        },
      });

      await tx.wallets.update({
        where: {
          userId: BigInt(userId),
        },
        data: {
          balance: {
            decrement: finalAmount,
          },
          totalOutflow: {
            increment: finalAmount,
          },
          WalletTransactions: {
            create: {
              orderId: BigInt(orderId),
              amount: finalAmount,
              transactionType: "debit",
              source: "order_payment",
              serviceType: "FOOD",
              paymentMethod: "wallet",
              status: "completed",
            },
          },
        },
      });

      return await tx.orders.update({
        where: {
          id: BigInt(orderId),
        },
        data: {
          paymentMethod: "wallet",
          paidAt: new Date(),
          orderStatus: "pending",
        },
        include: {
          OrderPayment: true,
          items: true,
          resturant: true,
        },
      });
    });

    if (global.io) {
      global.io.to(orderId.toString()).emit("order:payment:success", {
        orderId: orderId.toString(),
        paymentStatus: "paid",
        paymentMethod: "wallet",
        finalAmount,
      });
    }

    return responseHandler.success(res, result, successCodes.PAYMENT_SUCCESS);
  } catch (error) {
    console.error("PAY_ORDER_ERROR:", error);

    if (error.message === "INSUFFICIENT_FUNDS") {
      return responseHandler.error(res, errorCodes.INSUFFICIENT_FUNDS);
    }

    if (error.message === "WALLET_NOT_FOUND") {
      return responseHandler.error(res, errorCodes.WALLET_NOT_FOUND);
    }

    return responseHandler.error(
      res,
      errorCodes.INTERNAL_SERVER_ERROR,
      error.message,
    );
  }
};

const editOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { items, orderStatus } = req.body;

    if (!orderId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const existingOrder = await prisma.orders.findUnique({
      where: { id: BigInt(orderId) },
      include: { items: true, orderOtherPrice: true },
    });
    if (!existingOrder) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    if (!Array.isArray(items) || items.length === 0) {
      if (orderStatus) {
        const updated = await prisma.orders.update({
          where: { id: BigInt(orderId) },
          data: { orderStatus },
          include: { items: true, orderOtherPrice: true },
        });
        return responseHandler.success(
          res,
          { order: updated, breakdown: updated.orderOtherPrice ?? {} },
          successCodes.ORDER_UPDATED,
        );
      }
      return responseHandler.success(
        res,
        {
          order: existingOrder,
          breakdown: existingOrder.orderOtherPrice ?? {},
        },
        successCodes.ORDER_UPDATED,
      );
    }

    if (existingOrder.orderStatus !== "cart") {
      return responseHandler.error(res, errorCodes.ORDER_ALREADY_PLACED);
    }

    const normalized = items
      .map((it) => {
        const menuItemId = it.menuItemId ?? it.id;
        const quantityNum = Number(it.quantity ?? 0);
        const unitPriceNum = Number(it.unitPrice ?? 0);
        return {
          menuItemId: menuItemId ? BigInt(menuItemId) : null,
          quantityNum,
          unitPriceNum,
        };
      })
      .filter(
        (it) => it.menuItemId && it.quantityNum > 0 && it.unitPriceNum >= 0,
      );

    const calc = await prisma.resturantCalculationsData.findMany();
    if (!calc?.length) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }
    const policy = calc[0];

    const vatPercentage = parseFloat(policy.vatPercentage) || 15;
    const deliveryFeesBelow40 = parseFloat(policy.deliveryFeesBelow40) || 8;
    const deliveryFees40to59 = parseFloat(policy.deliveryFees40to59) || 7;
    const deliveryFeesAbove60 = parseFloat(policy.deliveryFeesAbove60) || 6;
    const adminFixedFee = parseFloat(policy.adminFixedFeesPerOrder) || 3;
    const adminCommissionBelow40 =
      parseFloat(policy.adminCommisionOnValuelessThen40) || 20;
    const adminCommission40to59 =
      parseFloat(policy.adminCommisionOnValue40to59) || 18;
    const adminCommissionAbove60 =
      parseFloat(policy.adminCommisionOnValueAbove60) || 15;

    const productTotal = normalized.reduce(
      (sum, it) => sum + it.unitPriceNum * it.quantityNum,
      0,
    );

    let baseDeliveryFee = 0;
    if (productTotal < 40) baseDeliveryFee = deliveryFeesBelow40;
    else if (productTotal < 60) baseDeliveryFee = deliveryFees40to59;
    else baseDeliveryFee = deliveryFeesAbove60;

    const deliveryFeeVAT = (baseDeliveryFee * vatPercentage) / 100;
    const totalDeliveryFee = Math.ceil(baseDeliveryFee + deliveryFeeVAT);

    const netBeforeVAT = productTotal / (1 + vatPercentage / 100);
    let commissionPercentage = 0;
    if (productTotal < 40) commissionPercentage = adminCommissionBelow40;
    else if (productTotal < 60) commissionPercentage = adminCommission40to59;
    else commissionPercentage = adminCommissionAbove60;

    const commissionAmount = (netBeforeVAT * commissionPercentage) / 100;
    const vatOnFees =
      ((commissionAmount + adminFixedFee) * vatPercentage) / 100;
    const totalDeduction = commissionAmount + adminFixedFee + vatOnFees;
    const grandTotal = productTotal + totalDeliveryFee;

    const updatedOrder = await prisma.$transaction(async (tx) => {
      await tx.ordersItem.deleteMany({ where: { orderId: BigInt(orderId) } });

      if (normalized.length === 0) {
        await tx.orderOtherPrice.deleteMany({
          where: { orderId: BigInt(orderId) },
        });
        const deleted = await tx.orders.delete({
          where: { id: BigInt(orderId) },
        });
        return { clearedCart: true, deleted };
      }

      await tx.orders.update({
        where: { id: BigInt(orderId) },
        data: {
          ...(orderStatus ? { orderStatus } : {}),
          items: {
            create: normalized.map((it) => ({
              menuItemId: it.menuItemId,
              quantity: Math.round(it.quantityNum),
              unitPrice: Math.round(it.unitPriceNum),
              totalAmount: (it.unitPriceNum * it.quantityNum).toFixed(2),
            })),
          },
          orderOtherPrice: {
            upsert: {
              create: {
                totalAmount: grandTotal.toFixed(2),
                vatTotal: vatOnFees.toFixed(2),
                delivery: totalDeliveryFee.toFixed(2),
                adminTotal: totalDeduction.toFixed(2),
              },
              update: {
                totalAmount: grandTotal.toFixed(2),
                vatTotal: vatOnFees.toFixed(2),
                delivery: totalDeliveryFee.toFixed(2),
                adminTotal: totalDeduction.toFixed(2),
              },
            },
          },
        },
      });

      return tx.orders.findUnique({
        where: { id: BigInt(orderId) },
        include: { items: true, orderOtherPrice: true },
      });
    });

    if (updatedOrder && updatedOrder.clearedCart) {
      return responseHandler.success(
        res,
        { cart: null },
        successCodes.CART_CLEARED,
      );
    }

    return responseHandler.success(
      res,
      {
        order: updatedOrder,
        breakdown: updatedOrder.orderOtherPrice
          ? {
              subtotal: updatedOrder.orderOtherPrice.totalAmount,
              vat: updatedOrder.orderOtherPrice.vatTotal,
              delivery: updatedOrder.orderOtherPrice.delivery,
              adminTotal: updatedOrder.orderOtherPrice.adminTotal,
            }
          : {},
      },
      successCodes.ORDER_UPDATED,
    );
  } catch (error) {
    console.error("Error in editOrder:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getUserCartDetails = async (req, res) => {
  try {
    const userId = BigInt(req.user.id);
    if (!userId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const lang = res.locals.lang || "en";

    const cart = await prisma.orders.findFirst({
      where: {
        userId,
        orderStatus: "cart",
      },
      include: {
        resturant: {
          select: {
            id: true,
            name: true,
            location: true,
            files: {
              select: {
                media: true,
              },
              take: 1,
            },
          },
        },
        address: {
          select: {
            id: true,
            title: true,
            address: true,
            latitude: true,
            longitude: true,
            type: true,
          },
        },
        items: {
          include: {
            menu: {
              select: {
                id: true,
                price: true,
                media: true,
                translations: {
                  where: { languageCode: lang },
                  select: { name: true },
                },
              },
            },
          },
        },
        orderOtherPrice: true,
      },
    });

    if (!cart) {
      return responseHandler.success(
        res,
        { cart: null },
        successCodes.EMPTY_CART,
      );
    }

    const subtotal = cart.items.reduce(
      (sum, item) => sum + Number(item.totalAmount),
      0,
    );

    const deliveryFee = Number(cart.orderOtherPrice?.delivery || 0);
    const totalToPay = Number(
      cart.orderOtherPrice?.totalAmount || subtotal + deliveryFee,
    );

    const cartData = {
      orderId: cart.id,
      restaurant: {
        id: cart.resturant?.id,
        name: cart.resturant?.name || "Unknown Restaurant",
        address: cart.resturant?.location || "",
        image: cart.resturant?.files?.[0]?.media || null,
      },
      items: cart.items.map((item) => ({
        id: item.id,
        name: item.menu?.translations?.[0]?.name || "Unnamed Item", // fallback if no translation
        image: item.menu?.media || null,
        quantity: Number(item.quantity || 0),
        unitPrice: Number(item.unitPrice || 0),
        total: Number(item.totalAmount || 0),
      })),
      totals: {
        subtotal: subtotal.toFixed(2),
        vatIncluded: cart.orderOtherPrice?.vatTotal,
        deliveryFee: deliveryFee.toFixed(2),
        toPay: totalToPay.toFixed(2),
      },
      paymentMode: cart.paymentMethod || "cash",
      address: cart.address
        ? {
            id: cart.address.id,
            title: cart.address.title,
            address: cart.address.address,
            latitude: cart.address.latitude,
            longitude: cart.address.longitude,
            type: cart.address.type,
          }
        : null,
      promoApplied: false,
      createdAt: cart.createdAt,
      updatedAt: cart.updatedAt,
    };

    return responseHandler.success(
      res,
      { cart: cartData },
      successCodes.CART_DETAILS_FETCHED,
    );
  } catch (error) {
    console.error("Error in getUserCartDetails:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const decreaseCartItemQuantity = async (req, res) => {
  try {
    const userId = BigInt(req.user.id);
    const { itemId } = req.params;
    if (!itemId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const cart = await prisma.orders.findFirst({
      where: { userId, orderStatus: "cart" },
      include: { items: true, orderOtherPrice: true },
    });

    if (!cart) {
      return responseHandler.error(res, errorCodes.EMPTY_CART);
    }

    const cartItem = cart.items.find((i) => i.id === BigInt(itemId));
    if (!cartItem) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    if (Number(cartItem.quantity) > 1) {
      await prisma.ordersItem.update({
        where: { id: BigInt(itemId) },
        data: {
          quantity: Math.max(0, Math.round(Number(cartItem.quantity)) - 1),
          totalAmount: (
            Math.max(0, Math.round(Number(cartItem.quantity)) - 1) *
            Number(cartItem.unitPrice)
          ).toFixed(2),
        },
      });
    } else {
      await prisma.ordersItem.delete({
        where: { id: BigInt(itemId) },
      });
    }

    const updatedCart = await prisma.orders.findUnique({
      where: { id: cart.id },
      include: { items: true },
    });

    if (updatedCart.items.length === 0) {
      await prisma.orderOtherPrice.deleteMany({ where: { orderId: cart.id } });
      await prisma.orders.delete({ where: { id: cart.id } });
      return responseHandler.success(
        res,
        { cleared: true },
        successCodes.CART_CLEARED,
      );
    }

    const calc = await prisma.resturantCalculationsData.findMany();
    const policy = calc[0];
    const vatPercentage = parseFloat(policy.vatPercentage) || 15;
    const deliveryFeesBelow40 = parseFloat(policy.deliveryFeesBelow40) || 8;
    const deliveryFees40to59 = parseFloat(policy.deliveryFees40to59) || 7;
    const deliveryFeesAbove60 = parseFloat(policy.deliveryFeesAbove60) || 6;
    const adminFixedFee = parseFloat(policy.adminFixedFeesPerOrder) || 3;
    const adminCommissionBelow40 =
      parseFloat(policy.adminCommisionOnValuelessThen40) || 20;
    const adminCommission40to59 =
      parseFloat(policy.adminCommisionOnValue40to59) || 18;
    const adminCommissionAbove60 =
      parseFloat(policy.adminCommisionOnValueAbove60) || 15;

    const productTotal = updatedCart.items.reduce(
      (sum, item) => sum + Number(item.unitPrice) * Number(item.quantity),
      0,
    );

    let baseDeliveryFee = 0;
    if (productTotal < 40) baseDeliveryFee = deliveryFeesBelow40;
    else if (productTotal < 60) baseDeliveryFee = deliveryFees40to59;
    else baseDeliveryFee = deliveryFeesAbove60;

    const deliveryFeeVAT = (baseDeliveryFee * vatPercentage) / 100;
    const totalDeliveryFee = Math.ceil(baseDeliveryFee + deliveryFeeVAT);

    const netBeforeVAT = productTotal / (1 + vatPercentage / 100);
    let commissionPercentage = 0;
    if (productTotal < 40) commissionPercentage = adminCommissionBelow40;
    else if (productTotal < 60) commissionPercentage = adminCommission40to59;
    else commissionPercentage = adminCommissionAbove60;

    const commissionAmount = (netBeforeVAT * commissionPercentage) / 100;
    const vatOnFees =
      ((commissionAmount + adminFixedFee) * vatPercentage) / 100;
    const totalDeduction = commissionAmount + adminFixedFee + vatOnFees;
    const grandTotal = productTotal + totalDeliveryFee;

    await prisma.orderOtherPrice.upsert({
      where: { orderId: updatedCart.id },
      update: {
        totalAmount: grandTotal.toFixed(2),
        vatTotal: vatOnFees.toFixed(2),
        delivery: totalDeliveryFee.toFixed(2),
        adminTotal: totalDeduction.toFixed(2),
      },
      create: {
        orderId: updatedCart.id,
        totalAmount: grandTotal.toFixed(2),
        vatTotal: vatOnFees.toFixed(2),
        delivery: totalDeliveryFee.toFixed(2),
        adminTotal: totalDeduction.toFixed(2),
      },
    });

    return responseHandler.success(
      res,
      { updatedCartId: updatedCart.id },
      successCodes.CART_UPDATED,
    );
  } catch (error) {
    console.error("Error in decreaseCartItemQuantity:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const clearUserCart = async (req, res) => {
  try {
    const userId = BigInt(req.user.id);

    const cart = await prisma.orders.findFirst({
      where: { userId, orderStatus: "cart" },
      select: { id: true },
    });
    if (!cart) {
      return responseHandler.error(res, errorCodes.EMPTY_CART);
    }
    await prisma.ordersItem.deleteMany({ where: { orderId: cart.id } });
    await prisma.orderOtherPrice.deleteMany({ where: { orderId: cart.id } });
    await prisma.orders.delete({ where: { id: cart.id } });
    return responseHandler.success(
      res,
      { cleared: true },
      successCodes.CART_CLEARED,
    );
  } catch (error) {
    console.error("Error in clearUserCart:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const completeOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    if (!orderId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }
    const { orderStatus } = req.body;

    // 1. Fetch order
    const existingOrder = await prisma.orders.findUnique({
      where: { id: BigInt(orderId) },
      include: { items: true, orderOtherPrice: true },
    });

    if (!existingOrder) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }
    console.log(existingOrder, "existingOrdersdnmslkdnsl");
    // 2. Fetch calculation rules
    const calcs = await prisma.resturantCalculationsData.findMany();
    const calc = calcs?.[0];

    if (!calc) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    // Helper values
    const vatPercent = Number(calc.vatPercentage) / 100;
    const driverCharge = Number(calc.driverCharge);
    const adminFixedFee = Number(calc.adminFixedFeesPerOrder);

    // 3. Compute product total
    const productTotal = existingOrder.items.reduce(
      (sum, item) => sum + Number(item.unitPrice) * Number(item.quantity),
      0,
    );

    // 4. Delivery Fee + VAT + rounding
    let deliveryBase = 0;
    if (productTotal < 40) {
      deliveryBase = Number(calc.deliveryFeesBelow40);
    } else if (productTotal >= 40 && productTotal <= 59) {
      deliveryBase = Number(calc.deliveryFees40to59);
    } else {
      deliveryBase = Number(calc.deliveryFeesAbove60);
    }
    const deliveryWithVat = deliveryBase * (1 + vatPercent);
    const deliveryFee = Math.ceil(deliveryWithVat);

    // 5. Merchant Settlement
    const netBeforeVat = productTotal / (1 + vatPercent);

    let commissionPercent = 0;
    if (productTotal < 40) {
      commissionPercent = Number(calc.adminCommisionOnValuelessThen40) / 100;
    } else if (productTotal >= 40 && productTotal <= 59) {
      commissionPercent = Number(calc.adminCommisionOnValue40to59) / 100;
    } else {
      commissionPercent = Number(calc.adminCommisionOnValueAbove60) / 100;
    }

    const commission = netBeforeVat * commissionPercent;
    const vatOnFees = (commission + adminFixedFee) * vatPercent;
    const totalDeduction = commission + adminFixedFee + vatOnFees;
    const merchantReceives = productTotal - totalDeduction;

    // 6. DROOBNA Revenue
    const droobnaRevenue = commission + adminFixedFee + vatOnFees + deliveryFee;
    const droobnaNet = droobnaRevenue - driverCharge;

    // 7. Save or update Restaurant Transaction
    await prisma.restaurantTranaction.upsert({
      where: { orderId: existingOrder.id },
      update: {
        totalAmount: productTotal.toFixed(2),
        commisionPaid: totalDeduction.toFixed(2),
        amountRecieved: merchantReceives.toFixed(2),
        availableWithdrawPrice: merchantReceives.toFixed(2),
        resturantTransactionStatusEnum: "completed",
      },
      create: {
        resturantId: existingOrder.resturantId,
        orderId: existingOrder.id,
        userId: existingOrder.userId,
        totalAmount: productTotal.toFixed(2),
        commisionPaid: totalDeduction.toFixed(2),
        amountRecieved: merchantReceives.toFixed(2),
        availableWithdrawPrice: merchantReceives.toFixed(2),
        resturantTransactionStatusEnum: "completed",
      },
    });

    // 8. Update Wallet manually (string fields)
    const wallet = await prisma.resturantWallet.findUnique({
      where: { resturantId: existingOrder.resturantId },
    });

    const newTotalEarning = wallet
      ? (Number(wallet.totalEarning || 0) + merchantReceives).toFixed(2)
      : merchantReceives.toFixed(2);

    const newCommissionPaid = wallet
      ? (Number(wallet.commissionPaid || 0) + totalDeduction).toFixed(2)
      : totalDeduction.toFixed(2);

    // ✅ FIX: also update withdrawAmount (cumulative merchantReceives)
    const newWithdrawAmount = wallet
      ? (Number(wallet.withdrawAmount || 0) + merchantReceives).toFixed(2)
      : merchantReceives.toFixed(2);

    await prisma.resturantWallet.upsert({
      where: { resturantId: existingOrder.resturantId },
      update: {
        totalEarning: newTotalEarning,
        commissionPaid: newCommissionPaid,
        withdrawAmount: newWithdrawAmount,
      },
      create: {
        resturantId: existingOrder.resturantId,
        totalEarning: newTotalEarning,
        commissionPaid: newCommissionPaid,
        withdrawAmount: newWithdrawAmount,
      },
    });

    // 9. Update order status
    if (orderStatus) {
      await prisma.orders.update({
        where: { id: BigInt(orderId) },
        data: { orderStatus },
      });
    }

    return responseHandler.success(
      res,
      {
        productTotal,
        deliveryFee,
        driverCharge,
        commission,
        adminFixedFee,
        vatOnFees,
        merchantReceives,
        droobnaRevenue,
        droobnaNet,
      },
      successCodes.ORDER_UPDATED,
    );
  } catch (error) {
    console.error("Error in completeOrder:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getRestaurantFinanceData = async (req, res) => {
  try {
    const { resturantId } = req.params;
    const { search } = req.query;

    if (!resturantId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const wallet = await prisma.resturantWallet.findUnique({
      where: { resturantId: BigInt(resturantId) },
    });

    // Prepare OR filters
    let OR = [];
    if (search) {
      // Handle status enum filter
      const statusEnums = ["pending", "completed", "rejected"]; // adjust based on your schema
      const matchedStatus = statusEnums.find((s) =>
        s.toLowerCase().includes(search.toLowerCase()),
      );
      if (matchedStatus) {
        OR.push({
          resturantTransactionStatusEnum: matchedStatus,
        });
      }

      // Handle numeric search for order id
      if (!isNaN(Number(search))) {
        OR.push({
          order: {
            id: Number(search),
          },
        });
      }

      // Handle user name search
      OR.push({
        user: {
          OR: [
            { firstName: { contains: search, mode: "insensitive" } },
            { lastName: { contains: search, mode: "insensitive" } },
          ],
        },
      });
    }

    const transactions = await prisma.restaurantTranaction.findMany({
      where: {
        resturantId: BigInt(resturantId),
        ...(OR.length > 0 && { OR }),
      },
      include: {
        order: true,
        user: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const bankDetails = await prisma.restaurantbankDetails.findMany({
      where: { resturantId: BigInt(resturantId) },
      orderBy: { createdAt: "desc" },
    });

    return responseHandler.success(
      res,
      { wallet, transactions, bankDetails },
      successCodes.DATA_RETRIEVED,
    );
  } catch (error) {
    console.error("Error in getRestaurantFinanceData:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

// async function getFcmToken(userId) {
//   console.log("Fetching FCM token for user:", userId.toString());
//   let token = await redis.get(`fcm:${BigInt(userId)}`);
//   if (!token) {
//     let result = await prisma.fCMToken.findUnique({
//       where: {
//         userId,
//       },
//       select: {
//         token: true,
//       },
//     });
//     console.log("token resut : ", result);
//     if (result) {
//       await redis.set(`fcm:${BigInt(userId)}`, result.token);
//       token = result.token;
//     } else {
//       token = null;
//     }
//   }
//   return token;
// }

// const updateOrderStatus = async (req, res) => {
//   try {
//     const { orderId } = req.params;

//     if (!orderId) {
//       return responseHandler.error(res, errorCodes.INVALID_INPUT);
//     }
//     console.log(orderId, "csbhdjkskdjsdk");
//     const { orderStatus } = req.body;

//     const existingOrder = await prisma.orders.findUnique({
//       where: { id: BigInt(orderId) },
//       include: {
//         resturant: {
//           include: {
//             auth: {
//               include: {
//                 profile: true,
//               },
//             },
//           },
//         },
//         orderOtherPrice: true,
//       },
//     });

//     if (!existingOrder) {
//       return responseHandler.error(res, errorCodes.NOT_FOUND);
//     }

//     let updatedData = {};

//     if (orderStatus) {
//       updatedData.orderStatus = orderStatus;
//     }

//     const updatedOrder = await prisma.orders.update({
//       where: { id: BigInt(orderId) },
//       data: updatedData,
//       include: {
//         items: true,
//         orderOtherPrice: true,
//       },
//     });

//     // 1. Attempt to fetch the FCM Token
//     const fcmToken = await getFcmToken(existingOrder.userId);

//     console.log(
//       `[Notification Check] OrderID: ${orderId} | Status: ${orderStatus}`,
//     );

//     // 2. Trigger Push Notification logic
//     if (fcmToken) {
//       const notificationData = {
//         orderId: orderId.toString(),
//         restaurantName: existingOrder.resturant?.name || "The Restaurant",
//         status: orderStatus,
//         totalAmount: existingOrder.orderOtherPrice?.totalAmount || 0, // Getting total from the relation
//       };

//       console.log(
//         `🚀 [Notification] Sending push to User: ${existingOrder.userId} | Token: ${fcmToken.substring(0, 10)}...`,
//       );
//       console.log(`📦 [Notification Payload]`, notificationData);

//       // Call your notification function (Non-blocking)
//       sendFoodOrderUpdatesPushNotification(
//         fcmToken,
//         "en", // You can replace with existingOrder.Profiles_Orders_userIdToProfiles?.language if available
//         notificationData,
//       )
//         .then(() =>
//           console.log(
//             `✅ [Notification] Push dispatched successfully for Order: ${orderId}`,
//           ),
//         )
//         .catch((err) =>
//           console.error(
//             `❌ [Notification Error] Failed for Order: ${orderId} | Error:`,
//             err,
//           ),
//         );
//     } else {
//       console.log(
//         `⚠️ [Notification Skip] No FCM token found for User: ${existingOrder.userId}. Push not sent.`,
//       );
//     }

//     // Notify Restaurant if status becomes pending
//     if (orderStatus === "pending") {
//       // Save notification in table
//       await prisma.notifications.create({
//         data: {
//           message: "new order added",
//           resturantId: BigInt(existingOrder.resturantId),
//           notificationType: "order",
//           title: "New Order",
//           orderId: BigInt(orderId),
//           module: "restaurant",
//           orderType: "restaurant",
//           isRead: false,
//           sendTo: "restaurant",
//         },
//       });

//       const ownerProfileId = existingOrder.resturant?.auth?.profile?.id;
//       if (ownerProfileId) {
//         const restaurantFcmToken = await getFcmToken(ownerProfileId);
//         if (restaurantFcmToken) {
//           console.log(
//             `🚀 [Notification] Sending push to Restaurant Owner: ${ownerProfileId}`,
//           );
//           sendFoodOrderUpdatesPushNotification(restaurantFcmToken, "en", {
//             orderId: orderId.toString(),
//             restaurantName: existingOrder.resturant?.name || "The Restaurant",
//             status: "pending",
//             totalAmount: existingOrder.orderOtherPrice?.totalAmount || 0,
//           })
//             .then(() =>
//               console.log(
//                 `✅ [Notification] Push dispatched successfully to Restaurant for Order: ${orderId}`,
//               ),
//             )
//             .catch((err) =>
//               console.error(
//                 `❌ [Notification Error] Failed for Restaurant Order: ${orderId} | Error:`,
//                 err,
//               ),
//             );
//         } else {
//           console.log(
//             `⚠️ [Notification Skip] No FCM token found for Restaurant Owner: ${ownerProfileId}`,
//           );
//         }
//       }
//     }
//     return responseHandler.success(
//       res,
//       { order: updatedOrder },
//       successCodes.ORDER_UPDATED,
//     );
//   } catch (error) {
//     console.error("Error in editOrder:", error);
//     return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
//   }
// };

// src/modules/resturantModule/restaurant.controllers.js

// 1. Import the service wrapper following your folder conventions

export const updateOrderStatus = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { orderStatus } = req.body;

    if (!orderId || !orderStatus) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    console.log(
      `[Order State Change] Request received for OrderID: ${orderId} -> Target Status: ${orderStatus}`,
    );

    // Fetch order along with nested profile relations required for the push notification
    const existingOrder = await prisma.orders.findUnique({
      where: { id: BigInt(orderId) },
      include: {
        orderOtherPrice: true,
        OrderPayment: {
          select: {
            finalAmount: true,
          },
        },
        resturant: {
          include: {
            auth: {
              include: {
                profile: true,
              },
            },
          },
        },
      },
    });

    if (!existingOrder) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    // Execute state sync change in PostgreSQL Database
    const updatedOrder = await prisma.orders.update({
      where: { id: BigInt(orderId) },
      data: { orderStatus },
      include: {
        items: true,
        orderOtherPrice: true,
      },
    });

    /* =================================================================
       🚚 TRIGGER BACKGROUND GEOSPATIAL DISPATCH AUTOMATION
    ================================================================= */

    console.log("existingOrder", existingOrder);
    if (orderStatus === "ready") {
      const foodPayload = {
        id: orderId.toString(),
        userId: existingOrder.userId?.toString(),
        pickupLat: existingOrder.resturant?.lat,
        pickupLng: existingOrder.resturant?.long,
        pickup: existingOrder.resturant?.location,
        dropoff: existingOrder.address,
        distance: existingOrder.distance,
        type: "food",
        radius: 2,
        totalAmount: existingOrder.OrderPayment?.finalAmount || 0,
        restaurantName: existingOrder.resturant?.name || "The Restaurant",
      };

      console.log(
        "📤 [QUEUE TRIGGER] Requesting driver for READY order:",
        foodPayload,
      );
      -(
        // Pushes data into your new standalone food worker queue
        (await requestFood(foodPayload))
      );
    }

    /* =================================================================
       📱 NOTIFY USER (FCM PUSH STREAM)
    ================================================================= */
    const fcmToken = await getFcmToken(existingOrder.userId);
    if (fcmToken) {
      const notificationData = {
        orderId: orderId.toString(),
        restaurantName: existingOrder.resturant?.name || "The Restaurant",
        status: orderStatus,
        totalAmount: existingOrder.orderOtherPrice?.totalAmount || 0,
      };

      sendFoodOrderUpdatesPushNotification(
        fcmToken,
        "en",
        notificationData,
      ).catch((err) =>
        console.error(
          `❌ [USER FCM ERROR] Push failed for Order: ${orderId}:`,
          err,
        ),
      );
    }

    /* =================================================================
       🏪 INITIAL RESTAURANT ACQUISITION MANAGEMENT ("pending")
    ================================================================= */
    if (orderStatus === "pending") {
      await prisma.notifications.create({
        data: {
          message: "new order added",
          resturantId: BigInt(existingOrder.resturantId),
          notificationType: "order",
          title: "New Order",
          orderId: BigInt(orderId),
          module: "restaurant",
          orderType: "restaurant",
          isRead: false,
          sendTo: "restaurant",
        },
      });

      // Resolved deep nested path match
      const ownerProfileId = existingOrder.resturant?.auth?.profile?.id;
      if (ownerProfileId) {
        const restaurantFcmToken = await getFcmToken(ownerProfileId);
        if (restaurantFcmToken) {
          sendFoodOrderUpdatesPushNotification(restaurantFcmToken, "en", {
            orderId: orderId.toString(),
            restaurantName: existingOrder.resturant?.name || "The Restaurant",
            status: "pending",
            totalAmount: existingOrder.orderOtherPrice?.totalAmount || 0,
          }).catch((err) =>
            console.error(
              `❌ [RESTAURANT FCM ERROR] Push failed for Order ${orderId}:`,
              err,
            ),
          );
        }
      }
    }

    // Safety: Strip out or stringify any underlying BigInts to prevent native JSON serialization errors
    const serializedOrder = JSON.parse(
      JSON.stringify(updatedOrder, (key, value) =>
        typeof value === "bigint" ? value.toString() : value,
      ),
    );

    return responseHandler.success(
      res,
      { order: serializedOrder },
      successCodes.ORDER_UPDATED,
    );
  } catch (error) {
    console.error(
      "❌ Global Controller Exception in updateOrderStatus:",
      error,
    );
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getAllOrders = async (req, res) => {
  try {
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;
    const search = String(req.query.search || "").trim();

    const skip = (page - 1) * limit;

    const statusValues = [
      "cart",
      "pending",
      "confirmed",
      "accepted",
      "preparing",
      "ready",
      "assignedToDriver",
      "delivered",
      "canceled",
      "completed",
    ];

    const orFilters = [];

    if (search) {
      const matchStatus = statusValues.find(
        (status) => status.toLowerCase() === search.toLowerCase(),
      );

      if (matchStatus) {
        orFilters.push({
          orderStatus: matchStatus,
        });
      }

      // Customer Search
      orFilters.push({
        Profiles_Orders_userIdToProfiles: {
          OR: [
            {
              firstName: {
                contains: search,
              },
            },
            {
              lastName: {
                contains: search,
              },
            },
          ],
        },
      });

      // Restaurant Search
      orFilters.push({
        resturant: {
          name: {
            contains: search,
          },
        },
      });
    }

    const whereClause = {
      orderStatus: {
        not: "cart",
      },
      ...(orFilters.length > 0 && {
        OR: orFilters,
      }),
    };

    const [orders, totalCount] = await Promise.all([
      prisma.orders.findMany({
        where: whereClause,
        skip,
        take: limit,
        orderBy: {
          createdAt: "desc",
        },
        include: {
          items: true,
          orderOtherPrice: true,

          resturant: {
            select: {
              id: true,
              name: true,
              location: true,
            },
          },

          Profiles_Orders_userIdToProfiles: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              profileImg: true,
            },
          },

          Profiles_Orders_driverIdToProfiles: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      }),

      prisma.orders.count({
        where: whereClause,
      }),
    ]);

    const formattedOrders = orders.map(
      ({
        Profiles_Orders_userIdToProfiles,
        Profiles_Orders_driverIdToProfiles,
        ...order
      }) => ({
        ...order,
        user: Profiles_Orders_userIdToProfiles,
        driver: Profiles_Orders_driverIdToProfiles,
      }),
    );

    return responseHandler.success(
      res,
      {
        orders: formattedOrders,
        total: totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit),
      },
      successCodes.ORDERS_LIST_FETCHED,
    );
  } catch (error) {
    console.error("❌ getAllOrders error:", error);

    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

// const getAllOrders = async (req, res) => {
//   try {
//     const page = Number(req.query.page) || 1;
//     const limit = Number(req.query.limit) || 10;
//     const search = String(req.query.search || "").trim();

//     const skip = (page - 1) * limit;

//     const statusValues = [
//       "cart",
//       "pending",
//       "confirmed",
//       "accepted",
//       "preparing",
//       "ready",
//       "assignedToDriver",
//       "delivered",
//       "canceled",
//       "completed",
//     ];

//     const orFilters = [];

//     if (search) {
//       const matchStatus = statusValues.find(
//         (status) => status.toLowerCase() === search.toLowerCase()
//       );

//       if (matchStatus) {
//         orFilters.push({
//           orderStatus: matchStatus,
//         });
//       }

//       // Customer Search
//       orFilters.push({
//         Profiles_Orders_userIdToProfiles: {
//           OR: [
//             {
//               firstName: {
//                 contains: search,
//               },
//             },
//             {
//               lastName: {
//                 contains: search,
//               },
//             },
//           ],
//         },
//       });

//       // Restaurant Search
//       orFilters.push({
//         resturant: {
//           name: {
//             contains: search,
//           },
//         },
//       });
//     }

//     const whereClause = {
//       orderStatus: {
//         not: "cart",
//       },
//       ...(orFilters.length > 0 && {
//         OR: orFilters,
//       }),
//     };

//     const [orders, totalCount] = await Promise.all([
//       prisma.orders.findMany({
//         where: whereClause,
//         skip,
//         take: limit,
//         orderBy: {
//           createdAt: "desc",
//         },
//         include: {
//           items: true,
//           orderOtherPrice: true,

//           resturant: {
//             select: {
//               id: true,
//               name: true,
//               location: true,
//             },
//           },

//           Profiles_Orders_userIdToProfiles: {
//             select: {
//               id: true,
//               firstName: true,
//               lastName: true,
//               profileImg: true,
//             },
//           },

//           Profiles_Orders_driverIdToProfiles: {
//             select: {
//               id: true,
//               firstName: true,
//               lastName: true,
//             },
//           },
//         },
//       }),

//       prisma.orders.count({
//         where: whereClause,
//       }),
//     ]);

//     const formattedOrders = orders.map(
//       ({
//         Profiles_Orders_userIdToProfiles,
//         Profiles_Orders_driverIdToProfiles,
//         ...order
//       }) => ({
//         ...order,
//         user: Profiles_Orders_userIdToProfiles,
//         driver: Profiles_Orders_driverIdToProfiles,
//       })
//     );

//     return responseHandler.success(
//       res,
//       {
//         orders: formattedOrders,
//         total: totalCount,
//         page,
//         limit,
//         totalPages: Math.ceil(totalCount / limit),
//       },
//       successCodes.ORDERS_LIST_FETCHED
//     );
//   } catch (error) {
//     console.error("❌ getAllOrders error:", error);

//     return responseHandler.error(
//       res,
//       errorCodes.INTERNAL_SERVER_ERROR
//     );
//   }
// };

const getUserOrdersHistory = async (req, res) => {
  const userLang = res.locals.lang || "en";

  try {
    const { page = 1, limit = 10, search = "" } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    const targetId = BigInt(req.user.id);

    const paymentFilter = {
      OR: [
        {
          OrderPayment: {
            paymentStatus: {
              in: ["paid", "refunded"],
            },
          },
        },
        {
          paymentMethod: "cash",
        },
      ],
    };

    // 1. Dynamic routing based on whether a driver or customer is logged in
    const whereClause = {
      ...(req.user.role === "driver"
        ? { driverId: targetId }
        : { userId: targetId }),
      ...(search
        ? {
            OR: [
              { orderStatus: { contains: search, mode: "insensitive" } },
              {
                resturant: { name: { contains: search, mode: "insensitive" } },
              },
            ],
          }
        : {}),
    };

    // 2. Execute both queries with matching where filters
    const [orders, totalCount] = await Promise.all([
      prisma.orders.findMany({
        where: {
          ...whereClause,
          ...paymentFilter, // Filter applied to returned data
        },
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          items: {
            include: {
              selectedVariants: {
                include: {
                  menuVariant: true,
                },
              },
              menu: {
                include: {
                  translations: {
                    where: { languageCode: userLang },
                    select: { name: true, description: true },
                  },
                },
              },
            },
          },
          OrderPayment: true,
          resturant: {
            select: {
              id: true,
              name: true,
              location: true,
              files: { select: { id: true, media: true } },
            },
          },
        },
      }),
      prisma.orders.count({
        where: {
          ...whereClause,
          ...paymentFilter, // ✅ MUST match the exact same filters as findMany
        },
      }),
    ]);

    const formattedOrders = orders.map((order) => {
      const { files, ...resturantData } = order.resturant;

      const formattedMedia = files.map((file) => ({
        id: file.id.toString(),
        url: file.media,
      }));

      return {
        ...order,
        id: order.id.toString(),
        userId: order.userId.toString(),
        resturantId: order.resturantId.toString(),
        driverId: order.driverId ? order.driverId.toString() : null,

        resturant: {
          ...resturantData,
          mediaFile: formattedMedia,
        },

        items: order.items.map((item) => {
          const translation = item.menu.translations[0];

          const formattedVariants = (item.selectedVariants || []).map((v) => ({
            id: v.id ? v.id.toString() : undefined,
            orderItemId: v.orderItemId ? v.orderItemId.toString() : undefined,
            variantId: v.variantId ? v.variantId.toString() : undefined,
            details: v.menuVariant
              ? {
                  ...v.menuVariant,
                  id: v.menuVariant.id.toString(),
                  menuItemId: v.menuVariant.menuItemId
                    ? v.menuVariant.menuItemId.toString()
                    : undefined,
                }
              : null,
          }));

          return {
            ...item,
            id: item.id.toString(),
            orderId: item.orderId.toString(),
            menuItemId: item.menuItemId.toString(),
            mediaFile: formattedMedia,
            selectedVariants: formattedVariants,
            menu: {
              ...item.menu,
              id: item.menu.id.toString(),
              name: translation ? translation.name : "N/A",
              description: translation ? translation.description : "",
              translations: undefined,
            },
          };
        }),
      };
    });

    return responseHandler.success(
      res,
      {
        orders: formattedOrders,
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / take) || 0, // Fallback safely to 0 if total is 0
      },
      successCodes.ORDERS_LIST_FETCHED,
    );
  } catch (error) {
    console.error("Order History Error:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getAllOrdersForRestaurant = async (req, res) => {
  const userLang = res.locals.lang || "en"; // ✅ add userLang here

  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      restaurantId,
      fromDate,
      toDate,
      status,
    } = req.query;

    if (!restaurantId) {
      return responseHandler.error(
        res,
        errorCodes.INVALID_INPUT,
        "restaurantId is required",
      );
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    // ✅ Date filter
    const dateFilter = {};
    if (fromDate && toDate) {
      dateFilter.createdAt = {
        gte: new Date(fromDate),
        lte: new Date(toDate),
      };
    } else if (fromDate) {
      dateFilter.createdAt = {
        gte: new Date(fromDate),
      };
    } else if (toDate) {
      dateFilter.createdAt = {
        lte: new Date(toDate),
      };
    }

    // ✅ Search filter (by translated menu name)
    const searchFilter = search
      ? {
          items: {
            some: {
              menu: {
                translations: {
                  some: {
                    name: { contains: search, mode: "insensitive" },
                  },
                },
              },
            },
          },
        }
      : {};

    // ✅ Status filter
    const statusFilter = status ? { orderStatus: status } : {};

    // ✅ Combine all filters
    const whereClause = {
      resturantId: BigInt(restaurantId),
      ...dateFilter,
      ...searchFilter,
      ...statusFilter,
    };

    // ✅ Query database
    const [allOrders, totalCount] = await Promise.all([
      prisma.orders.findMany({
        where: whereClause,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          items: {
            include: {
              menu: {
                include: { translations: true },
              },
            },
          },
          orderOtherPrice: true,
          resturant: true,
          Profiles_Orders_userIdToProfiles: true,
          Profiles_Orders_driverIdToProfiles: true,
        },
      }),
      prisma.orders.count({ where: whereClause }),
    ]);

    // ✅ Format orders for response
    const formattedOrders = allOrders.map((order) => ({
      orderId: order.id.toString(),
      dateTime: new Date(order.createdAt).toLocaleString("en-US", {
        month: "2-digit",
        day: "2-digit",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }),
      assignedDriver:
        `${order.Profiles_Orders_driverIdToProfiles?.firstName || ""} ${order.Profiles_Orders_driverIdToProfiles?.lastName || ""}`.trim() ||
        "N/A",
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentMethod,
      totalAmount: parseFloat(order.orderOtherPrice?.totalAmount || 0).toFixed(
        2,
      ),
      items:
        order.items?.map(
          (it) => it.menu?.translations?.[0]?.name || `Item #${it.menuItemId}`,
        ) || [],
    }));

    // ✅ Final response
    return responseHandler.success(
      res,
      {
        orders: formattedOrders,
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / take),
      },
      successCodes.ORDERS_LIST_FETCHED,
    );
  } catch (error) {
    console.error("❌ Error in getAllOrdersForRestaurant:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getOrderById = async (req, res) => {
  try {
    const { orderId } = req.params;

    if (!orderId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const order = await prisma.orders.findUnique({
      where: { id: BigInt(orderId) },
      include: {
        items: true,
        orderOtherPrice: true,
        resturant: {
          select: { id: true, name: true, location: true },
        },
        Profiles_Orders_userIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            // email: true,
            // phoneNumber: true,
          },
        },
        Profiles_Orders_driverIdToProfiles: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });

    if (!order) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    // Fetch reviews for the items in this order left by the user
    const itemsWithReviews = await Promise.all(
      order.items.map(async (item) => {
        const review = await prisma.resturantReview.findFirst({
          where: {
            userId: order.userId,
            resturantmenuItem: item.menuItemId,
          },
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
                profileImg: true,
              },
            },
          },
          orderBy: {
            createdAt: "desc",
          },
        });

        return {
          ...item,
          id: item.id.toString(),
          orderId: item.orderId.toString(),
          menuItemId: item.menuItemId.toString(),
          rating: review ? review.rating : null,
          feedback: review ? review.comment : null,
          reviewerDetails: review ? review.user : null,
        };
      }),
    );

    // Map relation fields back to user and driver for compatibility
    order.user = order.Profiles_Orders_userIdToProfiles;
    order.driver = order.Profiles_Orders_driverIdToProfiles;
    order.items = itemsWithReviews;

    // Add a summary rating and feedback at the top level if any exists
    const firstReview = itemsWithReviews.find((item) => item.rating !== null);
    order.rating = firstReview ? firstReview.rating : null;
    order.feedback = firstReview ? firstReview.feedback : null;

    // Convert BigInts to strings for JSON serialization
    const formatBigInt = (obj) => {
      for (const key in obj) {
        if (typeof obj[key] === "bigint") {
          obj[key] = obj[key].toString();
        } else if (typeof obj[key] === "object" && obj[key] !== null) {
          formatBigInt(obj[key]);
        }
      }
    };

    formatBigInt(order);

    return responseHandler.success(res, { order }, successCodes.DATA_FETCHED);
  } catch (error) {
    console.error("Error in getOrderById:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const createRestaurantBankDetails = async (req, res) => {
  try {
    const { resturantId, bankname, accountHolderName, accountNumber, code } =
      req.body;

    if (!resturantId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const bankDetails = await prisma.restaurantbankDetails.create({
      data: {
        resturantId: BigInt(resturantId),
        bankname,
        accountHolderName,
        accountNumber,
        code,
      },
    });

    return responseHandler.success(res, bankDetails, successCodes.BANK_ADDED);
  } catch (error) {
    console.error("Error in createRestaurantBankDetails:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getRestaurantDashboardStats = async (req, res) => {
  try {
    const { restaurantId } = req.query;

    if (!restaurantId) {
      return responseHandler.error(
        res,
        errorCodes.INVALID_INPUT,
        "restaurantId is required",
      );
    }

    const resturantIdBigInt = BigInt(restaurantId);

    const [acceptedCount, preparingCount, readyCount, deliveredCount] =
      await Promise.all([
        prisma.orders.count({
          where: { resturantId: resturantIdBigInt, orderStatus: "accepted" },
        }),
        prisma.orders.count({
          where: { resturantId: resturantIdBigInt, orderStatus: "preparing" },
        }),
        prisma.orders.count({
          where: { resturantId: resturantIdBigInt, orderStatus: "ready" },
        }),
        prisma.orders.count({
          where: { resturantId: resturantIdBigInt, orderStatus: "delivered" },
        }),
      ]);

    const wallet = await prisma.resturantWallet.findUnique({
      where: { resturantId: resturantIdBigInt },
    });
    const totalOrders = await prisma.orders.count({
      where: { resturantId: resturantIdBigInt },
    });

    const data = {
      orderStatus: {
        accepted: acceptedCount,
        preparing: preparingCount,
        ready: readyCount,
        delivered: deliveredCount,
      },
      wallet: {
        totalEarning: wallet?.totalEarning || "0",
        commissionPaid: wallet?.commissionPaid || "0",
        totalOrders,
      },
    };

    return responseHandler.success(
      res,
      data,
      successCodes.DASHBOARD_STATS_FETCHED,
    );
  } catch (error) {
    console.error("Error in getRestaurantDashboardStats:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const addRestaurantReview = async (req, res) => {
  try {
    const { resturantId, resturantmenuItem, rating, comment } = req.body;
    const userId = req.user?.id;

    if (!resturantId || !resturantmenuItem || !rating) {
      return responseHandler.error(
        res,
        errorCodes.INVALID_INPUT,
        "Restaurant ID, Menu Item, and rating are required",
      );
    }

    const newReview = await prisma.resturantReview.create({
      data: {
        resturantId: BigInt(resturantId),
        resturantmenuItem: BigInt(resturantmenuItem),
        userId: BigInt(userId),
        rating: parseInt(rating),
        comment: comment || "",
      },
      include: {
        user: {
          select: {
            firstName: true,
            lastName: true,
            profileImg: true,
          },
        },
        menuItem: {
          select: {
            id: true,
            media: true,
            price: true,
            translations: {
              select: {
                languageCode: true,
                name: true,
                description: true,
              },
              where: { languageCode: "en" },
            },
          },
        },
      },
    });

    const formattedReview = {
      ...newReview,
      menuItem: {
        id: newReview.menuItem.id,
        name: newReview.menuItem.translations[0]?.name || "Unnamed Item",
        price: newReview.menuItem.price,
        media: newReview.menuItem.media,
      },
    };

    return responseHandler.success(
      res,
      {
        message: "Review added successfully",
        review: formattedReview,
      },
      successCodes.CREATED,
    );
  } catch (error) {
    console.error("❌ Error in addRestaurantReview:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getRestaurantReviews = async (req, res) => {
  try {
    const { resturantId } = req.params;
    const { page = 1, limit = 10, search = "", rating } = req.query;

    if (!resturantId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    const filters = {
      resturantId: BigInt(resturantId),
      ...(rating ? { rating: parseInt(rating) } : {}),
      ...(search
        ? {
            OR: [
              { comment: { contains: search, mode: "insensitive" } },
              {
                menuItem: {
                  translations: {
                    some: {
                      name: { contains: search, mode: "insensitive" },
                    },
                  },
                },
              },
              {
                user: {
                  OR: [
                    { firstName: { contains: search, mode: "insensitive" } },
                    { lastName: { contains: search, mode: "insensitive" } },
                  ],
                },
              },
            ],
          }
        : {}),
    };

    const [reviews, totalCount, avgRatingAgg] = await Promise.all([
      prisma.resturantReview.findMany({
        where: filters,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              profileImg: true,
            },
          },
          menuItem: {
            select: {
              id: true,
              media: true,
              price: true,
              translations: {
                select: { name: true, languageCode: true },
                where: { languageCode: "en" },
              },
            },
          },
        },
      }),

      prisma.resturantReview.count({ where: filters }),

      prisma.resturantReview.aggregate({
        _avg: { rating: true },
        where: { resturantId: BigInt(resturantId) },
      }),
    ]);

    const avgRating = avgRatingAgg._avg.rating?.toFixed(1) || "0.0";

    const formatted = reviews.map((r) => ({
      id: r.id.toString(),
      customer: `${r.user?.firstName || ""} ${r.user?.lastName || ""}`.trim(),
      avatar: r.user?.profileImg || null,
      dateTime: new Date(r.createdAt).toLocaleString("en-US", {
        month: "2-digit",
        day: "2-digit",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }),
      items: [
        {
          item: r.menuItem?.translations?.[0]?.name || "Unnamed Item",
          price: r.menuItem?.price || "0",
          quantity: Math.floor(Math.random() * 3) + 1,
        },
      ],
      review: r.comment || "—",
      rating: r.rating,
    }));

    return responseHandler.success(res, {
      summary: {
        averageRating: avgRating,
        totalReviews: totalCount,
      },
      reviews: formatted,
      pagination: {
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / take),
      },
    });
  } catch (error) {
    console.error("❌ Error in getRestaurantReviews:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const deleteBankDetails = async (req, res) => {
  try {
    const id = BigInt(req.params.id);

    await prisma.restaurantbankDetails.delete({
      where: { id },
    });

    return responseHandler.success(res, {}, successCodes.BANK_DELETED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const editRestaurantBankDetails = async (req, res) => {
  try {
    const { resturantId } = req.params;
    const { bankname, accountHolderName, accountNumber, code } = req.body;

    if (!resturantId) {
      return responseHandler.error(
        res,
        errorCodes.INVALID_INPUT,
        "Restaurant ID is required",
      );
    }

    const existing = await prisma.restaurantbankDetails.findUnique({
      where: { resturantId: BigInt(resturantId) },
    });

    if (!existing) {
      return responseHandler.error(
        res,
        errorCodes.NOT_FOUND,
        "Bank details not found for this restaurant",
      );
    }

    const bankDetails = await prisma.restaurantbankDetails.update({
      where: { resturantId: BigInt(resturantId) },
      data: {
        bankname,
        accountHolderName,
        accountNumber,
        code,
      },
    });

    return responseHandler.success(res, bankDetails, successCodes.UPDATED);
  } catch (error) {
    console.error("Error in editRestaurantBankDetails:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getRestaurantBankDetails = async (req, res) => {
  try {
    const { resturantId } = req.params;

    if (!resturantId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const bankDetails = await prisma.restaurantbankDetails.findUnique({
      where: { resturantId: BigInt(resturantId) },
    });

    if (!bankDetails) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    return responseHandler.success(res, bankDetails, successCodes.DATA_FETCHED);
  } catch (error) {
    console.error("Error in getRestaurantBankDetails:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getAllBankDetails = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "", restaurantId } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    let whereClause = {};
    if (!restaurantId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }
    if (restaurantId && !isNaN(restaurantId)) {
      whereClause.resturantId = BigInt(restaurantId);
    }

    if (search) {
      whereClause = {
        ...whereClause,
        OR: [
          { bankname: { contains: search, mode: "insensitive" } },
          { accountHolderName: { contains: search, mode: "insensitive" } },
          { accountNumber: { contains: search, mode: "insensitive" } },
          { code: { contains: search, mode: "insensitive" } },
        ],
      };
    }

    const [allBankDetails, totalCount] = await Promise.all([
      prisma.restaurantbankDetails.findMany({
        where: whereClause,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          restaurant: true,
        },
      }),
      prisma.restaurantbankDetails.count({ where: whereClause }),
    ]);

    return responseHandler.success(
      res,
      {
        banks: allBankDetails,
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / take),
      },
      successCodes.SUCCESS,
    );
  } catch (error) {
    console.error("Error in getAllBankDetails:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const createRestaurantWithdrawRequest = async (req, res) => {
  try {
    const { resturantId, witdrawAmount, bankAccountId } = req.body;

    if (!resturantId || !witdrawAmount || !bankAccountId) {
      return responseHandler.error(
        res,
        errorCodes.INVALID_INPUT,
        "All fields are required",
      );
    }

    // Find bank account
    const findBankAccount = await prisma.restaurantbankDetails.findUnique({
      where: { id: BigInt(bankAccountId) },
    });
    if (!findBankAccount) {
      return responseHandler.error(
        res,
        errorCodes.BANK_ACCOUNT_NOT_FOUND,
        "Bank account not found",
      );
    }

    // Find wallet
    const wallet = await prisma.resturantWallet.findUnique({
      where: { resturantId: BigInt(resturantId) },
    });
    if (!wallet) {
      return responseHandler.error(res, errorCodes.WALLET_NOT_FOUND);
    }

    // Convert amounts to numbers (wallet stores as String)
    const availableBalance = parseFloat(wallet.withdrawAmount || "0"); // treat withdrawAmount as "current balance"
    const requestedAmount = parseFloat(witdrawAmount);

    if (requestedAmount > availableBalance) {
      return responseHandler.error(res, errorCodes.INSUFFICIENT_FUNDS);
    }

    // Transaction: deduct from balance + create withdraw request
    const [updatedWallet, withdrawRequest] = await prisma.$transaction([
      prisma.resturantWallet.update({
        where: { resturantId: BigInt(resturantId) },
        data: {
          withdrawAmount: (availableBalance - requestedAmount).toString(), // deduct here
        },
      }),
      prisma.restaurantWithdrawRequest.create({
        data: {
          resturantId: BigInt(resturantId),
          witdrawAmount: requestedAmount.toString(),
          bankAccountId: findBankAccount.id,
          resturantWithdrawStatusEnum: "pending",
        },
      }),
    ]);

    return responseHandler.success(
      res,
      {
        withdrawRequest,
        wallet: updatedWallet,
      },
      successCodes.WITHDRAW_REQUEST_CREATED,
    );
  } catch (error) {
    console.error("Error in createRestaurantWithdrawRequest:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getAllWithdrawRequests = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "", status } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    let whereClause = {};

    if (status) {
      whereClause.resturantWithdrawStatusEnum = status;
    }

    if (search) {
      whereClause = {
        ...whereClause,
        OR: [
          { resturant: { name: { contains: search, mode: "insensitive" } } },
          { account: { bankname: { contains: search, mode: "insensitive" } } },
          {
            account: {
              accountHolderName: { contains: search, mode: "insensitive" },
            },
          },
        ],
      };
    }

    const [withdrawRequests, totalCount] = await Promise.all([
      prisma.restaurantWithdrawRequest.findMany({
        where: whereClause,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          resturant: true,
          account: true,
        },
      }),
      prisma.restaurantWithdrawRequest.count({ where: whereClause }),
    ]);

    const formattedRequests = withdrawRequests.map((req) => ({
      ...req,
      id: req.id.toString(),
      resturantId: req.resturantId.toString(),
      bankAccountId: req.bankAccountId?.toString(),
      resturant: req.resturant
        ? {
            ...req.resturant,
            id: req.resturant.id.toString(),
            authId: req.resturant.authId.toString(),
          }
        : null,
      account: req.account
        ? {
            ...req.account,
            id: req.account.id.toString(),
            resturantId: req.account.resturantId.toString(),
          }
        : null,
    }));

    return responseHandler.success(
      res,
      {
        requests: formattedRequests,
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / take),
      },
      successCodes.SUCCESS,
    );
  } catch (error) {
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const updateWithdrawRequestStatus = async (req, res) => {
  try {
    const { id, status } = req.body;

    if (!id || !status) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    // const validStatuses = ["pending", "completed", "rejected", "hold"];
    // if (!validStatuses.includes(status.toUpperCase())) {
    //   return responseHandler.error(res, errorCodes.INVALID_INPUT);
    // }

    const updatedRequest = await prisma.restaurantWithdrawRequest.update({
      where: { id: BigInt(id) },
      data: {
        resturantWithdrawStatusEnum: status,
      },
    });

    return responseHandler.success(
      res,
      updatedRequest,
      successCodes.WITHDRAW_STATUS_UPDATED,
    );
  } catch (error) {
    console.error("Error in updateWithdrawRequestStatus:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const createCouponForRestaurant = async (req, res) => {
  try {
    const {
      name,
      restaurantId,
      code,
      description,
      discountType,
      discountValue,
      minOrderValue,
      discountpercentage,
      usageLimit,
      startDate,
      endDate,
      menuItemId,
    } = req.body;

    if (
      !restaurantId ||
      !code ||
      (!discountValue && !discountpercentage) ||
      !startDate ||
      !endDate
    ) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const restaurant = await prisma.resturant.findUnique({
      where: { id: BigInt(restaurantId) },
    });

    if (!restaurant) {
      return responseHandler.error(res, errorCodes.RESTURAND_NOT_FOUND);
    }

    const existing = await prisma.cupons.findUnique({
      where: { code },
    });

    if (existing) {
      return responseHandler.error(res, errorCodes.COUPON_ALREADY_EXISTS);
    }

    const discountTypeMap = {
      PERCENTAGE: "percentage",
      FLAT: "flat",
    };

    const newCoupon = await prisma.cupons.create({
      data: {
        resturantId: BigInt(restaurantId),
        menuItemId: menuItemId ? BigInt(menuItemId) : null,
        name,
        code: code.trim().toUpperCase(),
        description,
        discountType: discountTypeMap[discountType] || "percentage",
        discountValue: parseFloat(discountValue || discountpercentage),
        minOrderValue: minOrderValue ? parseFloat(minOrderValue) : 0,
        discountpercentage: parseFloat(discountpercentage || discountValue),
        usageLimit: usageLimit ? parseInt(usageLimit) : null,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
      },
    });

    return responseHandler.success(
      res,
      { coupon: newCoupon },
      successCodes.COUPON_CREATED,
    );
  } catch (error) {
    console.error("Error in createCouponForRestaurant:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};
const getCouponById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const coupon = await prisma.cupons.findUnique({
      where: { id: BigInt(id) },
      include: {
        menu: {
          select: {
            id: true,
            media: true,
            price: true,
            translations: { select: { name: true } },
          },
        },
        restaurant: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!coupon) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    const formatted = {
      id: coupon.id,
      name: coupon.name,
      code: coupon.code,
      description: coupon.description,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      minOrderValue: coupon.minOrderValue,
      discountpercentage: coupon.discountpercentage,
      usageLimit: coupon.usageLimit,
      usedCount: coupon.usedCount,
      startDate: coupon.startDate,
      endDate: coupon.endDate,
      menuItem: coupon.menu
        ? {
            id: coupon.menu.id,
            name: coupon.menu.translations?.[0]?.name || "Unnamed Item",
            image: coupon.menu.media,
            price: coupon.menu.price,
          }
        : null,
      restaurant: coupon.restaurant
        ? { id: coupon.restaurant.id, name: coupon.restaurant.name }
        : null,
    };

    return responseHandler.success(
      res,
      { coupon: formatted },
      successCodes.DATA_FETCHED,
    );
  } catch (error) {
    console.error("Error in getCouponById:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const updateCoupon = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      code,
      description,
      discountType,
      discountValue,
      minOrderValue,
      discountpercentage,
      usageLimit,
      startDate,
      endDate,
      menuItemId,
    } = req.body;

    if (!id) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const existingCoupon = await prisma.cupons.findUnique({
      where: { id: BigInt(id) },
    });

    if (!existingCoupon) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    if (code) {
      const duplicate = await prisma.cupons.findFirst({
        where: {
          code: code.trim().toUpperCase(),
          NOT: { id: BigInt(id) },
        },
      });

      if (duplicate) {
        return responseHandler.error(res, errorCodes.COUPON_ALREADY_EXISTS);
      }
    }

    const discountTypeMap = {
      PERCENTAGE: "percentage",
      FLAT: "flat",
    };

    const updatedCoupon = await prisma.cupons.update({
      where: { id: BigInt(id) },
      data: {
        name,
        code: code ? code.trim().toUpperCase() : existingCoupon.code,
        description,
        discountType: discountType
          ? discountTypeMap[discountType] || "percentage"
          : existingCoupon.discountType,
        discountValue:
          discountValue !== undefined
            ? parseFloat(discountValue)
            : existingCoupon.discountValue,
        minOrderValue:
          minOrderValue !== undefined
            ? parseFloat(minOrderValue)
            : existingCoupon.minOrderValue,
        discountpercentage:
          discountpercentage !== undefined
            ? parseFloat(discountpercentage)
            : existingCoupon.discountpercentage,
        usageLimit:
          usageLimit !== undefined
            ? parseInt(usageLimit)
            : existingCoupon.usageLimit,
        startDate: startDate ? new Date(startDate) : existingCoupon.startDate,
        endDate: endDate ? new Date(endDate) : existingCoupon.endDate,
        menuItemId: menuItemId ? BigInt(menuItemId) : existingCoupon.menuItemId,
      },
    });

    return responseHandler.success(
      res,
      { coupon: updatedCoupon },
      successCodes.UPDATED,
    );
  } catch (error) {
    console.error("Error in updateCoupon:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const applyCouponToOrder = async (req, res) => {
  try {
    const userId = BigInt(req.user.id);
    const { orderId } = req.params;
    const { code } = req.body;

    if (!orderId || !code) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const order = await prisma.orders.findUnique({
      where: { id: BigInt(orderId) },
      include: { items: true, resturant: true, orderOtherPrice: true },
    });
    if (!order) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    const coupon = await prisma.cupons.findFirst({
      where: {
        code: code.trim().toUpperCase(),
        resturantId: order.resturantId,
        startDate: { lte: new Date() },
        endDate: { gte: new Date() },
        isEnded: false,
      },
    });
    if (!coupon) {
      return responseHandler.error(res, errorCodes.COUPON_INVALID);
    }

    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
      return responseHandler.error(res, errorCodes.COUPON_LIMIT_REACHED);
    }

    // Calculate subtotal
    const subtotal = order.items.reduce(
      (sum, item) => sum + Number(item.unitPrice) * Number(item.quantity),
      0,
    );

    if (subtotal < coupon.minOrderValue) {
      return responseHandler.error(res, {
        code: "MIN_ORDER_VALUE_NOT_MET",
        message: `Minimum order value of ${coupon.minOrderValue} required for this coupon`,
      });
    }

    // Calculate discount
    let discount = 0;
    if (coupon.discountType === "percentage") {
      discount = (subtotal * coupon.discountValue) / 100;
    } else {
      discount = coupon.discountValue;
    }

    // Ensure discount doesn't exceed subtotal
    discount = Math.min(discount, subtotal);
    const newTotal = subtotal - discount;

    // Update the order price record
    await prisma.orderOtherPrice.update({
      where: { orderId: order.id },
      data: {
        totalAmount: newTotal.toFixed(2),
      },
    });

    // Update coupon usage
    await prisma.cupons.update({
      where: { id: coupon.id },
      data: { usedCount: { increment: 1 } },
    });

    return responseHandler.success(
      res,
      {
        message: "Coupon applied successfully",
        code: coupon.code,
        discount: discount.toFixed(2),
        newTotal: newTotal.toFixed(2),
      },
      successCodes.COUPON_APPLIED,
    );
  } catch (error) {
    console.error("Error in applyCouponToOrder:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const validateCouponForRestaurant = async (req, res) => {
  try {
    const { amount, couponcode, restaurantid } = { ...req.query, ...req.body };
    console.log("Validate Coupon Request:", {
      amount,
      couponcode,
      restaurantid,
      body: req.body,
      query: req.query,
    });

    if (!amount || !couponcode || !restaurantid) {
      const missing = [];
      if (!amount) missing.push("amount");
      if (!couponcode) missing.push("couponcode");
      if (!restaurantid) missing.push("restaurantid");

      return res.status(400).json({
        success: false,
        message: `Invalid input provided. Missing: ${missing.join(", ")}`,
        received: { body: req.body, query: req.query },
      });
    }

    const subtotal = parseFloat(amount);
    const coupon = await prisma.cupons.findFirst({
      where: {
        code: couponcode.trim().toUpperCase(),
        resturantId: BigInt(restaurantid),
        startDate: { lte: new Date() },
        endDate: { gte: new Date() },
        isEnded: false,
      },
    });

    if (!coupon) {
      return responseHandler.error(res, errorCodes.COUPON_INVALID);
    }

    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
      return responseHandler.error(res, errorCodes.COUPON_LIMIT_REACHED);
    }
    // ... inside your subtotal < coupon.minOrderValue check ...

    // ... after fetching the coupon ...

    // FIX: Convert BigInt to Number for comparison
    const minOrderValue = Number(coupon.minOrderValue);

    if (subtotal < minOrderValue) {
      // We manually return a 400 Bad Request instead of letting it hit the catch block
      return res.status(400).json({
        success: false,
        statusCode: 400,
        message: `Minimum order value of ${minOrderValue}(SAR) required for this coupon`,
        data: null,
      });
    }

    // ... rest of your logic ...

    let discount = 0;
    if (coupon.discountType === "percentage") {
      discount = (subtotal * coupon.discountValue) / 100;
    } else {
      discount = coupon.discountValue;
    }

    discount = Math.min(discount, subtotal);
    const finalAmount = subtotal - discount;

    return responseHandler.success(
      res,
      {
        totalAmount: subtotal.toFixed(2),
        discountAmount: discount.toFixed(2),
        finalAmount: finalAmount.toFixed(2),
      },
      successCodes.COUPON_APPLIED,
    );
  } catch (error) {
    console.error("Error in validateCouponForRestaurant:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getRestaurantCoupons = async (req, res) => {
  try {
    const { restaurantId } = req.params;
    const { search = "", startDate, endDate } = req.query;
    const page = parseInt(req.query.page || 1);
    const limit = parseInt(req.query.limit || 10);
    const skip = (page - 1) * limit;

    if (!restaurantId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const restaurant = await prisma.resturant.findUnique({
      where: { id: BigInt(restaurantId) },
    });

    if (!restaurant) {
      return responseHandler.error(res, errorCodes.RESTURAND_NOT_FOUND);
    }

    const filters = { resturantId: BigInt(restaurantId) };

    if (search.trim() !== "") {
      filters.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { code: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }

    if (startDate && endDate) {
      filters.AND = [
        { startDate: { gte: new Date(startDate) } },
        { endDate: { lte: new Date(endDate) } },
      ];
    } else if (startDate) {
      filters.startDate = { gte: new Date(startDate) };
    } else if (endDate) {
      filters.endDate = { lte: new Date(endDate) };
    }

    const [coupons, totalCount] = await Promise.all([
      prisma.cupons.findMany({
        where: filters,
        skip,
        take: limit,
        include: {
          menu: {
            select: {
              id: true,
              media: true,
              price: true,
              translations: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.cupons.count({ where: filters }),
    ]);

    const formatted = coupons.map((c) => ({
      id: c.id,
      name: c.name,
      code: c.code,
      description: c.description,
      discountType: c.discountType,
      discountValue: c.discountValue,
      minOrderValue: c.minOrderValue,
      discountpercentage: c.discountpercentage,
      usageLimit: c.usageLimit,
      usedCount: c.usedCount,
      isEnded: c.isEnded,
      validFrom: c.startDate,
      validTill: c.endDate,
      menuItem: c.menu
        ? {
            id: c.menu.id,
            name: c.menu.translations?.[0]?.name || "Unnamed Item",
            image: c.menu.media,
            price: c.menu.price,
          }
        : null,
    }));

    return responseHandler.success(
      res,
      {
        coupons: formatted,
        total: totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit),
      },
      successCodes.DATA_FETCHED,
    );
  } catch (error) {
    console.error("❌ Error in getRestaurantCoupons:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getAllCouponsForAdmin = async (req, res) => {
  try {
    const { search = "", startDate, endDate } = req.query;
    const page = parseInt(req.query.page || 1);
    const limit = parseInt(req.query.limit || 10);
    const skip = (page - 1) * limit;

    const filters = {};

    if (search.trim() !== "") {
      filters.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { code: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        {
          restaurant: {
            name: { contains: search, mode: "insensitive" },
          },
        },
      ];
    }

    if (startDate && endDate) {
      filters.AND = [
        { startDate: { gte: new Date(startDate) } },
        { endDate: { lte: new Date(endDate) } },
      ];
    } else if (startDate) {
      filters.startDate = { gte: new Date(startDate) };
    } else if (endDate) {
      filters.endDate = { lte: new Date(endDate) };
    }

    const [coupons, totalCount] = await Promise.all([
      prisma.cupons.findMany({
        where: filters,
        skip,
        take: limit,
        include: {
          restaurant: {
            select: {
              id: true,
              name: true,
              location: true,
            },
          },
          menu: {
            select: {
              id: true,
              media: true,
              price: true,
              translations: {
                select: { name: true },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.cupons.count({ where: filters }),
    ]);

    const formatted = coupons.map((c) => ({
      id: c.id,
      name: c.name,
      code: c.code,
      description: c.description,
      discountType: c.discountType,
      discountValue: c.discountValue,
      minOrderValue: c.minOrderValue,
      discountpercentage: c.discountpercentage,
      usageLimit: c.usageLimit,
      usedCount: c.usedCount,
      isEnded: c.isEnded,
      validFrom: c.startDate,
      validTill: c.endDate,
      restaurant: c.restaurant
        ? {
            id: c.restaurant.id,
            name: c.restaurant.name,
            location: c.restaurant.location,
          }
        : null,
      menuItem: c.menu
        ? {
            id: c.menu.id,
            name: c.menu.translations?.[0]?.name || "Unnamed Item",
            image: c.menu.media,
            price: c.menu.price,
          }
        : null,
    }));

    return responseHandler.success(
      res,
      {
        coupons: formatted,
        total: totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit),
      },
      successCodes.COUPONS_FETCHED,
    );
  } catch (error) {
    console.error("❌ Error in getAllCouponsForAdmin:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const createPromotion = async (req, res) => {
  try {
    const { title, description, type } = req.body;

    if (!title || !type) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const validTypes = ["all", "resturant", "user", "driver"];
    if (!validTypes.includes(type)) {
      return responseHandler.error(res, errorCodes.INVALID_TYPE);
    }

    const newPromotion = await prisma.resturantpromotions.create({
      data: {
        title,
        description,
        type,
      },
    });

    return responseHandler.success(
      res,
      { promotion: newPromotion },
      successCodes.PROMOTION_CREATED,
    );
  } catch (error) {
    console.error("Error in createPromotion:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const editPromotion = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, type } = req.body;

    if (!id) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    // ✅ Find existing promotion
    const existingPromotion = await prisma.resturantpromotions.findUnique({
      where: { id: BigInt(id) },
    });

    if (!existingPromotion) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    if (type) {
      const validTypes = ["all", "resturant", "user", "driver"];
      if (!validTypes.includes(type)) {
        return responseHandler.error(res, errorCodes.INVALID_TYPE);
      }
    }

    const updatedPromotion = await prisma.resturantpromotions.update({
      where: { id: BigInt(id) },
      data: {
        title: title ?? existingPromotion.title,
        description: description ?? existingPromotion.description,
        type: type ?? existingPromotion.type,
      },
    });

    return responseHandler.success(
      res,
      { promotion: updatedPromotion },
      successCodes.PROMOTION_UPDATED,
    );
  } catch (error) {
    console.error("Error in editPromotion:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getAllPromotions = async (req, res) => {
  try {
    const { search = "", startDate, endDate, type } = req.query;
    const page = parseInt(req.query.page || 1);
    const limit = parseInt(req.query.limit || 10);
    const skip = (page - 1) * limit;

    const filters = {};

    if (search.trim() !== "") {
      filters.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }

    if (startDate && endDate) {
      filters.AND = [
        { createdAt: { gte: new Date(startDate) } },
        { createdAt: { lte: new Date(endDate) } },
      ];
    } else if (startDate) {
      filters.createdAt = { gte: new Date(startDate) };
    } else if (endDate) {
      filters.createdAt = { lte: new Date(endDate) };
    }

    if (type) {
      filters.type = type;
    }

    const [promotions, totalCount] = await Promise.all([
      prisma.resturantpromotions.findMany({
        where: filters,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
      }),
      prisma.resturantpromotions.count({ where: filters }),
    ]);

    return responseHandler.success(
      res,
      {
        promotions,
        total: totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit),
      },
      successCodes.PROMOTION_LIST_FETCHED,
    );
  } catch (error) {
    console.error("❌ Error in getAllPromotions:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getPromotionById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const promotion = await prisma.resturantpromotions.findUnique({
      where: { id: BigInt(id) },
    });

    if (!promotion) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    return responseHandler.success(
      res,
      { promotion },
      successCodes.PROMOTION_FETCHED,
    );
  } catch (error) {
    console.error("Error in getPromotionById:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getPromotionsByType = async (req, res) => {
  try {
    const { type } = req.params;
    const { search = "", startDate, endDate, page = 1, limit = 10 } = req.query;

    if (!type) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const validTypes = ["all", "resturant", "user", "driver"];
    if (!validTypes.includes(type)) {
      return responseHandler.error(res, errorCodes.INVALID_TYPE);
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    const filters = { type };

    if (search.trim() !== "") {
      filters.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }

    if (startDate && endDate) {
      filters.AND = [
        { createdAt: { gte: new Date(startDate) } },
        { createdAt: { lte: new Date(endDate) } },
      ];
    } else if (startDate) {
      filters.createdAt = { gte: new Date(startDate) };
    } else if (endDate) {
      filters.createdAt = { lte: new Date(endDate) };
    }
    const [promotions, totalCount] = await Promise.all([
      prisma.resturantpromotions.findMany({
        where: filters,
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.resturantpromotions.count({ where: filters }),
    ]);

    const formattedPromotions = promotions.map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      type: p.type,
      createdAt: p.createdAt,
    }));

    return responseHandler.success(
      res,
      {
        promotions: formattedPromotions,
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / take),
      },
      successCodes.PROMOTION_LIST_FETCHED,
    );
  } catch (error) {
    console.error("❌ Error in getPromotionsByType:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const deletePromotion = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const existingPromotion = await prisma.resturantpromotions.findUnique({
      where: { id: BigInt(id) },
    });

    if (!existingPromotion) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    await prisma.resturantpromotions.delete({
      where: { id: BigInt(id) },
    });

    return responseHandler.success(
      res,
      { message: `Promotion with ID ${id} deleted successfully.` },
      successCodes.PROMOTION_DELETED,
    );
  } catch (error) {
    console.error("Error in deletePromotion:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const deleteCupon = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const existingPromotion = await prisma.cupons.findUnique({
      where: { id: BigInt(id) },
    });

    if (!existingPromotion) {
      return responseHandler.error(res, errorCodes.NOT_FOUND);
    }

    await prisma.cupons.delete({
      where: { id: BigInt(id) },
    });

    return responseHandler.success(res, successCodes.CUPON_DELETED);
  } catch (error) {
    console.error("Error in deletePromotion:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getRestaurantEarnings = async (req, res) => {
  const { startDate, endDate } = req.query;
  const resturantId = req.params.resturantId;

  try {
    if (!resturantId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const restaurantIdBigInt = BigInt(resturantId);

    const dateFilter =
      startDate && endDate
        ? `WHERE "resturantId" = ${restaurantIdBigInt}
           AND DATE("createdAt") BETWEEN '${startDate}' AND '${endDate}'`
        : `WHERE "resturantId" = ${restaurantIdBigInt}`;

    const dailyData = await prisma.$queryRawUnsafe(`
      SELECT 
        TO_CHAR(DATE("createdAt"), 'DD/MM/YYYY') as date,
        COALESCE(SUM(CAST("amountRecieved" as NUMERIC)), 0) as revenue,
        COUNT("id") as orders,
        CASE 
          WHEN COUNT("id") > 0 THEN 
            ROUND((SUM(CAST("amountRecieved" as NUMERIC)) / COUNT("id"))::NUMERIC, 2)
          ELSE 0 
        END as avgOrderValue
      FROM "RestaurantTranaction"
      ${dateFilter}
      GROUP BY DATE("createdAt")
      ORDER BY DATE("createdAt") ASC;
    `);

    const monthlyData = await prisma.$queryRawUnsafe(`
      SELECT 
        TO_CHAR(DATE_TRUNC('month', "createdAt"), 'Mon YYYY') AS month,
        COALESCE(SUM(CAST("amountRecieved" as NUMERIC)), 0) AS revenue
      FROM "RestaurantTranaction"
      ${dateFilter}
      GROUP BY DATE_TRUNC('month', "createdAt")
      ORDER BY DATE_TRUNC('month', "createdAt") ASC;
    `);

    const totalStats = await prisma.$queryRawUnsafe(`
      SELECT 
        COALESCE(SUM(CAST("amountRecieved" as NUMERIC)), 0) AS totalEarnings,
        COALESCE(SUM(CAST("commisionPaid" as NUMERIC)), 0) AS totalCommission,
        COUNT("id") AS totalOrders
      FROM "RestaurantTranaction"
      ${dateFilter};
    `);

    const overviewRow = totalStats?.[0] || {};
    const totalEarnings = Number(
      overviewRow.totalearnings || overviewRow.totalEarnings || 0,
    );
    const totalOrders = Number(
      overviewRow.totalorders || overviewRow.totalOrders || 0,
    );
    const totalCommission = Number(
      overviewRow.totalcommission || overviewRow.totalCommission || 0,
    );
    const avgOrderValue = totalOrders > 0 ? totalEarnings / totalOrders : 0;

    const dataWithGrowth = dailyData.map((day, idx) => {
      const curr = Number(day.revenue) || 0;
      let growthDisplay = "0.0%";
      let trend = "neutral";

      if (idx > 0) {
        const prev = Number(dailyData[idx - 1].revenue) || 0;
        if (prev > 0) {
          const growth = ((curr - prev) / prev) * 100;
          growthDisplay = `${growth > 0 ? "+" : ""}${growth.toFixed(1)}%`;
          trend = growth > 0 ? "up" : growth < 0 ? "down" : "neutral";
        } else if (prev === 0 && curr > 0) {
          growthDisplay = "New";
          trend = "up";
        }
      }

      return {
        date: day.date,
        revenue: curr.toFixed(2),
        orders: Number(day.orders) || 0,
        avgOrderValue: Number(day.avgOrderValue || 0).toFixed(2),
        growth: growthDisplay,
        trend,
      };
    });

    return responseHandler.success(res, {
      overview: {
        totalEarnings: totalEarnings.toFixed(2),
        totalOrders,
        totalCommission: totalCommission.toFixed(2),
        avgOrderValue: avgOrderValue.toFixed(2),
      },
      monthly: monthlyData.map((row) => ({
        month: row.month,
        revenue: Number(row.revenue).toFixed(2),
      })),
      table: dataWithGrowth,
    });
  } catch (err) {
    console.error("Error in getRestaurantEarnings:", err);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getRestaurantCommissions = async (req, res) => {
  try {
    const { page = 1, limit = 10, startDate, endDate } = req.query;
    const resturantId = BigInt(req.params.resturantId);

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    const dateFilter =
      startDate && endDate
        ? `WHERE "resturantId" = ${resturantId}
           AND DATE("createdAt") BETWEEN '${startDate}' AND '${endDate}'`
        : `WHERE "resturantId" = ${resturantId}`;

    const dailyRecords = await prisma.$queryRawUnsafe(`
      SELECT 
        TO_CHAR(DATE("createdAt"), 'YYYY-MM-DD') as date,
        COALESCE(SUM(CAST("totalAmount" as NUMERIC)), 0) as revenue,
        COALESCE(SUM(CAST("commisionPaid" as NUMERIC)), 0) as commission,
        COUNT("id") as orders,
        CASE 
          WHEN SUM(CAST("totalAmount" as NUMERIC)) > 0 THEN 
            ROUND((SUM(CAST("commisionPaid" as NUMERIC)) / SUM(CAST("totalAmount" as NUMERIC)) * 100)::NUMERIC, 1)
          ELSE 0 
        END as rate,
        CASE 
          WHEN COUNT("id") > 0 THEN 
            ROUND((SUM(CAST("commisionPaid" as NUMERIC)) / COUNT("id"))::NUMERIC, 2)
          ELSE 0 
        END as avgCommission
      FROM "RestaurantTranaction"
      ${dateFilter}
      GROUP BY DATE("createdAt")
      ORDER BY DATE("createdAt") DESC
      LIMIT ${take} OFFSET ${skip};
    `);

    const summary = await prisma.$queryRawUnsafe(`
      SELECT 
        COALESCE(SUM(CAST("totalAmount" as NUMERIC)), 0) AS totalEarnings,
        COALESCE(SUM(CAST("commisionPaid" as NUMERIC)), 0) AS totalCommission,
        COUNT("id") AS totalOrders
      FROM "RestaurantTranaction"
      ${dateFilter};
    `);

    const summaryRow = summary?.[0] || {};
    const totalEarnings = Number(
      summaryRow.totalearnings || summaryRow.totalEarnings || 0,
    );
    const totalCommission = Number(
      summaryRow.totalcommission || summaryRow.totalCommission || 0,
    );
    const totalOrders = Number(
      summaryRow.totalorders || summaryRow.totalOrders || 0,
    );

    const formattedTable = dailyRecords.map((r) => ({
      date: r.date,
      revenue: Number(r.revenue || 0).toFixed(2),
      commission: Number(r.commission || 0).toFixed(3),
      rate: `${Number(r.rate || 0).toFixed(1)}%`,
      orders: Number(r.orders || 0),
      avgCommission: Number(r.avgcommission || r.avgCommission || 0).toFixed(2),
    }));

    const totalDaysCount = await prisma.$queryRawUnsafe(`
      SELECT COUNT(DISTINCT DATE("createdAt")) AS count
      FROM "RestaurantTranaction"
      ${dateFilter};
    `);

    const totalPages = Math.ceil(
      Number(totalDaysCount?.[0]?.count || 0) / take,
    );

    return responseHandler.success(res, {
      summary: {
        totalEarnings: totalEarnings.toFixed(2),
        commissionPaid: totalCommission.toFixed(2),
        totalOrders,
      },
      table: {
        data: formattedTable,
        total: Number(totalDaysCount?.[0]?.count || 0),
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages,
      },
    });
  } catch (err) {
    console.error("Error in getRestaurantCommissions:", err);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getRestaurantDashboardSummary = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "", startDate, endDate } = req.query;
    const resturantId = req.params?.resturantId;

    if (!resturantId) {
      return responseHandler.error(res, "Restaurant ID missing", 400);
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    // ✅ Handle dates safely
    let dateFilter = {};
    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      if (!isNaN(start) && !isNaN(end)) {
        dateFilter = { createdAt: { gte: start, lte: end } };
      }
    }

    // ✅ Prepare dynamic search safely
    const validStatuses = [
      "pending",
      "accepted",
      "completed",
      "canceled",
      "assignedToDriver",
      "delivered",
      "ready",
    ]; // match your enum values here

    const searchFilters = [];

    if (search) {
      // If search matches a known order status
      if (validStatuses.includes(search.toLowerCase())) {
        searchFilters.push({ orderStatus: search.toLowerCase() });
      }

      // Add user name filters
      searchFilters.push({
        Profiles_Orders_userIdToProfiles: {
          OR: [
            { firstName: { contains: search, mode: "insensitive" } },
            { lastName: { contains: search, mode: "insensitive" } },
          ],
        },
      });
    }

    // ✅ Construct where clause
    const whereClause = {
      resturantId: BigInt(resturantId),
      orderStatus: { not: "cart" },
      ...dateFilter,
      ...(searchFilters.length > 0 ? { OR: searchFilters } : {}),
    };

    // ✅ Fetch main data
    const [orders, totalCount, transactionsAgg, hourlyData] = await Promise.all(
      [
        prisma.orders.findMany({
          where: whereClause,
          skip,
          take,
          orderBy: { createdAt: "desc" },
          include: {
            orderOtherPrice: true,
            Profiles_Orders_userIdToProfiles: {
              select: { firstName: true, lastName: true },
            },
            items: true,
          },
        }),

        prisma.orders.count({ where: whereClause }),

        prisma.$queryRaw`
          SELECT 
            COALESCE(SUM(CAST("amountRecieved" AS NUMERIC)), 0) AS "amountRecieved",
            COALESCE(SUM(CAST("commisionPaid" AS NUMERIC)), 0) AS "commisionPaid",
            COALESCE(SUM(CAST("totalAmount" AS NUMERIC)), 0) AS "totalAmount"
          FROM "RestaurantTranaction"
          WHERE "resturantId" = ${BigInt(resturantId)}
        `,

        prisma.$queryRaw`
          SELECT 
            EXTRACT(HOUR FROM o."createdAt") AS hour, 
            COUNT(*) AS orders
          FROM "Orders" o
          WHERE o."resturantId" = ${BigInt(resturantId)}
          GROUP BY hour
          ORDER BY hour ASC;
        `,
      ],
    );

    // ✅ Table mapping
    const tableData = orders.map((o) => ({
      orderId: o.id?.toString(),
      customer:
        `${o.Profiles_Orders_userIdToProfiles?.firstName ?? ""} ${o.Profiles_Orders_userIdToProfiles?.lastName ?? ""}`.trim(),
      itemsCount: o.items?.length ?? 0,
      total: Number(o.orderOtherPrice?.totalAmount || 0).toFixed(2),
      payment: o.paymentMethod || "-",
      status: o.orderStatus,
      date: o.createdAt,
    }));

    // ✅ Compute metrics
    const agg = transactionsAgg?.[0] || {};
    const totalEarnings = Number(agg.amountRecieved || 0);
    const commissionPaid = Number(agg.commisionPaid || 0);
    const totalRevenue = Number(agg.totalAmount || 0);
    const avgOrderValue = totalCount > 0 ? totalRevenue / totalCount : 0;

    // ✅ Hourly chart
    const formattedHourly = Array.from({ length: 24 }).map((_, i) => {
      const hourData = hourlyData.find((h) => Number(h.hour) === i);
      return {
        hour: `${i.toString().padStart(2, "0")}:00`,
        orders: hourData ? Number(hourData.orders) : 0,
      };
    });

    // ✅ Final response
    return responseHandler.success(res, {
      overview: {
        totalEarnings: totalEarnings.toFixed(2),
        commissionPaid: commissionPaid.toFixed(2),
        totalOrders: totalCount,
        totalRevenue: totalRevenue.toFixed(2),
        avgOrderValue: avgOrderValue.toFixed(2),
      },
      hourly: formattedHourly,
      table: {
        data: tableData,
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / take),
      },
    });
  } catch (err) {
    console.error("❌ [ERROR] in getRestaurantDashboardSummary:", err);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getAdminCommissionHistory = async (req, res) => {
  try {
    const { page = 1, limit = 10, startDate, endDate, search = "" } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);
    const filters = [];

    if (startDate && endDate) {
      filters.push(
        `DATE(oop."createdAt") BETWEEN '${startDate}' AND '${endDate}'`,
      );
    }

    if (search.trim()) {
      filters.push(`LOWER(r."name") LIKE LOWER('%${search.trim()}%')`);
    }

    const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

    const commissions = await prisma.$queryRawUnsafe(`
      SELECT
        oop."orderId",
        oop."totalAmount",
        oop."adminTotal" AS "commission",
        oop."vatTotal",
        oop."delivery",
        TO_CHAR(oop."createdAt", 'YYYY-MM-DD HH24:MI') AS "date",
        
        -- Restaurant Info
        r."id" AS "restaurantId",
        r."name" AS "restaurantName",
        
        -- Owner Info
        po."firstName" AS "ownerFirstName",
        po."lastName" AS "ownerLastName",
        ao."email" AS "ownerEmail",

        -- Customer Info
        cu."firstName" AS "customerFirstName",
        cu."lastName" AS "customerLastName",
        ca."email" AS "customerEmail"

      FROM "OrderOtherPrice" oop
      JOIN "Orders" o ON oop."orderId" = o."id"
      JOIN "Resturant" r ON o."resturantId" = r."id"

      -- Owner Info (restaurant → auth → profile)
      JOIN "Auth" ao ON r."authId" = ao."id"
      JOIN "Profiles" po ON po."authId" = ao."id"

      -- Customer Info (order.userId → profiles → auth)
      JOIN "Profiles" cu ON o."userId" = cu."id"
      JOIN "Auth" ca ON cu."authId" = ca."id"

      ${whereClause}
      ORDER BY oop."createdAt" DESC
      LIMIT ${take} OFFSET ${skip};
    `);

    const summary = await prisma.$queryRawUnsafe(`
      SELECT
        COALESCE(SUM(CAST(oop."totalAmount" AS NUMERIC)), 0) AS "totalEarnings",
        COALESCE(SUM(CAST(oop."adminTotal" AS NUMERIC)), 0) AS "totalCommission",
        COUNT(oop."id") AS "totalTransactions"
      FROM "OrderOtherPrice" oop
      JOIN "Orders" o ON oop."orderId" = o."id"
      JOIN "Resturant" r ON o."resturantId" = r."id"
      ${whereClause};
    `);

    const totalCount = await prisma.$queryRawUnsafe(`
      SELECT COUNT(*) AS count
      FROM "OrderOtherPrice" oop
      JOIN "Orders" o ON oop."orderId" = o."id"
      JOIN "Resturant" r ON o."resturantId" = r."id"
      ${whereClause};
    `);

    const summaryRow = summary?.[0] || {};
    const totalPages = Math.ceil(Number(totalCount?.[0]?.count || 0) / take);

    const formatted = commissions.map((c) => ({
      orderId: c.orderId,
      restaurant: {
        id: c.restaurantId,
        name: c.restaurantName,
      },
      owner: {
        name: `${c.ownerFirstName || ""} ${c.ownerLastName || ""}`.trim(),
        email: c.ownerEmail,
      },
      customer: {
        name: `${c.customerFirstName || ""} ${c.customerLastName || ""}`.trim(),
        email: c.customerEmail,
      },
      totalAmount: Number(c.totalAmount || 0).toFixed(2),
      commission: Number(c.commission || 0).toFixed(2),
      vatTotal: Number(c.vatTotal || 0).toFixed(2),
      delivery: Number(c.delivery || 0).toFixed(2),
      date: c.date,
    }));

    return responseHandler.success(res, {
      summary: {
        totalEarnings: Number(summaryRow.totalEarnings || 0).toFixed(2),
        totalCommission: Number(summaryRow.totalCommission || 0).toFixed(2),
        totalTransactions: Number(summaryRow.totalTransactions || 0),
      },
      table: {
        data: formatted,
        total: Number(totalCount?.[0]?.count || 0),
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages,
      },
    });
  } catch (err) {
    console.error("❌ Error in getAdminCommissionHistory:", err);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getRestaurantTopItems = async (req, res) => {
  try {
    const restaurantId = BigInt(req.params.resturantId);

    const formatDate = (dateStr) => {
      if (!dateStr) return null;
      const d = new Date(dateStr);
      return d.toISOString().split("T")[0];
    };
    const startDate = formatDate(req.query.startDate);
    const endDate = formatDate(req.query.endDate);

    const dateFilter =
      startDate && endDate
        ? `AND DATE(o."createdAt") BETWEEN '${startDate}' AND '${endDate}'`
        : "";

    const rawResult = await prisma.$queryRawUnsafe(`
      SELECT 
        m.id AS "menuId",
        t.name AS "itemName",
        COUNT(oi.id) AS "orders",
        COALESCE(SUM(CAST(oi."totalAmount" AS NUMERIC)), 0) AS "revenue"
      FROM "OrdersItem" oi
      JOIN "Orders" o ON o.id = oi."orderId"
      JOIN "RestaurantMenu" m ON m.id = oi."menuItemId" 
          AND m."resturantId" = ${restaurantId}
      LEFT JOIN "RestaurantMenuTranslation" t 
        ON t."restaurantMenuId" = m.id AND t."languageCode" = 'en'
      WHERE o."resturantId" = ${restaurantId}
      ${dateFilter}
      GROUP BY m.id, t.name
      ORDER BY "orders" DESC
      LIMIT 10;
    `);

    const topItems = rawResult.map((r) => ({
      menuId: Number(r.menuId),
      itemName: r.itemName,
      orders: Number(r.orders),
      revenue: Number(r.revenue),
    }));

    const totalOrders = topItems.reduce((a, b) => a + (b.orders || 0), 0);

    return responseHandler.success(res, {
      summary: {
        totalItemsSold: totalOrders,
        bestSeller: topItems[0]?.itemName || null,
        bestSellerOrders: topItems[0]?.orders || 0,
      },
      chart: topItems.map((i) => ({ name: i.itemName, orders: i.orders })),
      performance: topItems.map((i, idx) => ({
        rank: idx + 1,
        itemName: i.itemName,
        orders: i.orders,
        revenue: i.revenue.toFixed(2),
        percentage: totalOrders
          ? `${((i.orders / totalOrders) * 100).toFixed(1)}%`
          : "0%",
      })),
    });
  } catch (err) {
    console.error("Error in getRestaurantTopItems:", err);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getRestaurantSalesByCategory = async (req, res) => {
  const { startDate, endDate } = req.query;
  const restaurantId = req.params.resturantId;

  try {
    const restaurantIdBigInt = BigInt(restaurantId);

    const dateFilter =
      startDate && endDate
        ? `WHERE o."resturantId" = ${restaurantIdBigInt} 
           AND DATE(o."createdAt") BETWEEN '${startDate}' AND '${endDate}'`
        : `WHERE o."resturantId" = ${restaurantIdBigInt}`;

    const rawCategoryData = await prisma.$queryRawUnsafe(`
      SELECT 
        c.id AS "categoryId",
        tcm.name AS "categoryName",
        COUNT(oi.id) AS "orders",
        COALESCE(SUM(CAST(oi."totalAmount" AS NUMERIC)), 0) AS "revenue"
      FROM "OrdersItem" oi
      JOIN "Orders" o ON o.id = oi."orderId"
      JOIN "RestaurantMenu" m ON m.id = oi."menuItemId"
      LEFT JOIN "RestaurantMainCategory" c ON c.id = m."categoryId"
      LEFT JOIN "ResturandCategoryMainTranslation" tcm 
        ON tcm."resturantcategoryMainId" = c.id 
        AND tcm."languageCode" = 'en'
      ${dateFilter}
      GROUP BY c.id, tcm.name
      ORDER BY "orders" DESC;
    `);

    const categoryData = rawCategoryData.map((row) => ({
      categoryId: Number(row.categoryId),
      categoryName: row.categoryName || "Unknown",
      orders: Number(row.orders || 0),
      revenue: Number(row.revenue || 0),
    }));

    const totalOrders = categoryData.reduce((sum, c) => sum + c.orders, 0);

    return responseHandler.success(res, {
      summary: {
        totalCategories: categoryData.length,
        topCategory: categoryData[0]?.categoryName || null,
        topCategoryShare: totalOrders
          ? `${((categoryData[0]?.orders / totalOrders) * 100).toFixed(1)}%`
          : "0%",
      },
      chart: categoryData.map((c) => ({
        name: c.categoryName,
        percentage: totalOrders
          ? ((c.orders / totalOrders) * 100).toFixed(1)
          : "0",
      })),
      performance: categoryData.map((c) => ({
        categoryName: c.categoryName,
        revenue: c.revenue.toFixed(2),
        percentage: totalOrders
          ? `${((c.orders / totalOrders) * 100).toFixed(1)}%`
          : "0%",
      })),
    });
  } catch (err) {
    console.error("Error in getRestaurantSalesByCategory:", err);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getRestaurantCustomerSegments = async (req, res) => {
  const { startDate, endDate } = req.query;
  const restaurantId = BigInt(req.params.resturantId);

  try {
    let newCustomers = 0;
    let returningCustomers = 0;

    const orderCounts = await prisma.orders.groupBy({
      by: ["userId"],
      where: {
        resturantId: restaurantId,
        ...(startDate &&
          endDate && {
            createdAt: { gte: new Date(startDate), lte: new Date(endDate) },
          }),
      },
      _count: {
        _all: true,
      },
    });

    for (const record of orderCounts) {
      if (record._count._all > 1) returningCustomers++;
      else newCustomers++;
    }

    const total = newCustomers + returningCustomers;
    const newPct = total ? ((newCustomers / total) * 100).toFixed(1) : 0;
    const returnPct = total
      ? ((returningCustomers / total) * 100).toFixed(1)
      : 0;

    return responseHandler.success(res, {
      segments: [
        {
          label: "New Customers",
          count: newCustomers,
          percentage: `${newPct}%`,
        },
        {
          label: "Returning Customers",
          count: returningCustomers,
          percentage: `${returnPct}%`,
        },
      ],
    });
  } catch (err) {
    console.error("Error in getRestaurantCustomerSegments:", err);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getAdminDashboardOverview = async (req, res) => {
  try {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const [
      totalRestaurants,
      totalOrders,
      todayOrders,
      completedOrders,
      totalStats,
      monthlyStats,
    ] = await Promise.all([
      prisma.resturant.count(),
      prisma.orders.count(),
      prisma.orders.count({
        where: { createdAt: { gte: startOfDay, lte: endOfDay } },
      }),
      prisma.orders.count({ where: { orderStatus: "completed" } }),
      prisma.$queryRawUnsafe(`
        SELECT 
          COALESCE(SUM(CAST("totalAmount" AS NUMERIC)), 0) AS "totalEarnings",
          COALESCE(SUM(CAST("adminTotal" AS NUMERIC)), 0) AS "totalCommission"
        FROM "OrderOtherPrice"
      `),
      prisma.$queryRawUnsafe(`
        SELECT 
          TO_CHAR("createdAt", 'Mon') AS month,
          COALESCE(SUM(CAST("totalAmount" AS NUMERIC)), 0) AS "totalEarnings"
        FROM "OrderOtherPrice"
        GROUP BY month
      `),
    ]);

    const totalEarningsVal = Number(totalStats?.[0]?.totalEarnings || 0);
    const totalCommissionVal = Number(totalStats?.[0]?.totalCommission || 0);

    const monthOrder = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];

    const monthlyEarnings = monthOrder.map((m) => {
      const stats = monthlyStats.find((s) => s.month === m);
      return {
        month: m,
        totalEarnings: parseFloat(Number(stats?.totalEarnings || 0).toFixed(2)),
      };
    });

    const totalEarnings = totalEarningsVal.toFixed(2);
    const totalCommission = totalCommissionVal.toFixed(2);

    return responseHandler.success(
      res,
      {
        totalRestaurants,
        totalOrders,
        todayOrders,
        completedOrders,
        totalEarnings,
        totalCommission,
        monthlyEarnings,
      },
      successCodes.DATA_FETCHED,
    );
  } catch (error) {
    console.error("❌ Error in getAdminDashboardOverview:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const markNotificationsAsRead = async (req, res) => {
  try {
    const { authId } = req.user;
    const { id: notificationId } = req.params;

    const restaurant = await prisma.resturant.findUnique({
      where: { authId: BigInt(authId) },
    });

    if (!restaurant) {
      return responseHandler.error(res, errorCodes.NO_RESTURANT_FOUND);
    }

    const whereConditions = {
      resturantId: restaurant.id,
      sendTo: "restaurant",
      isRead: false,
    };

    if (notificationId) {
      if (isNaN(Number(notificationId))) {
        return responseHandler.error(res, errorCodes.INVALID_INPUT);
      }
      whereConditions.id = BigInt(notificationId);
    }

    const updated = await prisma.notifications.updateMany({
      where: whereConditions,
      data: {
        isRead: true,
      },
    });

    return responseHandler.success(
      res,
      { updatedCount: updated.count },
      successCodes.NOTIFICATION_READ_SUCCESS,
    );
  } catch (error) {
    console.error("Error in markNotificationsAsRead:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getRestaurantNotificationCount = async (req, res) => {
  try {
    const { authId } = req.user;

    const restaurant = await prisma.resturant.findUnique({
      where: { authId: BigInt(authId) },
    });

    if (!restaurant) {
      return responseHandler.error(res, errorCodes.NO_RESTURANT_FOUND);
    }

    const unreadCount = await prisma.notifications.count({
      where: {
        resturantId: restaurant.id,
        sendTo: "restaurant",
        isRead: false,
      },
    });

    return responseHandler.success(
      res,
      { unreadCount },
      successCodes.DATA_FETCHED,
    );
  } catch (error) {
    console.error("Error in getRestaurantNotificationCount:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getRestaurantNotifications = async (req, res) => {
  try {
    const userLang = res.locals.lang || "en";
    const { page = 1, limit = 10 } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);
    const { authId } = req.user;

    // 1. Fetch restaurant details
    const restaurant = await prisma.resturant.findUnique({
      where: { authId: BigInt(authId) },
    });

    if (!restaurant) {
      return responseHandler.error(res, errorCodes.NO_RESTURANT_FOUND);
    }

    // 2. Fetch unread count
    const unreadCount = await prisma.notifications.count({
      where: {
        resturantId: restaurant.id,
        sendTo: "restaurant",
        isRead: false,
      },
    });

    // 3. Fetch notifications
    const notifications = await prisma.notifications.findMany({
      where: {
        resturantId: restaurant.id,
        sendTo: "restaurant",
      },
      skip,
      take,
      orderBy: {
        createdAt: "desc",
      },
    });

    // 4. Map and format notifications if necessary
    const formattedNotifications = notifications.map((notification) => ({
      ...notification,
      id: notification.id.toString(),
      resturantId: notification.resturantId
        ? notification.resturantId.toString()
        : null,
      orderId: notification.orderId ? notification.orderId.toString() : null,
    }));

    return responseHandler.success(
      res,
      {
        notifications: formattedNotifications,
        unreadCount,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
        },
      },
      successCodes.NOTIFICATIONS_FETCHED,
    );
  } catch (error) {
    console.error("Error in getRestaurantNotifications:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const acceptFoodOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    const userLang = res.locals.lang || "en"; // Ensure consistency with translation selections

    console.log("\n================ ACCEPT FOOD ORDER START ================");
    const driverId = req.user.id;
    const driverRole = req.user.role;

    if (driverRole !== "driver") {
      return responseHandler.error(
        res,
        errorCodes.UNAUTHORIZED,
        "Only drivers can accept orders",
      );
    }

    if (!orderId || !driverId) {
      return responseHandler.error(
        res,
        errorCodes.INVALID_INPUT,
        "Missing orderId or driver identification",
      );
    }

    const cleanOrderId = orderId.toString();
    const cleanDriverId = driverId.toString();
    const orderBigIntId = BigInt(cleanOrderId);
    const driverBigIntId = BigInt(cleanDriverId);

    /* ==========================================================
       1. REDIS DISTRIBUTED LOCK
    ========================================================== */
    const lockKey = `lock:food:order:${cleanOrderId}`;
    const lockTTL = 10;

    const lockAcquired = await redis.set(
      lockKey,
      cleanDriverId,
      "EX",
      lockTTL,
      "NX",
    );
    if (!lockAcquired) {
      return responseHandler.error(res, errorCodes.ORDER_ALREADY_ACCEPTED);
    }

    /* ==========================================================
       2. DATABASE ATOMIC UPDATE (WITH STATUS GUARD)
    ========================================================== */
    let updatedOrderStub;
    try {
      // Perform atomic update using a lean statement to minimize runtime locking overhead
      updatedOrderStub = await prisma.orders.update({
        where: { id: orderBigIntId },
        data: {
          orderStatus: "accepted",
          driverId: driverBigIntId,
        },
        include: {
          resturant: true,
          OrderPayment: true,
        },
      });
    } catch (dbError) {
      await redis.del(lockKey);
      if (
        dbError instanceof Prisma.PrismaClientKnownRequestError &&
        dbError.code === "P2025"
      ) {
        return responseHandler.error(res, errorCodes.ORDER_ALREADY_ACCEPTED);
      }
      throw dbError;
    }

    /* ==========================================================
       3. FETCH ACCURATE & IDENTICAL DATA FORMAT
    ========================================================== */
    // Fetch the detailed version formatted precisely like getActiveOrder
    const formattedOrderDetails = await getFormattedOrderDetail(
      cleanOrderId,
      userLang,
    );

    /* ==========================================================
       4. REDIS STATE UPDATE & LOCK CLEARANCE
    ========================================================== */
    await redis.set(`food:${cleanOrderId}:status`, "accepted");
    await redis.hset(`driver:${cleanDriverId}`, "status", "busy");
    await redis.del(`driver:locked:${cleanDriverId}`);
    await redis.del(lockKey);

    /* ==========================================================
       5. REAL-TIME EVENT EMIT (SOCKET.IO)
    ========================================================== */
    if (cleanOrderId && formattedOrderDetails) {
      // Emitting the exact structure mapped out in Step 1
      io.to(cleanOrderId).emit("order:detail", {
        orderDetail: formattedOrderDetails,
      });
      console.log("✅ Custom-mapped socket event emitted");
    }

    /* ==========================================================
       6. USER DISPATCH PUSH NOTIFICATION
    ========================================================== */
    const clientProfileId = formattedOrderDetails?.userId;

    if (clientProfileId) {
      const clientFcmToken = await getFcmToken(clientProfileId.toString());
      if (clientFcmToken) {
        sendFoodOrderUpdatesPushNotification(clientFcmToken, userLang, {
          orderId: cleanOrderId,
          restaurantName: updatedOrderStub.resturant?.name || "The Restaurant",
          status: "accepted",
          totalAmount: Number(
            updatedOrderStub.OrderPayment?.finalAmount || 0,
          ).toFixed(2),
        })
          .then(() =>
            console.log(
              "✅ Push notification dispatched to customer successfully.",
            ),
          )
          .catch((err) => console.error("❌ Push notification failed:", err));
      } else {
        console.warn(
          `⚠️ No active FCM token found for Customer Profile ID: ${clientProfileId}`,
        );
      }
    } else {
      console.warn(
        "⚠️ Could not dispatch FCM push notification: Customer Profile ID is missing from order details.",
      );
    }

    return responseHandler.success(
      res,
      { order: formattedOrderDetails },
      successCodes.ORDER_UPDATED,
    );
  } catch (error) {
    console.error("❌ UNHANDLED CRASH IN acceptFoodOrder:", error.message);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

// const acceptFoodOrder = async (req, res) => {
//   try {
//     const { orderId } = req.params;

//     console.log("\n================ ACCEPT FOOD ORDER START ================");
//     console.log("Request Params:", req.params);
//     console.log("Authenticated User:", req.user);

//     const driverId = req.user.id;
//     const driverRole = req.user.role;

//     console.log("Driver ID:", driverId);
//     console.log("Driver Role:", driverRole);

//     if (driverRole !== "driver") {
//       console.log(
//         "❌ Unauthorized role attempted order acceptance:",
//         driverRole,
//       );
//       return responseHandler.error(
//         res,
//         errorCodes.UNAUTHORIZED,
//         "Only drivers can accept orders",
//       );
//     }

//     if (!orderId || !driverId) {
//       console.log("❌ Missing orderId or driverId", { orderId, driverId });
//       return responseHandler.error(
//         res,
//         errorCodes.INVALID_INPUT,
//         "Missing orderId or driver identification",
//       );
//     }

//     const cleanOrderId = orderId.toString();
//     const cleanDriverId = driverId.toString();

//     const orderBigIntId = BigInt(cleanOrderId);
//     const driverBigIntId = BigInt(cleanDriverId);

//     console.log("Clean Order ID:", cleanOrderId);
//     console.log("Clean Driver ID:", cleanDriverId);

//     /* ==========================================================
//        1. REDIS分布式锁 (CONCURRENCY SHIELD)
//     ========================================================== */
//     const lockKey = `lock:food:order:${cleanOrderId}`;
//     const lockTTL = 10;

//     console.log("Attempting Redis Lock...");
//     const lockAcquired = await redis.set(
//       lockKey,
//       cleanDriverId,
//       "EX",
//       lockTTL,
//       "NX",
//     );

//     console.log("Redis Lock Result:", lockAcquired);

//     if (!lockAcquired) {
//       console.log(
//         `❌ Lock acquisition failed. Order ${cleanOrderId} already being processed.`,
//       );
//       return responseHandler.error(res, errorCodes.ORDER_ALREADY_ACCEPTED);
//     }

//     console.log("✅ Redis lock acquired successfully");

//     /* ==========================================================
//        2. DATABASE ATOMIC UPDATE (WITH STATUS GUARD)
//     ========================================================== */
//     let targetOrderData;

//     try {
//       console.log("Updating order in database with status guard...");

//       // CRITICAL FIX: Ensure the driver can only update the order if it is still 'pending'
//       targetOrderData = await prisma.orders.update({
//         where: {
//           id: orderBigIntId,
//         },
//         data: {
//           orderStatus: "accepted",
//           driverId: driverBigIntId,
//           // CRITICAL FIX: Removed 'acceptedAt' since it is missing from your schema
//         },
//         include: {
//           orderOtherPrice: true,
//           resturant: true,
//           OrderPayment: true,
//         },
//       });

//       console.log("✅ Database update successful");
//     } catch (dbError) {
//       console.log("❌ Database update failed. Removing processing lock...");
//       await redis.del(lockKey);

//       // P2025 captures records missing or records that fail our 'orderStatus: pending' condition
//       if (
//         dbError instanceof Prisma.PrismaClientKnownRequestError &&
//         dbError.code === "P2025"
//       ) {
//         console.log(
//           `⚠️ DB Guard Triggered: Order ${cleanOrderId} is not pending or does not exist`,
//         );
//         return responseHandler.error(res, errorCodes.ORDER_ALREADY_ACCEPTED);
//       }

//       throw dbError;
//     }

//     /* ==========================================================
//        3. REDIS STATE UPDATE & STATE CLEARANCE
//     ========================================================== */
//     console.log("Updating Redis order status states...");
//     await redis.set(`food:${cleanOrderId}:status`, "accepted");
//     await redis.hset(`driver:${cleanDriverId}`, "status", "busy");
//     await redis.del(`driver:locked:${cleanDriverId}`);

//     // Clear the active route processing execution lock safely
//     await redis.del(lockKey);
//     console.log("✅ Redis execution locks completely cleared");

//     /* ==========================================================
//        4. REAL-TIME EVENT EMIT (SOCKET.IO)
//     ========================================================== */
//     console.log("Preparing socket event serialization...");
//     const serializedOrder = JSON.parse(
//       JSON.stringify(targetOrderData, (key, value) =>
//         typeof value === "bigint" ? value.toString() : value,
//       ),
//     );

//     if (cleanOrderId) {
//       io.to(cleanOrderId).emit("order:detail", {
//         orderDetail: serializedOrder,
//       });
//       console.log("✅ Socket event emitted");
//     }

//     /* ==========================================================
//        5. USER DISPATCH PUSH NOTIFICATION
//     ========================================================== */
//     const clientProfileId = targetOrderData.userId;
//     if (clientProfileId) {
//       const clientFcmToken = await getFcmToken(clientProfileId.toString());
//       if (clientFcmToken) {
//         console.log("Sending dispatch update push notification...");
//         sendFoodOrderUpdatesPushNotification(clientFcmToken, "en", {
//           orderId: cleanOrderId,
//           restaurantName: targetOrderData.resturant?.name || "The Restaurant",
//           status: "accepted",
//           totalAmount: Number(
//             targetOrderData.OrderPayment?.finalAmount || 0,
//           ).toFixed(2),
//         })
//           .then(() => console.log("✅ Push notification sent"))
//           .catch((err) => console.error("❌ Push notification failed:", err));
//       }
//     }

//     console.log("================================================");
//     console.log(`✅ ACCEPT FOOD ORDER COMPLETED SUCCESSFULLY`);
//     console.log("================================================\n");

//     return responseHandler.success(
//       res,
//       { order: serializedOrder },
//       successCodes.ORDER_UPDATED,
//     );
//   } catch (error) {
//     console.error("❌ UNHANDLED CRASH IN acceptFoodOrder");
//     console.error("Message:", error.message);
//     return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
//   }
// };

// Function to fetch and format a single order's full details
const getFormattedOrderDetail = async (orderId, userLang = "en") => {
  const orderBigIntId = BigInt(orderId.toString());

  const order = await prisma.orders.findUnique({
    where: { id: orderBigIntId },
    include: {
      items: {
        include: {
          selectedVariants: {
            include: { menuVariant: true },
          },
          menu: {
            include: {
              translations: {
                where: { languageCode: userLang },
                select: { name: true, description: true },
              },
            },
          },
        },
      },
      OrderPayment: true,
      resturant: {
        select: {
          id: true,
          name: true,
          lat: true,
          long: true,
          location: true,
          files: { select: { id: true, media: true } },
        },
      },
      Profiles_Orders_userIdToProfiles: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          language: true,
          auth: { select: { countryCode: true, phoneNumber: true } },
        },
      },
      Profiles_Orders_driverIdToProfiles: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          auth: { select: { countryCode: true, phoneNumber: true } },
        },
      },
    },
  });

  if (!order) return null;

  // Extract common restaurant data and files
  const {
    resturant,
    Profiles_Orders_userIdToProfiles,
    Profiles_Orders_driverIdToProfiles,
  } = order;
  const { files, ...resturantData } = resturant || {};
  const formattedMedia = files
    ? files.map((file) => ({ id: file.id.toString(), url: file.media }))
    : [];

  // Return the identical object mapping from getActiveOrder
  return {
    id: order.id.toString(),
    userId: order.userId.toString(),
    resturantId: order.resturantId.toString(),
    driverId: order.driverId ? order.driverId.toString() : null,
    orderStatus: order.orderStatus,
    paymentMethod: order.paymentMethod,
    addressId: order.addressId ? order.addressId.toString() : null,
    address: order.address,
    latitude: order.latitude,
    longitude: order.longitude,
    distance: order.distance,
    cancelReason: order.cancelReason,
    paidAt: order.paidAt,
    tranRef: order.tranRef,
    cancelledAt: order.cancelledAt,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    savedAddressesId: order.savedAddressesId
      ? order.savedAddressesId.toString()
      : null,

    items: (order.items || []).map((item) => {
      const translation = item.menu?.translations?.[0];
      const formattedVariants = (item.selectedVariants || []).map((v) => ({
        id: v.id ? v.id.toString() : undefined,
        orderItemId: v.orderItemId ? v.orderItemId.toString() : undefined,
        variantId: v.variantId ? v.variantId.toString() : undefined,
        details: v.menuVariant
          ? {
              id: v.menuVariant.id.toString(),
              menuAttrId: v.menuVariant.menuAttrId
                ? v.menuVariant.menuAttrId.toString()
                : null,
              nameEn: v.menuVariant.nameEn,
              nameAr: v.menuVariant.nameAr,
              price: v.menuVariant.price,
              finalPrice: v.menuVariant.finalPrice,
              createdAt: v.menuVariant.createdAt,
              updatedAt: v.menuVariant.updatedAt,
            }
          : null,
      }));

      return {
        id: item.id.toString(),
        orderId: item.orderId.toString(),
        menuItemId: item.menuItemId.toString(),
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalAmount: item.totalAmount,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        selectedVariants: formattedVariants,
        menu: item.menu
          ? {
              id: item.menu.id.toString(),
              createdAt: item.menu.createdAt,
              media: item.menu.media,
              price: item.menu.price,
              finalPrice: item.menu.finalPrice,
              isAvailable: item.menu.isAvailable,
              type: item.menu.type,
              updatedAt: item.menu.updatedAt,
              resturantId: item.menu.resturantId
                ? item.menu.resturantId.toString()
                : null,
              categoryId: item.menu.categoryId
                ? item.menu.categoryId.toString()
                : null,
              subCategoryId: item.menu.subCategoryId
                ? item.menu.subCategoryId.toString()
                : null,
              isMenuCustomized: item.menu.isMenuCustomized,
              name: translation ? translation.name : "N/A",
              description: translation ? translation.description : "",
            }
          : null,
        mediaFile: formattedMedia,
      };
    }),

    OrderPayment: order.OrderPayment
      ? {
          id: order.OrderPayment.id.toString(),
          orderId: order.OrderPayment.orderId.toString(),
          restaurantId: order.OrderPayment.restaurantId.toString(),
          transactionId: order.OrderPayment.transactionId,
          refundTransactionId: order.OrderPayment.refundTransactionId,
          baseDelivery: order.OrderPayment.baseDelivery,
          delivery: order.OrderPayment.delivery,
          itemsTotalWithVat: order.OrderPayment.itemsTotalWithVat,
          itemsTotalWithoutVat: order.OrderPayment.itemsTotalWithoutVat,
          finalAmount: order.OrderPayment.finalAmount,
          totalAmount: order.OrderPayment.totalAmount,
          vatTotal: order.OrderPayment.vatTotal,
          commissionScale: order.OrderPayment.commissionScale,
          adminFees: order.OrderPayment.adminFees,
          adminEarning: order.OrderPayment.adminEarning,
          captainEarning: order.OrderPayment.captainEarning,
          discountAmount: order.OrderPayment.discountAmount,
          couponCode: order.OrderPayment.couponCode,
          deliveryCharge: order.OrderPayment.deliveryCharge,
          paymentMethod: order.OrderPayment.paymentMethod,
          paymentStatus: order.OrderPayment.paymentStatus,
          refundAmount: order.OrderPayment.refundAmount,
          refundedAt: order.OrderPayment.refundedAt,
          createdAt: order.OrderPayment.createdAt,
          updatedAt: order.OrderPayment.updatedAt,
        }
      : null,

    resturant: resturantData
      ? {
          id: resturantData.id.toString(),
          name: resturantData.name,
          location: resturantData.location,
          latitude: resturantData.lat,
          longitude: resturantData.long,
          mediaFile: formattedMedia,
        }
      : null,

    user: Profiles_Orders_userIdToProfiles
      ? {
          id: Profiles_Orders_userIdToProfiles.id.toString(),
          firstName: Profiles_Orders_userIdToProfiles.firstName,
          lastName: Profiles_Orders_userIdToProfiles.lastName,
          language: Profiles_Orders_userIdToProfiles.language,
          phoneNumber:
            Profiles_Orders_userIdToProfiles.auth?.phoneNumber || null,
          countryCode:
            Profiles_Orders_userIdToProfiles.auth?.countryCode || null,
        }
      : null,

    driver: Profiles_Orders_driverIdToProfiles
      ? {
          id: Profiles_Orders_driverIdToProfiles.id.toString(),
          firstName: Profiles_Orders_driverIdToProfiles.firstName,
          lastName: Profiles_Orders_driverIdToProfiles.lastName,
          phoneNumber:
            Profiles_Orders_driverIdToProfiles.auth?.phoneNumber || null,
          countryCode:
            Profiles_Orders_driverIdToProfiles.auth?.countryCode || null,
        }
      : null,
  };
};

// Helper notification function wrapper
// Update this helper at the bottom of your driver controller file
// async function sendPushNotification(fcmToken, payload) {
//   try {
//     return await admin.messaging().send({
//       token: fcmToken,
//       notification: { title: payload.title, body: payload.body },
//       data: { type: payload.type, orderId: String(payload.orderId) },
//       android: { priority: "high" }
//     });
//   } catch (fcmError) {
//     // This catches network drops/ETIMEDOUT cleanly without stopping your node process
//     console.error(`⚠️ [FCM CONNECTION TIMEOUT/FAILURE]: ${fcmError.message}`);
//     return null;
//   }
// }

const calculateOrderFinance = (itemsTotalWithVat, itemsTotalWithoutVat) => {
  console.log("\n=======================================================");
  console.log("📊 [DROOBNA FINANCE ENGINE] Starting Calculation Flow");
  console.log(`👉 Inputs -> Items Total (VAT Incl.): ${itemsTotalWithVat} SAR`);
  console.log("=======================================================");

  // 1. Determine Base Delivery Bracket Fee dynamically based on product value
  let baseDeliveryFee = 0;
  if (itemsTotalWithVat < 40) {
    baseDeliveryFee = 8; //
  } else if (itemsTotalWithVat >= 40 && itemsTotalWithVat <= 59) {
    baseDeliveryFee = 7; //
  } else {
    baseDeliveryFee = 6; //
  }

  // 2. Apply 15% VAT on delivery and enforce the mandatory Round Up (Ceil) rule
  const rawDeliveryWithVat = baseDeliveryFee * 1.15;
  const finalRoundedDeliveryFee = Math.ceil(rawDeliveryWithVat); //

  // 3. Final Grand Total paid by the customer
  const finalBillAmount = itemsTotalWithVat + finalRoundedDeliveryFee;

  // 4. Reverse calculate 15% VAT to extract the items' net value before tax
  const netValueBeforeVat = itemsTotalWithVat / 1.15; //

  // 5. Determine the Sliding Commission scale based on total value
  let commissionRate = 0.15; // Default bracket for >= 60 SAR
  if (itemsTotalWithVat < 40) {
    commissionRate = 0.2; //
  } else if (itemsTotalWithVat >= 40 && itemsTotalWithVat <= 59) {
    commissionRate = 0.18; //
  }

  // 6. Calculate platform operational deductions (Admin Fees deducted from Merchant)
  const calculatedCommission = netValueBeforeVat * commissionRate;
  const fixedFee = 3.0; //
  const vatOnDeductions = (calculatedCommission + fixedFee) * 0.15; //
  const totalDeductionAmount =
    calculatedCommission + fixedFee + vatOnDeductions;

  // 7. Driver Earnings & DROOBNA Admin Profits
  const captainEarning = 15.0; // Fixed driver fee

  // Net profit calculation according to settlement file: (Commission + Fixed fee + Delivery fee) − Captain payout
  const platformRevenueTotal =
    calculatedCommission + fixedFee + vatOnDeductions + finalRoundedDeliveryFee;
  const adminEarning = platformRevenueTotal - captainEarning; //

  // 8. Calculate net payout for the Restaurant Merchant
  const restaurantEarnings = Math.max(
    0,
    itemsTotalWithVat - totalDeductionAmount,
  );

  // 9. Total systemic VAT collected (Product VAT component + platform deduction VAT)
  const productVatComponent = itemsTotalWithVat - netValueBeforeVat;
  const totalVatCollected = productVatComponent + vatOnDeductions;

  console.log("✅ Platform Ledger Output Metrics:");
  console.log(`   - Base Delivery: ${baseDeliveryFee} SAR`);
  console.log(
    `   - Final Delivery (with VAT & Rounded): ${finalRoundedDeliveryFee} SAR`,
  );
  console.log(`   - Customer Final Bill: ${finalBillAmount} SAR`);
  console.log(
    `   - Admin Payout Cut (from Restaurant): ${totalDeductionAmount.toFixed(2)} SAR`,
  );
  console.log(
    `   - Captain Fixed Settlement allocation: ${captainEarning.toFixed(2)} SAR`,
  );
  console.log(
    `   - DROOBNA Clean Admin Net Profit: ${adminEarning.toFixed(2)} SAR`,
  );

  console.log(
    `   - DROOBNA Clean netValueBeforeVat: ${netValueBeforeVat.toFixed(2)} SAR`,
  );
  console.log("=======================================================\n");

  return {
    baseDelivery: baseDeliveryFee,
    netValueBeforeVat: parseFloat(itemsTotalWithoutVat.toFixed(2)),
    delivery: finalRoundedDeliveryFee, // with vat
    amount: parseFloat(itemsTotalWithVat.toFixed(2)),
    finalAmount: parseFloat(finalBillAmount.toFixed(2)), // with vat
    commissionScale: commissionRate,
    adminFees: parseFloat(totalDeductionAmount.toFixed(2)),
    adminEarning: parseFloat(adminEarning.toFixed(2)), // Net platform profit
    captainEarning: captainEarning, //
    totalAmount: parseFloat(itemsTotalWithVat.toFixed(2)),
    vatTotal: parseFloat(totalVatCollected.toFixed(2)),
    restaurantEarnings: parseFloat(restaurantEarnings.toFixed(2)),
  };
};

const handleOrderCardPayment = async (data) => {
  // 1. Force the incoming ID to be treated purely as a clean string immediately
  const { orderId, tran_status, transactionId, userId } = data;
  const roomName = orderId.toString();

  const order = await prisma.orders.findUnique({
    where: {
      id: BigInt(roomName), // Prisma converts the string cleanly into a BigInt
    },
    include: {
      OrderPayment: true,
    },
  });

  if (!order) {
    throw new CustomError(400, errorCodes.ORDER_NOT_FOUND);
  }

  if (!order.OrderPayment) {
    throw new CustomError(400, errorCodes.ORDER_PAYMENT_NOT_FOUND);
  }

  if (order.OrderPayment.paymentStatus === "paid") {
    return "ok";
  }

  const isSuccess = tran_status === "A" || tran_status === "paid";

  // 2. Perform Database updates
  const result = await prisma.$transaction(async (tx) => {
    if (isSuccess) {
      await tx.OrderPayment.update({
        where: { orderId: BigInt(roomName) },
        data: {
          paymentStatus: "paid",
          paymentMethod: "card",
          transactionId,
        },
      });

      const updatedOrder = await tx.orders.update({
        where: { id: BigInt(roomName) },
        data: {
          paymentMethod: "card",
          paidAt: new Date(),
          orderStatus: "pending",
        },
        include: { OrderPayment: true },
      });

      return { success: true, data: updatedOrder };
    } else {
      await tx.OrderPayment.update({
        where: { orderId: BigInt(roomName) },
        data: {
          paymentStatus: "failed",
          paymentMethod: "card",
          transactionId,
        },
      });

      return { success: false };
    }
  });

  // 3. Emit using the exact, uncorrupted string room name
  if (result.success) {
    console.log(`========== EMITTING TO FLUTTER ROOM: ${roomName} ==========`);

    io.to(roomName).emit("order:payment:success", {
      orderId: roomName,
      paymentStatus: "paid",
      paymentMethod: "card",
      finalAmount: Number(order.OrderPayment.finalAmount),
    });

    return result.data;
  } else {
    console.log(
      `========== EMITTING FAILURE TO FLUTTER ROOM: ${roomName} ==========`,
    );

    io.to(roomName).emit("order:payment:failed", {
      orderId: roomName,
      paymentStatus: "failed",
    });

    return "ok";
  }
};
const getOrderDetailById = async (req, res) => {
  try {
    const { id: userId, role } = req.user;
    const orderId = BigInt(req.params.id);

    const order = await prisma.orders.findFirst({
      where: {
        id: orderId,
        ...(role === "user" && { userId: BigInt(userId) }),
        ...(role === "driver" && { driverId: BigInt(userId) }),
      },
      include: {
        items: {
          include: {
            selectedVariants: {
              include: {
                menuVariant: true,
              },
            },
            menu: {
              include: {
                translations: true,
                category: {
                  include: {
                    translations: true,
                  },
                },
                subCategory: {
                  include: {
                    translations: true,
                  },
                },
              },
            },
          },
        },
        OrderPayment: true,
        resturant: {
          include: {
            files: {
              select: {
                id: true,
                media: true,
              },
            },
            auth: {
              select: {
                id: true,
                email: true,
                phoneNumber: true,
                countryCode: true,
                profile: {
                  select: {
                    firstName: true,
                    lastName: true,
                    roleName: true,
                    profileImg: true,
                  },
                },
              },
            },
            ResturantReview: {
              select: {
                rating: true,
              },
            },
          },
        },
        // Fetch Customer Data
        Profiles_Orders_userIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            language: true,
            auth: {
              select: {
                countryCode: true,
                phoneNumber: true,
              },
            },
          },
        },
        // Fetch Driver Data
        Profiles_Orders_driverIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            auth: {
              select: {
                countryCode: true,
                phoneNumber: true,
              },
            },
          },
        },
      },
    });

    if (!order) {
      return responseHandler.error(res, {
        statusCode: 404,
        message: "Order not found",
      });
    }

    // Extract database relation profiles
    const {
      Profiles_Orders_userIdToProfiles: customerProfile,
      Profiles_Orders_driverIdToProfiles: driverProfile,
      ...rawOrderData
    } = order;

    // Structure a clean customer payload
    const customer = customerProfile
      ? {
          id: customerProfile.id.toString(),
          firstName: customerProfile.firstName,
          lastName: customerProfile.lastName,
          language: customerProfile.language,
          countryCode: customerProfile.auth?.countryCode || null,
          phoneNumber: customerProfile.auth?.phoneNumber || null,
        }
      : null;

    // Structure a clean driver payload
    const driver = driverProfile
      ? {
          id: driverProfile.id.toString(),
          firstName: driverProfile.firstName,
          lastName: driverProfile.lastName,
          countryCode: driverProfile.auth?.countryCode || null,
          phoneNumber: driverProfile.auth?.phoneNumber || null,
        }
      : null;

    // Transform items and map menuVariant to detail
    const transformedOrder = {
      ...rawOrderData,
      customer, // Clean response injection
      driver, // Clean response injection
      items: rawOrderData.items.map((item) => ({
        ...item,
        selectedVariants: item.selectedVariants.map(
          ({ menuVariant, ...variant }) => ({
            ...variant,
            detail: menuVariant,
          }),
        ),
      })),
    };

    // Safely transform BigInt parameters into standard strings for JSON output
    const serializedOrder = JSON.parse(
      JSON.stringify(transformedOrder, (_, value) =>
        typeof value === "bigint" ? value.toString() : value,
      ),
    );

    return responseHandler.success(res, {
      message: "Order details fetched successfully",
      data: serializedOrder,
    });
  } catch (error) {
    console.error("Get Order Detail Error:", error);

    return responseHandler.error(res, {
      statusCode: 500,
      message: error.message || "Internal server error",
    });
  }
};

// const cancelRequestedOrder = async (req, res) => {
//   try {
//     const { id: userId } = req.user;
//     const { cancelReason } = req.body;
//     const orderId = BigInt(req.params.id);

//     const now = utcTime();

//     const order = await prisma.orders.findFirst({
//       where: {
//         id: orderId,
//         userId: BigInt(userId),
//       },
//       include: {
//         OrderPayment: true,
//       },
//     });

//     if (!order) {
//       return responseHandler.error(res, {
//         message: "Order not found",
//       });
//     }

//     if (order.orderStatus === "cancelled") {
//       return responseHandler.error(res, {
//         message: "Order already cancelled",
//       });
//     }

//     const allowedStatuses = ["pending", "accepted"];

//     if (!allowedStatuses.includes(order.orderStatus)) {
//       return responseHandler.error(res, {
//         message: `Order cannot be cancelled when status is ${order.orderStatus}`,
//       });
//     }

//     await prisma.$transaction(async (tx) => {
//       const payment = order.OrderPayment;

//       if (!payment) {
//         throw new Error("ORDER_PAYMENT_NOT_FOUND");
//       }

//       if (payment.paymentStatus === "refunded") {
//         throw new Error("ORDER_ALREADY_REFUNDED");
//       }

//       if (payment.paymentStatus !== "paid") {
//         throw new Error("ORDER_NOT_PAID");
//       }

//       const wallet = await tx.wallets.findUnique({
//         where: {
//           userId: BigInt(userId),
//         },
//       });

//       if (!wallet) {
//         throw new Error("WALLET_NOT_FOUND");
//       }

//       const paymentMethod = payment.paymentMethod;

//       const refundAmount = Number(payment.finalAmount);

//       if (paymentMethod === "wallet") {
//         // Refund customer wallet
//         await tx.wallets.update({
//           where: {
//             userId: BigInt(userId),
//           },
//           data: {
//             balance: {
//               increment: refundAmount,
//             },
//             totalInflow: {
//               increment: refundAmount,
//             },
//             WalletTransactions: {
//               create: {
//                 orderId: order.id,
//                 amount: refundAmount,
//                 transactionType: "credit",
//                 source: "order_refund",
//                 serviceType: "FOOD",
//                 status: "completed",
//               },
//             },
//           },
//         });
//       } else if (paymentMethod === "card") {
//         // Call PayTabs Refund API
//         const refundResponse = await paytabsRefund({
//           transactionId: payment.transactionId,
//           amount: refundAmount,
//         });

//         if (!refundResponse.success) {
//           throw new Error("PAYTAB_REFUND_FAILED");
//         }
//       }

//       // Mark payment refunded
//       await tx.OrderPayment.update({
//         where: {
//           orderId: order.id,
//         },
//         data: {
//           paymentStatus: "refunded",
//           refundAmount: refundAmount,
//           refundedAt: now,
//         },
//       });

//       // Cancel order
//       await tx.orders.update({
//         where: {
//           id: order.id,
//         },
//         data: {
//           orderStatus: "canceled",
//           cancelReason,
//           cancelledAt: now,
//         },
//       });
//     });

//     return responseHandler.success(res, {
//       message: "Order cancelled and amount refunded successfully",
//     });
//   } catch (error) {
//     console.error("CANCEL_ORDER_ERROR:", error);

//     return responseHandler.error(res, {
//       message: error.message,
//     });
//   }
// };

const cancelRequestedOrder = async (req, res) => {
  try {
    const { id: userId } = req.user;
    const { cancelReason } = req.body;
    const orderId = BigInt(req.params.id);

    const now = utcTime();

    const order = await prisma.orders.findFirst({
      where: {
        id: orderId,
        userId: BigInt(userId),
      },
      include: {
        OrderPayment: true,
      },
    });

    if (!order) {
      return responseHandler.error(res, {
        message: "Order not found",
      });
    }

    if (order.orderStatus === "cancelled" || order.orderStatus === "canceled") {
      return responseHandler.error(res, {
        message: "Order already cancelled",
      });
    }

    const allowedStatuses = ["pending", "accepted"];

    if (!allowedStatuses.includes(order.orderStatus)) {
      return responseHandler.error(res, {
        message: `Order cannot be cancelled when status is ${order.orderStatus}`,
      });
    }

    const payment = order.OrderPayment;

    if (!payment) {
      return responseHandler.error(res, {
        message: "Order payment not found",
      });
    }

    if (payment.paymentStatus === "refunded") {
      return responseHandler.error(res, {
        message: "Order already refunded",
      });
    }

    // Cash orders may not be paid yet
    if (payment.paymentMethod !== "cash" && payment.paymentStatus !== "paid") {
      return responseHandler.error(res, {
        message: "Order is not paid",
      });
    }

    const paymentMethod = payment.paymentMethod;
    const refundAmount = Number(payment.finalAmount || 0);

    let refundResponse = null;

    /**
     * ==========================
     * CARD REFUND (Before DB Transaction)
     * ==========================
     */
    if (paymentMethod === "card") {
      if (!payment.transactionId) {
        return responseHandler.error(res, {
          message: "Transaction ID not found",
        });
      }

      refundResponse = await paytabsRefund({
        transactionId: payment.transactionId,
        amount: refundAmount,
      });

      console.log("PayTabs Refund Response:", refundResponse);

      if (
        !refundResponse ||
        !refundResponse.success ||
        refundResponse?.payment_result?.response_status !== "A"
      ) {
        return responseHandler.error(res, {
          message:
            refundResponse?.payment_result?.response_message ||
            "PayTabs refund failed",
        });
      }
    }

    /**
     * ==========================
     * DATABASE TRANSACTION
     * ==========================
     */
    await prisma.$transaction(async (tx) => {
      /**
       * WALLET REFUND
       */
      if (paymentMethod === "wallet") {
        const wallet = await tx.wallets.findUnique({
          where: {
            userId: BigInt(userId),
          },
        });

        if (!wallet) {
          throw new Error("WALLET_NOT_FOUND");
        }

        await tx.wallets.update({
          where: {
            userId: BigInt(userId),
          },
          data: {
            balance: {
              increment: refundAmount,
            },
            totalInflow: {
              increment: refundAmount,
            },
            WalletTransactions: {
              create: {
                orderId: order.id,
                amount: refundAmount,
                transactionType: "credit",
                source: "order_refund",
                serviceType: "FOOD",
                status: "completed",
              },
            },
          },
        });

        await tx.OrderPayment.update({
          where: {
            orderId: order.id,
          },
          data: {
            paymentStatus: "refunded",
            refundAmount,
            refundedAt: now,
          },
        });
      } else if (paymentMethod === "card") {
        /**
         * CARD PAYMENT REFUND
         */
        await tx.OrderPayment.update({
          where: {
            orderId: order.id,
          },
          data: {
            paymentStatus: "refunded",
            refundAmount,
            refundedAt: now,

            // Remove this field if it doesn't exist in schema
            refundTransactionId: refundResponse?.tran_ref || null,
          },
        });
      } else if (paymentMethod === "cash") {
        /**
         * CASH PAYMENT
         * No refund required
         */
        await tx.OrderPayment.update({
          where: {
            orderId: order.id,
          },
          data: {
            paymentStatus: "cancelled",
          },
        });
      }

      /**
       * CANCEL ORDER
       */
      await tx.orders.update({
        where: {
          id: order.id,
        },
        data: {
          orderStatus: "canceled",
          cancelReason: cancelReason || null,
          cancelledAt: now,
        },
      });
    });

    return responseHandler.success(res, {
      message:
        paymentMethod === "cash"
          ? "Order cancelled successfully"
          : "Order cancelled and refunded successfully",
      data: {
        orderId: order.id.toString(),
        paymentMethod,
        refundAmount: paymentMethod === "cash" ? 0 : refundAmount,
        cancelledAt: now,
      },
    });
  } catch (error) {
    console.error("CANCEL_ORDER_ERROR:", error);

    return responseHandler.error(res, {
      message: error.message || "Failed to cancel order",
    });
  }
};

const paytabsRefund = async ({ transactionId, amount }) => {
  try {
    const now = utcTime();
    console.log("amount_amount", amount);
    const response = await axios.post(
      `${process.env.PAYTABS_BASE_URL}/payment/request`,
      {
        profile_id: Number(process.env.PAYTABS_PROFILE_ID),
        tran_type: "refund",
        tran_class: "ecom",
        tran_ref: transactionId,
        cart_id: `refund_${now}`,
        cart_currency: "SAR",
        cart_amount: amount,
        cart_description: "Order Refund",
      },
      {
        headers: {
          Authorization: process.env.PAYTABS_SERVER_KEY,
          "Content-Type": "application/json",
        },
      },
    );

    return {
      success: response.data?.payment_result?.response_status === "A",
      ...response.data,
    };
  } catch (error) {
    console.error(
      "PayTabs Refund Error:",
      error.response?.data || error.message,
    );

    return {
      success: false,
      payment_result: {
        response_message:
          error.response?.data?.payment_result?.response_message ||
          error.message,
      },
    };
  }
};

const modifyOrderApi = async (req, res) => {
  console.log("=== editOrderApi function called ===");
  try {
    // 1. Authentication & Payload Validation Guardrails
    const { id: userId, role } = req.user;
    const { orderId, items } = req.body;

    if (role !== "user") {
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    if (!orderId || !Array.isArray(items) || items.length === 0) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    // 2. Fetch Base Order & Status State Verification
    const order = await prisma.orders.findFirst({
      where: {
        id: BigInt(orderId),
        userId: BigInt(userId),
      },
      include: {
        OrderPayment: true,
        orderOtherPrice: true,
      },
    });

    if (!order) {
      return responseHandler.error(res, errorCodes.ORDER_NOT_FOUND);
    }

    if (!order.OrderPayment) {
      return responseHandler.error(res, errorCodes.ORDER_PAYMENT_NOT_FOUND);
    }

    if (order.OrderPayment.paymentStatus !== "paid") {
      return responseHandler.error(res, errorCodes.ORDER_NOT_YET_PAID);
    }

    // 3. Extract Restaurant Calculation Settings
    const calc = await prisma.resturantCalculationsData.findMany();
    if (!calc?.length) {
      return responseHandler.error(
        res,
        errorCodes.NOT_FOUND,
        "Pricing policies not found",
      );
    }
    const policy = calc[0];
    const vatPercentage = parseFloat(policy.vatPercentage) || 15;

    // 4. Compute Raw Totals from newly updated items array
    const productTotalWithVat = items.reduce(
      (sum, item) => sum + parseFloat(item.unitPrice) * parseInt(item.quantity),
      0,
    );
    const productTotalWithoutVat = items.reduce(
      (sum, item) =>
        sum + parseFloat(item.withoutVatPrice) * parseInt(item.quantity),
      0,
    );

    // 5. Execute your Central Finance Engine
    const finance = calculateOrderFinance(
      productTotalWithVat,
      productTotalWithoutVat,
    );

    // Recompute legacy mirror pricing formats
    let baseDeliveryFee =
      productTotalWithVat < 40 ? 8 : productTotalWithVat <= 59 ? 7 : 6;
    const deliveryFeeVAT = (baseDeliveryFee * vatPercentage) / 100;
    const totalDeliveryFee = Math.ceil(baseDeliveryFee + deliveryFeeVAT);

    const netBeforeVAT = productTotalWithVat / (1 + vatPercentage / 100);
    let commissionPercentage =
      productTotalWithVat < 40 ? 20 : productTotalWithVat <= 59 ? 18 : 15;

    const commissionAmount = (netBeforeVAT * commissionPercentage) / 100;
    const adminFixedFee = parseFloat(policy.adminFixedFeesPerOrder) || 3;
    const vatOnFees =
      ((commissionAmount + adminFixedFee) * vatPercentage) / 100;
    const totalDeduction = commissionAmount + adminFixedFee + vatOnFees;
    const legacyGrandTotal = productTotalWithVat + totalDeliveryFee;

    // 6. Evaluate Financial Delta (New vs Old Base)
    const oldFinalAmount = Number(order.OrderPayment.finalAmount);
    const newFinalAmount = finance.finalAmount;
    const difference = Number((newFinalAmount - oldFinalAmount).toFixed(2));

    // 7. Secure ACID Transaction Scope for DB mutations & Auto Deductions
    const transactionResult = await prisma.$transaction(async (tx) => {
      // -------------------------------------------------------------
      // AUTOMATIC DEDUCTION (If price has increased)
      // -------------------------------------------------------------
      if (difference > 0) {
        if (order.paymentMethod === "wallet") {
          const wallet = await tx.wallets.findUnique({
            where: { userId: BigInt(userId) },
          });

          if (!wallet || Number(wallet.balance) < difference) {
            throw new Error("INSUFFICIENT_FUNDS");
          }

          // Automatically debit remaining amount from wallet balance
          await tx.wallets.update({
            where: { userId: BigInt(userId) },
            data: {
              balance: { decrement: difference },
              totalOutflow: { increment: difference },
              WalletTransactions: {
                create: {
                  orderId: order.id,
                  amount: difference,
                  transactionType: "debit",
                  source: "order_modification",
                  serviceType: "FOOD",
                  paymentMethod: "wallet",
                  status: "completed",
                },
              },
            },
          });
        } else if (
          order.paymentMethod === "card" ||
          order.paymentMethod === "paytab"
        ) {
          // Automatically pull remainder via Tokenized Gateway request
          const chargeResponse = await chargeAdditionalCardPayment({
            amount: difference,
            transactionRef: order.OrderPayment.transactionId,
            orderId: order.id.toString(),
          });

          if (!chargeResponse.success) {
            throw new Error("CARD_CHARGE_FAILED");
          }
        }
      }

      // -------------------------------------------------------------
      // AUTOMATIC REFUND (If price has decreased)
      // -------------------------------------------------------------
      else if (difference < 0) {
        const refundAmount = Math.abs(difference);

        if (order.paymentMethod === "wallet") {
          // Automatically credit back to wallet
          await tx.wallets.update({
            where: { userId: BigInt(userId) },
            data: {
              balance: { increment: refundAmount },
              totalInflow: { increment: refundAmount },
              WalletTransactions: {
                create: {
                  orderId: order.id,
                  amount: refundAmount,
                  transactionType: "credit",
                  source: "order_modification_refund",
                  serviceType: "FOOD",
                  paymentMethod: "wallet",
                  status: "completed",
                },
              },
            },
          });
        } else if (
          order.paymentMethod === "card" ||
          order.paymentMethod === "paytab"
        ) {
          // Automatically issue partial transaction credit back to card
          const refundResponse = await refundCardPayment({
            amount: refundAmount,
            transactionRef: order.OrderPayment.transactionId,
            orderId: order.id.toString(),
          });

          if (!refundResponse.success) {
            throw new Error("CARD_REFUND_FAILED");
          }
        }
      }

      // 8. Wipe older item mappings inside transaction scope
      await tx.ordersItem.deleteMany({
        where: { orderId: order.id },
      });

      // 9. Batch generate new item structures
      await tx.ordersItem.createMany({
        data: items.map((item) => ({
          orderId: order.id,
          menuItemId: BigInt(item.menuItemId),
          quantity: parseInt(item.quantity),
          unitPrice: Math.round(parseFloat(item.unitPrice)),
          totalAmount: (
            parseFloat(item.unitPrice) * parseInt(item.quantity)
          ).toFixed(2),
        })),
      });

      // 10. Persist Core OrderPayment Engine Metrics
      await tx.OrderPayment.update({
        where: { orderId: order.id },
        data: {
          baseDelivery: finance.baseDelivery.toFixed(2),
          delivery: finance.delivery.toFixed(2),
          itemsTotalWithoutVat: finance.netValueBeforeVat.toFixed(2),
          itemsTotalWithVat: finance.amount.toFixed(2),
          finalAmount: finance.finalAmount.toFixed(2),
          commissionScale: (finance.commissionScale * 100).toFixed(2),
          adminFees: finance.adminFees.toFixed(2),
          adminEarning: finance.adminEarning.toFixed(2),
          captainEarning: finance.captainEarning.toFixed(2),
          totalAmount: finance.totalAmount.toFixed(2),
          vatTotal: finance.vatTotal.toFixed(2),
          modifiedAmount: difference,
          modifiedAt: new Date(),
        },
      });

      // 11. Synchronize Display Tracker Tables
      await tx.orderOtherPrice.update({
        where: { orderId: order.id },
        data: {
          totalAmount: legacyGrandTotal.toFixed(2),
          vatTotal: vatOnFees.toFixed(2),
          delivery: totalDeliveryFee.toFixed(2),
          adminTotal: totalDeduction.toFixed(2),
          finalAmount: finance.finalAmount.toFixed(2),
        },
      });

      // Ensure data returned contains only safe JSON serializable strings/numbers (No Raw BigInts)
      return {
        orderId: order.id.toString(),
        difference,
        newFinalAmount: finance.finalAmount,
        paymentMethod: order.paymentMethod,
        breakdown: finance,
      };
    });

    // 12. Broadcast socket.io synchronization payload
    if (global.io) {
      global.io.to(orderId.toString()).emit("order:modification:success", {
        orderId: transactionResult.orderId,
        difference: transactionResult.difference,
        newFinalAmount: transactionResult.newFinalAmount,
        paymentMethod: transactionResult.paymentMethod,
      });
    }

    return responseHandler.success(
      res,
      transactionResult,
      successCodes.ORDER_MODIFIED_SUCCESSFULLY,
    );
  } catch (error) {
    console.error("=== ERROR EXECUTION IN editOrderApi ===");
    console.error(error);

    // Error Interceptors
    if (error.message === "INSUFFICIENT_FUNDS") {
      return responseHandler.error(
        res,
        errorCodes.INSUFFICIENT_FUNDS,
        "Insufficient wallet balance to cover order modifications.",
      );
    }
    if (error.message === "CARD_CHARGE_FAILED") {
      return responseHandler.error(
        res,
        errorCodes.CARD_CHARGE_FAILED,
        "Failed to capture additional balance adjustment via gateway.",
      );
    }
    if (error.message === "CARD_REFUND_FAILED") {
      return responseHandler.error(
        res,
        errorCodes.CARD_REFUND_FAILED,
        "Failed to transfer partial adjustment refund back to card.",
      );
    }

    return responseHandler.error(
      res,
      errorCodes.INTERNAL_SERVER_ERROR,
      error.message,
    );
  }
};

//************** Attribute Managment  ****************

const createAttribute = async (req, res) => {
  try {
    const validatedData = attributeSchema.parse(req.body);
    const createdBy = BigInt(req.user.id);

    const nameEn =
      validatedData.translations.find((item) => item.languageCode === "en")
        ?.name || null;

    const nameAr =
      validatedData.translations.find((item) => item.languageCode === "ar")
        ?.name || null;

    const existingAttribute = await prisma.attribute.findFirst({
      where: {
        OR: [{ nameEn }, { nameAr }],
      },
    });

    if (existingAttribute) {
      return responseHandler.error(res, errorCodes.ATTRIBUTE_ALREADY_EXISTS);
    }

    const attribute = await prisma.attribute.create({
      data: {
        nameEn,
        nameAr,
        createdBy,
      },
    });

    return responseHandler.success(
      res,
      attribute,
      successCodes.ATTRIBUTE_CREATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// LIST ATTRIBUTES
const getAttributes = async (req, res) => {
  try {
    const attributes = await prisma.attribute.findMany({
      orderBy: { createdAt: "desc" },
    });

    const serializedAttributes = attributes.map((attr) => ({
      ...attr,
      id: attr.id?.toString(),
      createdBy: attr.createdBy?.toString(),
    }));

    return responseHandler.success(
      res,
      serializedAttributes,
      successCodes.ATTRIBUTES_FETCHED,
    );
  } catch (error) {
    console.error("GET ATTRIBUTE ERROR:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// DELETE ATTRIBUTE
const deleteAttribute = async (req, res) => {
  try {
    const { id } = req.params;
    const attributeId = BigInt(id);

    const existingAttribute = await prisma.attribute.findUnique({
      where: { id: attributeId },
    });
    if (!existingAttribute) {
      return responseHandler.error(res, errorCodes.ATTRIBUTE_NOT_FOUND);
    }

    await prisma.attribute.delete({
      where: { id: attributeId },
    });

    return responseHandler.success(res, null, successCodes.ATTRIBUTE_DELETED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const updateAttribute = async (req, res) => {
  try {
    const { id } = req.params;

    const attributeId = BigInt(id);

    const validatedData = attributeSchema.parse(req.body);

    const existingAttribute = await prisma.attribute.findUnique({
      where: {
        id: attributeId,
      },
    });

    if (!existingAttribute) {
      return responseHandler.error(res, errorCodes.ATTRIBUTE_NOT_FOUND);
    }

    const nameEn =
      validatedData.translations.find((item) => item.languageCode === "en")
        ?.name || null;

    const nameAr =
      validatedData.translations.find((item) => item.languageCode === "ar")
        ?.name || null;

    const duplicate = await prisma.attribute.findFirst({
      where: {
        OR: [{ nameEn }, { nameAr }],
        NOT: {
          id: attributeId,
        },
      },
    });

    if (duplicate) {
      return responseHandler.error(res, errorCodes.ATTRIBUTE_ALREADY_EXISTS);
    }

    const updatedAttribute = await prisma.attribute.update({
      where: {
        id: attributeId,
      },
      data: {
        nameEn,
        nameAr,
      },
    });

    return responseHandler.success(
      res,
      updatedAttribute,
      successCodes.ATTRIBUTE_UPDATED,
    );
  } catch (error) {
    console.error("UPDATE ATTRIBUTE ERROR:", error);
    return handleZodErrors(res, error);
  }
};

const getActiveOrder = async (req, res) => {
  const userLang = res.locals.lang || "en";

  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  try {
    const { id, role } = req.user;
    console.log("userId", id);
    console.log("userRole", role);

    // 1. Filter statuses based on application actor context
    let activeStatuses = [];
    if (role === "driver") {
      activeStatuses = [
        "started",
        "accepted",
        "arriving",
        "arrivedToResturent",
        "arrivedToCustomer",
        "OrderPickup",
      ];
    } else {
      activeStatuses = [
        "pending",
        "confirmed",
        "accepted",
        "preparing",
        "ready",
        "assignedToDriver",
        "driverAccepted",
        "delivered",
      ];
    }

    // 2. Build explicit schema field conditions and append user context immediately
    const whereCondition = {
      orderStatus: { in: activeStatuses },
      cancelledAt: null,
    };

    if (role === "user") {
      whereCondition.userId = BigInt(id);
    } else if (role === "driver") {
      whereCondition.driverId = BigInt(id);
    }

    console.log(
      "whereCondition applied to database operations:",
      whereCondition,
    );

    // 3. Complete database aggregations using the unified where clause
    const total = await prisma.orders.count({
      where: whereCondition,
    });

    const activeOrders = await prisma.orders.findMany({
      where: whereCondition,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        items: {
          include: {
            selectedVariants: {
              include: {
                menuVariant: true,
              },
            },
            menu: {
              include: {
                translations: {
                  where: {
                    languageCode: userLang,
                  },
                  select: {
                    name: true,
                    description: true,
                  },
                },
              },
            },
          },
        },
        OrderPayment: true,
        resturant: {
          select: {
            id: true,
            name: true,
            lat: true,
            long: true,
            location: true,
            files: {
              select: {
                id: true,
                media: true,
              },
            },
          },
        },
        Profiles_Orders_userIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            language: true,
            auth: {
              select: {
                countryCode: true,
                phoneNumber: true,
              },
            },
          },
        },
        Profiles_Orders_driverIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            auth: {
              select: {
                countryCode: true,
                phoneNumber: true,
              },
            },
          },
        },
      },
    });

    console.log("activeOrder result count:", activeOrders.length);

    // 4. Return successful clean state if no processing orders exist
    if (!activeOrders || activeOrders.length === 0) {
      return responseHandler.success(
        res,
        {
          orders: [],
          total,
          page,
          limit,
          totalPages: 0,
        },
        successCodes.ORDERS_LIST_FETCHED,
      );
    }

    // 5. Structure data serialization mapping
    const formattedOrders = activeOrders.map((order) => {
      const {
        resturant,
        Profiles_Orders_userIdToProfiles,
        Profiles_Orders_driverIdToProfiles,
      } = order;

      const { files, ...resturantData } = resturant;

      const formattedMedia = files
        ? files.map((file) => ({
            id: file.id.toString(),
            url: file.media,
          }))
        : [];

      return {
        id: order.id.toString(),
        userId: order.userId.toString(),
        resturantId: order.resturantId.toString(),
        driverId: order.driverId ? order.driverId.toString() : null,
        orderStatus: order.orderStatus,
        paymentMethod: order.paymentMethod,
        addressId: order.addressId ? order.addressId.toString() : null,
        address: order.address,
        latitude: order.latitude,
        longitude: order.longitude,
        distance: order.distance,
        cancelReason: order.cancelReason,
        paidAt: order.paidAt,
        tranRef: order.tranRef,
        cancelledAt: order.cancelledAt,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        savedAddressesId: order.savedAddressesId
          ? order.savedAddressesId.toString()
          : null,

        items: order.items.map((item) => {
          const translation = item.menu.translations[0];

          const formattedVariants = (item.selectedVariants || []).map((v) => ({
            id: v.id ? v.id.toString() : undefined,
            orderItemId: v.orderItemId ? v.orderItemId.toString() : undefined,
            variantId: v.variantId ? v.variantId.toString() : undefined,
            details: v.menuVariant
              ? {
                  id: v.menuVariant.id.toString(),
                  menuAttrId: v.menuVariant.menuAttrId
                    ? v.menuVariant.menuAttrId.toString()
                    : null,
                  nameEn: v.menuVariant.nameEn,
                  nameAr: v.menuVariant.nameAr,
                  price: v.menuVariant.price,
                  finalPrice: v.menuVariant.finalPrice,
                  createdAt: v.menuVariant.createdAt,
                  updatedAt: v.menuVariant.updatedAt,
                }
              : null,
          }));

          return {
            id: item.id.toString(),
            orderId: item.orderId.toString(),
            menuItemId: item.menuItemId.toString(),
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalAmount: item.totalAmount,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
            selectedVariants: formattedVariants,
            menu: {
              id: item.menu.id.toString(),
              createdAt: item.menu.createdAt,
              media: item.menu.media,
              price: item.menu.price,
              finalPrice: item.menu.finalPrice,
              isAvailable: item.menu.isAvailable,
              type: item.menu.type,
              updatedAt: item.menu.updatedAt,
              resturantId: item.menu.resturantId
                ? item.menu.resturantId.toString()
                : null,
              categoryId: item.menu.categoryId
                ? item.menu.categoryId.toString()
                : null,
              subCategoryId: item.menu.subCategoryId
                ? item.menu.subCategoryId.toString()
                : null,
              isMenuCustomized: item.menu.isMenuCustomized,
              name: translation ? translation.name : "N/A",
              description: translation ? translation.description : "",
            },
            mediaFile: formattedMedia,
          };
        }),

        OrderPayment: order.OrderPayment
          ? {
              id: order.OrderPayment.id.toString(),
              orderId: order.OrderPayment.orderId.toString(),
              restaurantId: order.OrderPayment.restaurantId.toString(),
              transactionId: order.OrderPayment.transactionId,
              refundTransactionId: order.OrderPayment.refundTransactionId,
              baseDelivery: order.OrderPayment.baseDelivery,
              delivery: order.OrderPayment.delivery,
              itemsTotalWithVat: order.OrderPayment.itemsTotalWithVat,
              itemsTotalWithoutVat: order.OrderPayment.itemsTotalWithoutVat,
              finalAmount: order.OrderPayment.finalAmount,
              totalAmount: order.OrderPayment.totalAmount,
              vatTotal: order.OrderPayment.vatTotal,
              commissionScale: order.OrderPayment.commissionScale,
              adminFees: order.OrderPayment.adminFees,
              adminEarning: order.OrderPayment.adminEarning,
              captainEarning: order.OrderPayment.captainEarning,
              discountAmount: order.OrderPayment.discountAmount,
              couponCode: order.OrderPayment.couponCode,
              deliveryCharge: order.OrderPayment.deliveryCharge,
              paymentMethod: order.OrderPayment.paymentMethod,
              paymentStatus: order.OrderPayment.paymentStatus,
              refundAmount: order.OrderPayment.refundAmount,
              refundedAt: order.OrderPayment.refundedAt,
              createdAt: order.OrderPayment.createdAt,
              updatedAt: order.OrderPayment.updatedAt,
            }
          : null,

        resturant: {
          id: resturantData.id.toString(),
          name: resturantData.name,
          location: resturantData.location,
          latitude: resturantData.lat,
          longitude: resturantData.long,
          mediaFile: formattedMedia,
        },

        // FIXED: Included auth data mapping
        user: Profiles_Orders_userIdToProfiles
          ? {
              id: Profiles_Orders_userIdToProfiles.id.toString(),
              firstName: Profiles_Orders_userIdToProfiles.firstName,
              lastName: Profiles_Orders_userIdToProfiles.lastName,
              language: Profiles_Orders_userIdToProfiles.language,
              phoneNumber:
                Profiles_Orders_userIdToProfiles.auth?.phoneNumber || null,
              countryCode:
                Profiles_Orders_userIdToProfiles.auth?.countryCode || null,
            }
          : null,

        // FIXED: Included auth data mapping and safe navigation
        driver: Profiles_Orders_driverIdToProfiles
          ? {
              id: Profiles_Orders_driverIdToProfiles.id.toString(),
              firstName: Profiles_Orders_driverIdToProfiles.firstName,
              lastName: Profiles_Orders_driverIdToProfiles.lastName,
              phoneNumber:
                Profiles_Orders_driverIdToProfiles.auth?.phoneNumber || null,
              countryCode:
                Profiles_Orders_driverIdToProfiles.auth?.countryCode || null,
            }
          : null,
      };
    });

    return responseHandler.success(
      res,
      {
        orders: formattedOrders,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      successCodes.ORDERS_LIST_FETCHED,
    );
  } catch (error) {
    console.error("Active Order Runtime Integration Error:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

//************** End Attribute Managment  ****************

// Helper utility to safely convert BigInt fields to Strings for JSON transmission
const serializeBigInt = (obj) => {
  return JSON.parse(
    JSON.stringify(obj, (key, value) =>
      typeof value === "bigint" ? value.toString() : value,
    ),
  );
};

const driverArriving = async (req, res) => {
  try {
    console.log("\n================ DRIVER ARRIVING START ================");
    const rawOrderId = req.params.id;
    const rawDriverId = req.user?.id;

    if (!rawOrderId || !rawDriverId) {
      console.warn(
        `[DriverArriving Check] Missing - Order ID: ${rawOrderId}, Driver ID: ${rawDriverId}`,
      );
      return responseHandler.error(res, errorCodes.BAD_REQUEST);
    }

    const orderId = BigInt(rawOrderId);
    const driverId = BigInt(rawDriverId);
    const userLang = req.user?.language || "en";

    // 1. Fetch to validate existence and owner
    const existingOrder = await prisma.orders.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        driverId: true,
        orderStatus: true,
      },
    });

    if (!existingOrder) {
      console.warn("Order not found");
      return responseHandler.error(res, errorCodes.ORDER_NOT_FOUND);
    }

    if (existingOrder.driverId?.toString() !== driverId.toString()) {
      console.warn(
        `Unauthorized Driver. Order Driver: ${existingOrder.driverId}, Logged Driver: ${driverId}`,
      );
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    console.log(
      "Updating order status to ARRIVING and including explicit schema relations...",
    );

    // 2. Perform update using correct relation fields from your Prisma Schema
    const updatedOrder = await prisma.orders.update({
      where: { id: orderId },
      data: { orderStatus: "arriving" },
      include: {
        items: {
          include: {
            selectedVariants: {
              include: {
                menuVariant: true,
              },
            },
            menu: {
              include: {
                translations: {
                  where: {
                    languageCode: userLang,
                  },
                },
              },
            },
          },
        },
        OrderPayment: true,
        resturant: {
          select: {
            id: true,
            name: true,
            location: true,
            files: {
              select: {
                id: true,
                media: true,
              },
            },
          },
        },
        Profiles_Orders_userIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            language: true,
          },
        },
        Profiles_Orders_driverIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    // 3. Extract Customer Information directly from the clean Database update source
    const customerProfile = updatedOrder.Profiles_Orders_userIdToProfiles;
    const targetCustomerUserId =
      updatedOrder.userId?.toString() || customerProfile?.id?.toString();
    const targetCustomerLang = customerProfile?.language || "en";

    // 4. Structural mapping for safe processing downstream
    const formattedOrder = {
      ...updatedOrder,
      user: customerProfile,
      driver: updatedOrder.Profiles_Orders_driverIdToProfiles,
    };

    delete formattedOrder.Profiles_Orders_userIdToProfiles;
    delete formattedOrder.Profiles_Orders_driverIdToProfiles;

    const serializedOrder = serializeBigInt(formattedOrder);
    const orderIdStr = orderId.toString();

    // 5. Socket Events with detailed tracing logs
    console.log("\n--- Dispatching Real-Time Socket Events ---");
    io.to(orderIdStr).emit("foodOrder:arriving", {
      orderId: orderIdStr,
      status: serializedOrder.orderStatus,
    });

    if (targetCustomerUserId) {
      io.to(targetCustomerUserId).emit("foodOrder:detail", serializedOrder);
    }
    console.log("-------------------------------------------\n");

    // 6. Background Notification Dispatch
    try {
      if (targetCustomerUserId) {
        const fcmToken = await getFcmToken(targetCustomerUserId);
        if (fcmToken) {
          console.log(
            `🚀 [Notification Dispatch] Enqueuing driver arriving push for user: ${targetCustomerUserId}`,
          );
          await sendFoodOrderUpdatesPushNotification(
            fcmToken,
            targetCustomerLang,
            {
              orderId: orderIdStr,
              restaurantName: updatedOrder.resturant?.name || "The Restaurant",
              status: "arriving",
            },
          );
          console.log(
            "✅ Arriving push notification cleanly enqueued into BullMQ.",
          );
        } else {
          console.warn(
            `⚠️ Customer FCM registration token not found for target profile ID: ${targetCustomerUserId}`,
          );
        }
      } else {
        console.warn(
          "⚠️ Cannot dispatch notification: Customer ID could not be resolved from DB order object.",
        );
      }
    } catch (notifyErr) {
      console.error("Food arriving notification queueing error:", notifyErr);
    }

    return responseHandler.success(
      res,
      serializedOrder,
      successCodes.ORDER_STATUS_UPDATED,
    );
  } catch (error) {
    console.error("=============== DRIVER ARRIVING ERROR ===============");
    console.error("Message:", error.message);
    return res.status(500).json({
      success: false,
      message: "Internal server query failure",
      error: error.message,
    });
  }
};

const driverArrivedToResturent = async (req, res) => {
  try {
    console.log("\n================ DRIVER ARRIVING START ================");
    const rawOrderId = req.params.id;
    const rawDriverId = req.user?.id;

    if (!rawOrderId || !rawDriverId) {
      console.warn(
        `[DriverArriving Check] Missing - Order ID: ${rawOrderId}, Driver ID: ${rawDriverId}`,
      );
      return responseHandler.error(res, errorCodes.BAD_REQUEST);
    }

    const orderId = BigInt(rawOrderId);
    const driverId = BigInt(rawDriverId);
    const userLang = req.user?.language || "en";

    // 1. Fetch to validate existence and owner
    const existingOrder = await prisma.orders.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        driverId: true,
        orderStatus: true,
      },
    });

    if (!existingOrder) {
      console.warn("Order not found");
      return responseHandler.error(res, errorCodes.ORDER_NOT_FOUND);
    }

    // Safe BigInt comparison using strings
    if (existingOrder.driverId?.toString() !== driverId.toString()) {
      console.warn(
        `Unauthorized Driver. Order Driver: ${existingOrder.driverId}, Logged Driver: ${driverId}`,
      );
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    console.log(
      "Updating order status to ARRIVING and including explicit schema relations...",
    );

    // 2. Perform update using correct relation fields from your Prisma Schema
    const updatedOrder = await prisma.orders.update({
      where: { id: orderId },
      data: { orderStatus: "arrivedToResturent" },
      include: {
        items: {
          include: {
            selectedVariants: {
              include: {
                menuVariant: true,
              },
            },
            menu: {
              include: {
                translations: {
                  where: {
                    languageCode: userLang,
                  },
                },
              },
            },
          },
        },
        OrderPayment: true,
        resturant: {
          select: {
            id: true,
            name: true,
            location: true,
            files: {
              select: {
                id: true,
                media: true,
              },
            },
          },
        },
        // FIXED: Using matching relation names from your schema
        Profiles_Orders_userIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            language: true,
          },
        },
        Profiles_Orders_driverIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    // 3. Structural mapping for safe processing downstream
    // This remaps the long relation strings back into clean 'user' and 'driver' objects
    const formattedOrder = {
      ...updatedOrder,
      user: updatedOrder.Profiles_Orders_userIdToProfiles,
      driver: updatedOrder.Profiles_Orders_driverIdToProfiles,
    };

    // Clean up original explicit naming keys to minimize socket/response tracking overhead
    delete formattedOrder.Profiles_Orders_userIdToProfiles;
    delete formattedOrder.Profiles_Orders_driverIdToProfiles;

    const serializedOrder = serializeBigInt(formattedOrder);

    const orderIdStr = orderId.toString();
    const userIdStr = serializedOrder.userId.toString();

    // // 4. Socket Events
    // io.to(orderIdStr).emit("foodOrder:arriving", {
    //   orderId: orderIdStr,
    //   status: serializedOrder.orderStatus,
    // });

    // io.to(userIdStr).emit("foodOrder:detail", serializedOrder);

    // 4. Socket Events with detailed tracing logs
    console.log("\n--- Dispatching Real-Time Socket Events ---");
    console.log(`Target Order Room ID: ${orderIdStr}`);
    console.log(`Target Customer Room ID: ${userIdStr}`);

    // Emit event to the general order tracking channel
    console.log(
      `Emitting 'foodOrder:arrivedToResturent' to room: ${orderIdStr}...`,
    );
    io.to(orderIdStr).emit("foodOrder:arrivedToResturent", {
      orderId: orderIdStr,
      status: serializedOrder.orderStatus,
    });
    console.log("-> 'foodOrder:arriving' event successfully dispatched.");

    console.log("-------------------------------------------\n");

    // 5. Background Notification Dispatch
    try {
      const fcmToken = await getFcmToken(serializedOrder.userId);
      if (fcmToken) {
        await sendFoodOrderUpdatesPushNotification(
          fcmToken,
          serializedOrder.user?.language || "en",
          {
            orderId: orderIdStr,
            restaurantName: serializedOrder.resturant?.name,
            status: "arrivedToResturent",
          },
        );
      }
    } catch (notifyErr) {
      console.error("Food arriving notification queueing error:", notifyErr);
    }

    console.log("================ DRIVER ARRIVING END ================\n");

    return responseHandler.success(
      res,
      serializedOrder,
      successCodes.ORDER_STATUS_UPDATED,
    );
  } catch (error) {
    console.error("=============== DRIVER ARRIVING ERROR ===============");
    console.error("Message:", error.message);
    console.error("Stack:", error.stack);
    return res.status(500).json({
      success: false,
      message: "Internal server query failure",
      error: error.message,
    });
  }
};

const startOrder = async (req, res) => {
  try {
    console.log("\n================ DRIVER started START ================");
    const rawOrderId = req.params.id;
    const rawDriverId = req.user?.id;

    if (!rawOrderId || !rawDriverId) {
      console.warn(
        `[DriverArriving Check] Missing - Order ID: ${rawOrderId}, Driver ID: ${rawDriverId}`,
      );
      return responseHandler.error(res, errorCodes.BAD_REQUEST);
    }

    const orderId = BigInt(rawOrderId);
    const driverId = BigInt(rawDriverId);
    const userLang = req.user?.language || "en";

    // 1. Fetch to validate existence and owner
    const existingOrder = await prisma.orders.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        driverId: true,
        orderStatus: true,
      },
    });

    if (!existingOrder) {
      console.warn("Order not found");
      return responseHandler.error(res, errorCodes.ORDER_NOT_FOUND);
    }

    // Safe BigInt comparison using strings
    if (existingOrder.driverId?.toString() !== driverId.toString()) {
      console.warn(
        `Unauthorized Driver. Order Driver: ${existingOrder.driverId}, Logged Driver: ${driverId}`,
      );
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    console.log(
      "Updating order status to ARRIVING and including explicit schema relations...",
    );

    // 2. Perform update using correct relation fields from your Prisma Schema
    const updatedOrder = await prisma.orders.update({
      where: { id: orderId },
      data: { orderStatus: "started" },
      include: {
        items: {
          include: {
            selectedVariants: {
              include: {
                menuVariant: true,
              },
            },
            menu: {
              include: {
                translations: {
                  where: {
                    languageCode: userLang,
                  },
                },
              },
            },
          },
        },
        OrderPayment: true,
        resturant: {
          select: {
            id: true,
            name: true,
            location: true,
            files: {
              select: {
                id: true,
                media: true,
              },
            },
          },
        },
        // FIXED: Using matching relation names from your schema
        Profiles_Orders_userIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            language: true,
          },
        },
        Profiles_Orders_driverIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    // 3. Structural mapping for safe processing downstream
    // This remaps the long relation strings back into clean 'user' and 'driver' objects
    const formattedOrder = {
      ...updatedOrder,
      user: updatedOrder.Profiles_Orders_userIdToProfiles,
      driver: updatedOrder.Profiles_Orders_driverIdToProfiles,
    };

    // Clean up original explicit naming keys to minimize socket/response tracking overhead
    delete formattedOrder.Profiles_Orders_userIdToProfiles;
    delete formattedOrder.Profiles_Orders_driverIdToProfiles;

    const serializedOrder = serializeBigInt(formattedOrder);

    const orderIdStr = orderId.toString();
    const userIdStr = serializedOrder.userId.toString();

    // // 4. Socket Events
    // io.to(orderIdStr).emit("foodOrder:arriving", {
    //   orderId: orderIdStr,
    //   status: serializedOrder.orderStatus,
    // });

    // io.to(userIdStr).emit("foodOrder:detail", serializedOrder);

    // 4. Socket Events with detailed tracing logs
    console.log("\n--- Dispatching Real-Time Socket Events ---");
    console.log(`Target Order Room ID: ${orderIdStr}`);
    console.log(`Target Customer Room ID: ${userIdStr}`);

    // Emit event to the general order tracking channel
    console.log(`Emitting 'foodOrder:started' to room: ${orderIdStr}...`);
    io.to(orderIdStr).emit("foodOrder:started", {
      orderId: orderIdStr,
      status: serializedOrder.orderStatus,
    });
    console.log("-> 'foodOrder:started' event successfully dispatched.");

    console.log("-------------------------------------------\n");

    // 5. Background Notification Dispatch
    try {
      const fcmToken = await getFcmToken(serializedOrder.userId);
      if (fcmToken) {
        await notificationQueue.add(
          "fcm-food-order-notification",
          {
            fcmToken,
            language: serializedOrder.user?.language || "en",
            orderId: orderIdStr,
            status: serializedOrder.orderStatus,
            restaurantName: serializedOrder.resturant?.name,
            driverName:
              `${serializedOrder.driver?.firstName || ""} ${serializedOrder.driver?.lastName || ""}`.trim(),
          },
          {
            jobId: `food-arriving-${orderIdStr}-${Date.now()}`,
            removeOnComplete: true,
            removeOnFail: false,
          },
        );
      }
    } catch (notifyErr) {
      console.error("Food arriving notification queueing error:", notifyErr);
    }

    console.log("================ DRIVER ARRIVING END ================\n");

    return responseHandler.success(
      res,
      serializedOrder,
      successCodes.ORDER_STATUS_UPDATED,
    );
  } catch (error) {
    console.error("=============== DRIVER ARRIVING ERROR ===============");
    console.error("Message:", error.message);
    console.error("Stack:", error.stack);
    return res.status(500).json({
      success: false,
      message: "Internal server query failure",
      error: error.message,
    });
  }
};

const endOrder = async (req, res) => {
  try {
    console.log("\n================ DRIVER ENDED START ================");
    const rawOrderId = req.params.id;
    const rawDriverId = req.user?.id;

    if (!rawOrderId || !rawDriverId) {
      console.warn(
        `[DriverArriving Check] Missing - Order ID: ${rawOrderId}, Driver ID: ${rawDriverId}`,
      );
      return responseHandler.error(res, errorCodes.BAD_REQUEST);
    }

    const orderId = BigInt(rawOrderId);
    const driverId = BigInt(rawDriverId);
    const userLang = req.user?.language || "en";

    // 1. Fetch to validate existence and owner
    const existingOrder = await prisma.orders.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        driverId: true,
        orderStatus: true,
      },
    });

    if (!existingOrder) {
      console.warn("Order not found");
      return responseHandler.error(res, errorCodes.ORDER_NOT_FOUND);
    }

    // Safe BigInt comparison using strings
    if (existingOrder.driverId?.toString() !== driverId.toString()) {
      console.warn(
        `Unauthorized Driver. Order Driver: ${existingOrder.driverId}, Logged Driver: ${driverId}`,
      );
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    console.log(
      "Updating order status to ARRIVING and including explicit schema relations...",
    );

    // 2. Perform update using correct relation fields from your Prisma Schema
    const updatedOrder = await prisma.orders.update({
      where: { id: orderId },
      data: { orderStatus: "ended" },
      include: {
        items: {
          include: {
            selectedVariants: {
              include: {
                menuVariant: true,
              },
            },
            menu: {
              include: {
                translations: {
                  where: {
                    languageCode: userLang,
                  },
                },
              },
            },
          },
        },
        OrderPayment: true,
        resturant: {
          select: {
            id: true,
            name: true,
            location: true,
            files: {
              select: {
                id: true,
                media: true,
              },
            },
          },
        },
        // FIXED: Using matching relation names from your schema
        Profiles_Orders_userIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            language: true,
          },
        },
        Profiles_Orders_driverIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    // 3. Structural mapping for safe processing downstream
    // This remaps the long relation strings back into clean 'user' and 'driver' objects
    const formattedOrder = {
      ...updatedOrder,
      user: updatedOrder.Profiles_Orders_userIdToProfiles,
      driver: updatedOrder.Profiles_Orders_driverIdToProfiles,
    };

    // Clean up original explicit naming keys to minimize socket/response tracking overhead
    delete formattedOrder.Profiles_Orders_userIdToProfiles;
    delete formattedOrder.Profiles_Orders_driverIdToProfiles;

    const serializedOrder = serializeBigInt(formattedOrder);

    const orderIdStr = orderId.toString();
    const userIdStr = serializedOrder.userId.toString();

    // // 4. Socket Events
    // io.to(orderIdStr).emit("foodOrder:arriving", {
    //   orderId: orderIdStr,
    //   status: serializedOrder.orderStatus,
    // });

    // io.to(userIdStr).emit("foodOrder:detail", serializedOrder);

    // 4. Socket Events with detailed tracing logs
    console.log("\n--- Dispatching Real-Time Socket Events ---");
    console.log(`Target Order Room ID: ${orderIdStr}`);
    console.log(`Target Customer Room ID: ${userIdStr}`);

    // Emit event to the general order tracking channel
    console.log(`Emitting 'foodOrder:ended' to room: ${orderIdStr}...`);
    io.to(orderIdStr).emit("foodOrder:ended", {
      orderId: orderIdStr,
      status: serializedOrder.orderStatus,
    });
    console.log("-> 'foodOrder:ended' event successfully dispatched.");

    console.log("-------------------------------------------\n");

    // 5. Background Notification Dispatch
    try {
      const fcmToken = await getFcmToken(serializedOrder.userId);
      if (fcmToken) {
        await notificationQueue.add(
          "fcm-food-order-notification",
          {
            fcmToken,
            language: serializedOrder.user?.language || "en",
            orderId: orderIdStr,
            status: serializedOrder.orderStatus,
            restaurantName: serializedOrder.resturant?.name,
            driverName:
              `${serializedOrder.driver?.firstName || ""} ${serializedOrder.driver?.lastName || ""}`.trim(),
          },
          {
            jobId: `food-arriving-${orderIdStr}-${Date.now()}`,
            removeOnComplete: true,
            removeOnFail: false,
          },
        );
      }
    } catch (notifyErr) {
      console.error("Food ended notification queueing error:", notifyErr);
    }

    console.log("================ DRIVER ended END ================\n");

    return responseHandler.success(
      res,
      serializedOrder,
      successCodes.ORDER_STATUS_UPDATED,
    );
  } catch (error) {
    console.error("=============== DRIVER ended ERROR ===============");
    console.error("Message:", error.message);
    console.error("Stack:", error.stack);
    return res.status(500).json({
      success: false,
      message: "Internal server query failure",
      error: error.message,
    });
  }
};

const arrivingToCustomer = async (req, res) => {
  try {
    console.log(
      "\n================ DRIVER ARRIVING TO CUSTOMER START ================",
    );
    const rawOrderId = req.params.id;
    const rawDriverId = req.user?.id;

    if (!rawOrderId || !rawDriverId) {
      console.warn(
        `[DriverArriving Check] Missing - Order ID: ${rawOrderId}, Driver ID: ${rawDriverId}`,
      );
      return responseHandler.error(res, errorCodes.BAD_REQUEST);
    }

    const orderId = BigInt(rawOrderId);
    const driverId = BigInt(rawDriverId);
    const userLang = req.user?.language || "en";

    // 1. Fetch to validate existence and owner
    const existingOrder = await prisma.orders.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        driverId: true,
        orderStatus: true,
      },
    });

    if (!existingOrder) {
      console.warn("Order not found");
      return responseHandler.error(res, errorCodes.ORDER_NOT_FOUND);
    }

    // Safe BigInt comparison using strings
    if (existingOrder.driverId?.toString() !== driverId.toString()) {
      console.warn(
        `Unauthorized Driver. Order Driver: ${existingOrder.driverId}, Logged Driver: ${driverId}`,
      );
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    console.log(
      "Updating order status to ARRIVING and including explicit schema relations...",
    );

    // 2. Perform update using correct relation fields from your Prisma Schema
    const updatedOrder = await prisma.orders.update({
      where: { id: orderId },
      data: { orderStatus: "arrivingToCustomer" },
      include: {
        items: {
          include: {
            selectedVariants: {
              include: {
                menuVariant: true,
              },
            },
            menu: {
              include: {
                translations: {
                  where: {
                    languageCode: userLang,
                  },
                },
              },
            },
          },
        },
        OrderPayment: true,
        resturant: {
          select: {
            id: true,
            name: true,
            location: true,
            files: {
              select: {
                id: true,
                media: true,
              },
            },
          },
        },
        // FIXED: Using matching relation names from your schema
        Profiles_Orders_userIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            language: true,
          },
        },
        Profiles_Orders_driverIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    // 3. Structural mapping for safe processing downstream
    // This remaps the long relation strings back into clean 'user' and 'driver' objects
    const formattedOrder = {
      ...updatedOrder,
      user: updatedOrder.Profiles_Orders_userIdToProfiles,
      driver: updatedOrder.Profiles_Orders_driverIdToProfiles,
    };

    // Clean up original explicit naming keys to minimize socket/response tracking overhead
    delete formattedOrder.Profiles_Orders_userIdToProfiles;
    delete formattedOrder.Profiles_Orders_driverIdToProfiles;

    const serializedOrder = serializeBigInt(formattedOrder);

    const orderIdStr = orderId.toString();
    const userIdStr = serializedOrder.userId.toString();

    // // 4. Socket Events
    // io.to(orderIdStr).emit("foodOrder:arriving", {
    //   orderId: orderIdStr,
    //   status: serializedOrder.orderStatus,
    // });

    // io.to(userIdStr).emit("foodOrder:detail", serializedOrder);

    // 4. Socket Events with detailed tracing logs
    console.log("\n--- Dispatching Real-Time Socket Events ---");
    console.log(`Target Order Room ID: ${orderIdStr}`);
    console.log(`Target Customer Room ID: ${userIdStr}`);

    // Emit event to the general order tracking channel
    console.log(
      `Emitting 'foodOrder:arrivingToCustomer' to room: ${orderIdStr}...`,
    );
    io.to(orderIdStr).emit("foodOrder:arrivingToCustomer", {
      orderId: orderIdStr,
      status: serializedOrder.orderStatus,
    });
    console.log("-> 'foodOrder:ended' event successfully dispatched.");

    console.log("-------------------------------------------\n");

    // 5. Background Notification Dispatch
    try {
      const fcmToken = await getFcmToken(serializedOrder.userId);
      if (fcmToken) {
        await sendFoodOrderUpdatesPushNotification(
          fcmToken,
          serializedOrder.user?.language || "en",
          {
            orderId: orderIdStr,
            restaurantName: serializedOrder.resturant?.name,
            status: "arrivingToCustomer",
          },
        );
      }
    } catch (notifyErr) {
      console.error("Food ended notification queueing error:", notifyErr);
    }

    console.log(
      "================ DRIVER arrivingToCustomer END ================\n",
    );

    return responseHandler.success(
      res,
      serializedOrder,
      successCodes.ORDER_STATUS_UPDATED,
    );
  } catch (error) {
    console.error(
      "=============== DRIVER arrivingToCustomer ERROR ===============",
    );
    console.error("Message:", error.message);
    console.error("Stack:", error.stack);
    return res.status(500).json({
      success: false,
      message: "Internal server query failure",
      error: error.message,
    });
  }
};

const arrivedToCustomer = async (req, res) => {
  try {
    console.log(
      "\n================ DRIVER arrivedToCustomer START ================",
    );
    const rawOrderId = req.params.id;
    const rawDriverId = req.user?.id;

    if (!rawOrderId || !rawDriverId) {
      console.warn(
        `[DriverArriving Check] Missing - Order ID: ${rawOrderId}, Driver ID: ${rawDriverId}`,
      );
      return responseHandler.error(res, errorCodes.BAD_REQUEST);
    }

    const orderId = BigInt(rawOrderId);
    const driverId = BigInt(rawDriverId);
    const userLang = req.user?.language || "en";

    // 1. Fetch to validate existence and owner
    const existingOrder = await prisma.orders.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        driverId: true,
        orderStatus: true,
      },
    });

    if (!existingOrder) {
      console.warn("Order not found");
      return responseHandler.error(res, errorCodes.ORDER_NOT_FOUND);
    }

    // Safe BigInt comparison using strings
    if (existingOrder.driverId?.toString() !== driverId.toString()) {
      console.warn(
        `Unauthorized Driver. Order Driver: ${existingOrder.driverId}, Logged Driver: ${driverId}`,
      );
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    console.log(
      "Updating order status to ARRIVING and including explicit schema relations...",
    );

    // 2. Perform update using correct relation fields from your Prisma Schema
    const updatedOrder = await prisma.orders.update({
      where: { id: orderId },
      data: { orderStatus: "arrivedToCustomer" },
      include: {
        items: {
          include: {
            selectedVariants: {
              include: {
                menuVariant: true,
              },
            },
            menu: {
              include: {
                translations: {
                  where: {
                    languageCode: userLang,
                  },
                },
              },
            },
          },
        },
        OrderPayment: true,
        resturant: {
          select: {
            id: true,
            name: true,
            location: true,
            files: {
              select: {
                id: true,
                media: true,
              },
            },
          },
        },
        // FIXED: Using matching relation names from your schema
        Profiles_Orders_userIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            language: true,
          },
        },
        Profiles_Orders_driverIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    // 3. Structural mapping for safe processing downstream
    // This remaps the long relation strings back into clean 'user' and 'driver' objects
    const formattedOrder = {
      ...updatedOrder,
      user: updatedOrder.Profiles_Orders_userIdToProfiles,
      driver: updatedOrder.Profiles_Orders_driverIdToProfiles,
    };

    // Clean up original explicit naming keys to minimize socket/response tracking overhead
    delete formattedOrder.Profiles_Orders_userIdToProfiles;
    delete formattedOrder.Profiles_Orders_driverIdToProfiles;

    const serializedOrder = serializeBigInt(formattedOrder);

    const orderIdStr = orderId.toString();
    const userIdStr = serializedOrder.userId.toString();

    // // 4. Socket Events
    // io.to(orderIdStr).emit("foodOrder:arriving", {
    //   orderId: orderIdStr,
    //   status: serializedOrder.orderStatus,
    // });

    // io.to(userIdStr).emit("foodOrder:detail", serializedOrder);

    // 4. Socket Events with detailed tracing logs
    console.log("\n--- Dispatching Real-Time Socket Events ---");
    console.log(`Target Order Room ID: ${orderIdStr}`);
    console.log(`Target Customer Room ID: ${userIdStr}`);

    // Emit event to the general order tracking channel
    console.log(
      `Emitting 'foodOrder:arrivedToCustomer' to room: ${orderIdStr}...`,
    );
    io.to(orderIdStr).emit("foodOrder:arrivedToCustomer", {
      orderId: orderIdStr,
      status: serializedOrder.orderStatus,
    });
    console.log("-> 'foodOrder:ended' event successfully dispatched.");

    console.log("-------------------------------------------\n");

    // 5. Background Notification Dispatch
    try {
      const fcmToken = await getFcmToken(serializedOrder.userId);
      if (fcmToken) {
        await sendFoodOrderUpdatesPushNotification(
          fcmToken,
          serializedOrder.user?.language || "en",
          {
            orderId: orderIdStr,
            restaurantName: serializedOrder.resturant?.name,
            status: "arrivedToCustomer",
          },
        );
      }
    } catch (notifyErr) {
      console.error("Food ended notification queueing error:", notifyErr);
    }

    console.log("================ DRIVER ended END ================\n");

    return responseHandler.success(
      res,
      serializedOrder,
      successCodes.ORDER_STATUS_UPDATED,
    );
  } catch (error) {
    console.error("=============== DRIVER ended ERROR ===============");
    console.error("Message:", error.message);
    console.error("Stack:", error.stack);
    return res.status(500).json({
      success: false,
      message: "Internal server query failure",
      error: error.message,
    });
  }
};

const orderDeliverd = async (req, res) => {
  try {
    console.log(
      "\n================ DRIVER orderDeliverd START ================",
    );
    const rawOrderId = req.params.id;
    const rawDriverId = req.user?.id;

    if (!rawOrderId || !rawDriverId) {
      console.warn(
        `[DriverArriving Check] Missing - Order ID: ${rawOrderId}, Driver ID: ${rawDriverId}`,
      );
      return responseHandler.error(res, errorCodes.BAD_REQUEST);
    }

    const orderId = BigInt(rawOrderId);
    const driverId = BigInt(rawDriverId);
    const userLang = req.user?.language || "en";

    // 1. Fetch to validate existence, owner, and check payment status/methods
    const existingOrder = await prisma.orders.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        driverId: true,
        orderStatus: true,
        OrderPayment: {
          select: {
            paymentStatus: true,
            paymentMethod: true, // adjust naming matching your DB string ('wallet', 'card', 'cash')
          },
        },
      },
    });

    if (!existingOrder) {
      console.warn("Order not found");
      return responseHandler.error(res, errorCodes.ORDER_NOT_FOUND);
    }

    if (existingOrder.driverId?.toString() !== driverId.toString()) {
      console.warn(
        `Unauthorized Driver. Order Driver: ${existingOrder.driverId}, Logged Driver: ${driverId}`,
      );
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    // --- Dynamic Phase Shift Verification ---
    // If paid via wallet/card, seamlessly auto-transition the status up to completed
    let targetStatus = "delivered";
    const paymentInfo = existingOrder.OrderPayment;

    if (
      paymentInfo &&
      paymentInfo.paymentStatus === "paid" &&
      (paymentInfo.paymentMethod === "wallet" ||
        paymentInfo.paymentMethod === "card")
    ) {
      console.log(
        `[Payment Verify] Auto-completing order: Method (${paymentInfo.paymentMethod}) is Pre-Paid.`,
      );
      targetStatus = "completed";
    }

    console.log(`Updating order status to: ${targetStatus.toUpperCase()}...`);

    // 2. Perform update using correct relation fields from your Prisma Schema
    const updatedOrder = await prisma.orders.update({
      where: { id: orderId },
      data: { orderStatus: targetStatus },
      include: {
        items: {
          include: {
            selectedVariants: {
              include: {
                menuVariant: true,
              },
            },
            menu: {
              include: {
                translations: {
                  where: {
                    languageCode: userLang,
                  },
                },
              },
            },
          },
        },
        OrderPayment: true,
        resturant: {
          select: {
            id: true,
            name: true,
            location: true,
            files: {
              select: {
                id: true,
                media: true,
              },
            },
          },
        },
        Profiles_Orders_userIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            language: true,
          },
        },
        Profiles_Orders_driverIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    // 3. Structural mapping for safe processing downstream
    const formattedOrder = {
      ...updatedOrder,
      user: updatedOrder.Profiles_Orders_userIdToProfiles,
      driver: updatedOrder.Profiles_Orders_driverIdToProfiles,
    };

    delete formattedOrder.Profiles_Orders_userIdToProfiles;
    delete formattedOrder.Profiles_Orders_driverIdToProfiles;

    const serializedOrder = serializeBigInt(formattedOrder);
    const orderIdStr = orderId.toString();
    const userIdStr = serializedOrder.userId.toString();

    // 4. Socket Events with detailed tracing logs
    console.log("\n--- Dispatching Real-Time Socket Events ---");

    // Always dispatch delivered update
    console.log(`Emitting 'foodOrder:delivered' to room: ${orderIdStr}...`);
    io.to(orderIdStr).emit("foodOrder:delivered", {
      orderId: orderIdStr,
      status: targetStatus, // Reflects final state ('delivered' or 'completed')
    });

    // Fire complete socket event if state shifted
    if (targetStatus === "completed") {
      console.log(`Emitting 'foodOrder:completed' to room: ${orderIdStr}...`);
      io.to(orderIdStr).emit("foodOrder:completed", {
        orderId: orderIdStr,
        status: "completed",
      });
    }

    // io.to(userIdStr).emit("foodOrder:detail", serializedOrder);
    console.log("-------------------------------------------\n");

    // 5. Background Notification Dispatch
    try {
      const fcmToken = await getFcmToken(serializedOrder.userId);
      if (fcmToken) {
        await notificationQueue.add(
          "fcm-food-order-notification",
          {
            fcmToken,
            language: serializedOrder.user?.language || "en",
            orderId: orderIdStr,
            status: serializedOrder.orderStatus, // Reflects structural database value
            restaurantName: serializedOrder.resturant?.name,
            driverName:
              `${serializedOrder.driver?.firstName || ""} ${serializedOrder.driver?.lastName || ""}`.trim(),
          },
          {
            jobId: `food-status-${targetStatus}-${orderIdStr}-${Date.now()}`,
            removeOnComplete: true,
            removeOnFail: false,
          },
        );
      }
    } catch (notifyErr) {
      console.error("Food notification queueing error:", notifyErr);
    }

    console.log("================ DRIVER ended END ================\n");

    return responseHandler.success(
      res,
      serializedOrder,
      successCodes.ORDER_STATUS_UPDATED,
    );
  } catch (error) {
    console.error("=============== DRIVER ended ERROR ===============");
    console.error("Message:", error.message);
    return res.status(500).json({
      success: false,
      message: "Internal server query failure",
      error: error.message,
    });
  }
};

const completed = async (req, res) => {
  try {
    console.log("\n================ DRIVER completed START ================");
    const rawOrderId = req.params.id;
    const rawDriverId = req.user?.id;

    if (!rawOrderId || !rawDriverId) {
      console.warn(
        `[DriverArriving Check] Missing - Order ID: ${rawOrderId}, Driver ID: ${rawDriverId}`,
      );
      return responseHandler.error(res, errorCodes.BAD_REQUEST);
    }

    const orderId = BigInt(rawOrderId);
    const driverId = BigInt(rawDriverId);
    const userLang = req.user?.language || "en";

    // 1. Fetch to validate existence and owner
    const existingOrder = await prisma.orders.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        driverId: true,
        orderStatus: true,
      },
    });

    if (!existingOrder) {
      console.warn("Order not found");
      return responseHandler.error(res, errorCodes.ORDER_NOT_FOUND);
    }

    // Safe BigInt comparison using strings
    if (existingOrder.driverId?.toString() !== driverId.toString()) {
      console.warn(
        `Unauthorized Driver. Order Driver: ${existingOrder.driverId}, Logged Driver: ${driverId}`,
      );
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    console.log(
      "Updating order status to ARRIVING and including explicit schema relations...",
    );

    // 2. Perform update using correct relation fields from your Prisma Schema
    const updatedOrder = await prisma.orders.update({
      where: { id: orderId },
      data: { orderStatus: "completed" },
      include: {
        items: {
          include: {
            selectedVariants: {
              include: {
                menuVariant: true,
              },
            },
            menu: {
              include: {
                translations: {
                  where: {
                    languageCode: userLang,
                  },
                },
              },
            },
          },
        },
        OrderPayment: true,
        resturant: {
          select: {
            id: true,
            name: true,
            location: true,
            files: {
              select: {
                id: true,
                media: true,
              },
            },
          },
        },
        // FIXED: Using matching relation names from your schema
        Profiles_Orders_userIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            language: true,
          },
        },
        Profiles_Orders_driverIdToProfiles: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    // 3. Structural mapping for safe processing downstream
    // This remaps the long relation strings back into clean 'user' and 'driver' objects
    const formattedOrder = {
      ...updatedOrder,
      user: updatedOrder.Profiles_Orders_userIdToProfiles,
      driver: updatedOrder.Profiles_Orders_driverIdToProfiles,
    };

    // Clean up original explicit naming keys to minimize socket/response tracking overhead
    delete formattedOrder.Profiles_Orders_userIdToProfiles;
    delete formattedOrder.Profiles_Orders_driverIdToProfiles;

    const serializedOrder = serializeBigInt(formattedOrder);

    const orderIdStr = orderId.toString();
    const userIdStr = serializedOrder.userId.toString();

    // // 4. Socket Events
    // io.to(orderIdStr).emit("foodOrder:arriving", {
    //   orderId: orderIdStr,
    //   status: serializedOrder.orderStatus,
    // });

    // io.to(userIdStr).emit("foodOrder:detail", serializedOrder);

    // 4. Socket Events with detailed tracing logs
    console.log("\n--- Dispatching Real-Time Socket Events ---");
    console.log(`Target Order Room ID: ${orderIdStr}`);
    console.log(`Target Customer Room ID: ${userIdStr}`);

    // Emit event to the general order tracking channel
    console.log(`Emitting 'foodOrder:completed' to room: ${orderIdStr}...`);
    io.to(orderIdStr).emit("foodOrder:completed", {
      orderId: orderIdStr,
      status: serializedOrder.orderStatus,
    });
    console.log("-> 'foodOrder:ended' event successfully dispatched.");

    console.log("-------------------------------------------\n");

    // 5. Background Notification Dispatch
    try {
      const fcmToken = await getFcmToken(serializedOrder.userId);
      if (fcmToken) {
        await notificationQueue.add(
          "fcm-food-order-notification",
          {
            fcmToken,
            language: serializedOrder.user?.language || "en",
            orderId: orderIdStr,
            status: serializedOrder.orderStatus,
            restaurantName: serializedOrder.resturant?.name,
            driverName:
              `${serializedOrder.driver?.firstName || ""} ${serializedOrder.driver?.lastName || ""}`.trim(),
          },
          {
            jobId: `food-arriving-${orderIdStr}-${Date.now()}`,
            removeOnComplete: true,
            removeOnFail: false,
          },
        );
      }
    } catch (notifyErr) {
      console.error("Food ended notification queueing error:", notifyErr);
    }

    console.log("================ DRIVER completed END ================\n");

    return responseHandler.success(
      res,
      serializedOrder,
      successCodes.ORDER_STATUS_UPDATED,
    );
  } catch (error) {
    console.error("=============== DRIVER ended ERROR ===============");
    console.error("Message:", error.message);
    console.error("Stack:", error.stack);
    return res.status(500).json({
      success: false,
      message: "Internal server query failure",
      error: error.message,
    });
  }
};

export default {
  createBrand,
  updateBrand,
  getAllBrands,
  getBrands,
  getBrandById,
  deleteBrand,
  createRestaurantCategory,
  createVehicleCategory,
  deleteRestaurantCategory,
  getAllVehicleTypesByCategory,
  getAllrestaurantMainCategories,
  createVehicleTypeWithPricing,
  getAllVehicleTypesWithPricing,
  vehicleUpdateWithPricing,
  getVehicleTypeByID,
  deleteVehicleType,
  vehicleTypeEnable,
  vehicleTypeDisable,
  getRestaurantVehicleById,
  getAllRestaurantVehicles,
  createRestaurantVehicle,
  createVehicle,
  getUserVehicles,
  getVehicleById,
  getAllVehiclesForAdmin,
  updateVehicle,
  deleteVehicle,
  approveVehicle,
  rejectVehicle,
  createDocument,
  createMultipleDocuments,
  updateDocument,
  approveDocument,
  rejectDocument,
  deleteDocument,
  getAllDriverDocuments,
  createRestaurantMainCategory,
  updateResturantCategory,
  editRestaurantCategory,
  getAllrestaurantMainSubCategories,
  createResturantOwnerWithDetails,
  editResturantOwnerDetails,
  getResturantOwnerDetailsByAuthId,
  getAllRegisteredRestaurants,
  getRestaurantMainCategoryById,
  getRestaurantCategoryById,
  createRestaurantMenu,
  editRestaurantMenu,
  getRestaurantMenuById,
  getOwnMenuList,
  editResturantOwnerDetailsForUSer,
  setAvailabilityOfDish,
  getRestaurantById,
  deleteMenuItem,
  deleteRestaurantmainCategory,
  getMenuListOfRestaurant,
  approveByAdmin,
  addCalculated,
  editCalculated,
  getCalculatedById,
  addOrder,
  editOrder,
  getOrderById,
  getAllOrders,
  getAllOrdersForRestaurant,
  updateOrderStatus,
  completeOrder,
  getRestaurantFinanceData,
  editRestaurantBankDetails,
  createRestaurantBankDetails,
  getRestaurantBankDetails,
  getAllBankDetails,
  getUserOrdersHistory,
  createRestaurantWithdrawRequest,
  updateWithdrawRequestStatus,
  getAllWithdrawRequests,
  deleteBankDetails,
  getRestaurantDashboardStats,
  getUserCartDetails,
  decreaseCartItemQuantity,
  clearUserCart,
  createCouponForRestaurant,
  getRestaurantCoupons,
  getAllCouponsForAdmin,
  createPromotion,
  getAllPromotions,
  getPromotionById,
  getPromotionsByType,
  editPromotion,
  deletePromotion,
  getCouponById,
  updateCoupon,
  deleteCupon,
  getRestaurantEarnings,
  getRestaurantCommissions,
  getRestaurantDashboardSummary,
  getRestaurantTopItems,
  getRestaurantSalesByCategory,
  getRestaurantCustomerSegments,
  addRestaurantReview,
  getRestaurantReviews,
  getAdminDashboardOverview,
  getAdminCommissionHistory,
  validateCouponForRestaurant,
  updateRestaurantAvailability,
  getRestaurantNotifications,
  getRestaurantNotificationCount,
  markNotificationsAsRead,
  acceptFoodOrder,
  payOrderFare,
  handleOrderCardPayment,
  cancelRequestedOrder,
  getOrderDetailById,
  modifyOrderApi,
  // handleOrderModifyCardPayment
  createAttribute,
  getAttributes,
  deleteAttribute,
  updateAttribute,
  getActiveOrder,
  driverArriving,
  driverArrivedToResturent,
  startOrder,
  endOrder,
  arrivingToCustomer,
  arrivedToCustomer,
  orderDeliverd,
  completed,
};
