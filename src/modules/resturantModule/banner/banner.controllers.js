import responseHandler from "#utils/responseHandler.js";
import handleZodErrors from "#utils/errorHandler.js";
import successCodes from "#utils/successCodes.js";
import {
  generatePresignedDownloadUrl,
  generatePresignedUploadUrl,
} from "#utils/s3.js";

import errorCodes from "#utils/errorCodes.js";
import prisma from "../../../database/db.js";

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
} from "../restaurant.validation.js";

import { name } from "ejs";
import { redis } from "../../../database/redis.js";
import { trimStringsDeep } from "#utils/common.js";

import { notificationQueue } from "../../../queues/index.js";
import twillio from "#utils/twillio.js";
import { generateHashedPassword } from "#utils/index.js";
import { emailVerifiedTemplate } from "#utils/emailTemplates/emailVerified.js";
import { addrestaurantDetails } from "#utils/emailTemplates/addrestaurantData.js";
import { sendEmail } from "#utils/emailServer.js";
import moment from "moment-timezone";
import axios from "axios";
import { sendFoodOrderUpdatesPushNotification } from "#utils/firebaseFunction.js";

const createOfferBanner = async (req, res) => {
  try {
    const {
      title,
      restaurant_id, // Front-end uses snake_case here
      discount_code,
      start_date,
      end_date,
      is_active,
      image_url,     // Front-end uses image_url
      target_cities,
      target_segments,
    } = req.body;
    
    // 1. Validation using correct payload keys
    if (!title || !restaurant_id || !start_date || !end_date || !image_url) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    // 2. Authorization & Restaurant Context Verification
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

    if (!findUser) {
      return responseHandler.error(res, errorCodes.USER_NOT_FOUND);
    }

    

    // 3. Clean and Parse Raw Frontend Payload Formats
    let parsedCities = target_cities;
    let parsedSegments = target_segments;

    if (typeof target_cities === "string") {
      parsedCities = JSON.parse(target_cities);
    }
    if (typeof target_segments === "string") {
      parsedSegments = JSON.parse(target_segments);
    }

    // 4. Save to Database using Prisma
    const banner = await prisma.offerBanner.create({
      data: {
        title,
        restaurantId: BigInt(restaurant_id), // FIX 2: restaurant_id
        discountCode: discount_code || null,
        startDate: new Date(start_date),     // FIX 3: start_date
        endDate: new Date(end_date),         // FIX 4: end_date
        isActive: String(is_active) === "true", 
        imageUrl: image_url,                 // FIX 5: image_url
        targetCities: parsedCities,
        targetSegments: parsedSegments,
      },
    });

    // 5. Success Response Dispatch
    return responseHandler.success(
      res,
      banner,
      successCodes.OFFER_BANNER_CREATED,
    );
  } catch (error) {
    console.error("Error creating offer banner:", error);
    return handleZodErrors(res, error);
  }
};


export const getOfferBanners = async (req, res) => {
  try {
    const { authId } = req.user;

    // 1. Verify user context and locate their linked restaurant ID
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

    // 2. Fetch all banners created for this specific restaurant
    const banners = await prisma.offerBanner.findMany({
      where: {
        restaurantId: findUser.resturant.id,
      },
      orderBy: {
        createdAt: "desc", // Show newly created banners first
      },
    });

    // 3. FIX BigInt Serialization: Map over rows to safely convert BigInt into Strings
    const serializedBanners = banners.map((banner) => ({
      ...banner,
      id: banner.id.toString(),
      restaurantId: banner.restaurantId.toString(),
    }));

    // 4. Dispatch standard structured success response
    return responseHandler.success(
      res,
      serializedBanners,
      successCodes.RESTAURANT_BANNERS_FETCHED // Ensure this constant exists in your success configuration
    );

  } catch (error) {
    console.error("Error fetching offer banners:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};
export default {
  createOfferBanner,
  getOfferBanners
};
