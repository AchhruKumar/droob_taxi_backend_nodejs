import errorCodes from "#utils/errorCodes.js";
import successCodes from "#utils/successCodes.js";
import responseHandler from "#utils/responseHandler.js";
import prisma from "../../database/db.js";
import handleZodErrors from "#utils/errorHandler.js";
import generateSnowflakeID from "#utils/snowflake.cjs";
import { addressSchema } from "./address.validation.js";

// Create a Saved Address
// const createAddress = async (req, res) => {
//     try {
//       const userId = BigInt(req.user.id);
//       const { title, address, latitude, longitude, type } = addressSchema.parse(req.body);

//       const savedAddress = await prisma.savedAddresses.create({
//         data: {
//           userId,
//           title,
//           address,
//           latitude,
//           longitude,
//           type:type?.toLowerCase(),
//         },
//       });

//       return responseHandler.success(res,savedAddress,successCodes.ADDRESS_CREATED);
//     } catch (error) {
//       return handleZodErrors(res, error);
//     }
//   };

const createAddress = async (req, res) => {
  try {
    const userId = BigInt(req.user.id);

    // 1. Parse the incoming request body using your updated Zod schema
    const {
      title,
      address,
      latitude,
      longitude,
      type,
      buildingNumber,
      unitNumber,
      landmark,
      notes,
      isPrimary,
    } = addressSchema.parse(req.body);

    // 2. Use a transaction to safely handle the "Set as primary" logic
    const savedAddress = await prisma.$transaction(async (tx) => {
      // If this new address is being set as primary, reset all existing ones first
      if (isPrimary) {
        await tx.savedAddresses.updateMany({
          where: { userId },
          data: { isPrimary: false },
        });
      }

      // Create the new address record
      return await tx.savedAddresses.create({
        data: {
          userId,
          title,
          address,
          latitude,
          longitude,
          type: type?.toLowerCase(),
          buildingNumber,
          unitNumber,
          landmark,
          notes,
          isPrimary: !!isPrimary, // Force boolean type
        },
      });
    });

    // 3. Return the response (BigInt serialization handled by your global handler/interceptor)
    return responseHandler.success(
      res,
      savedAddress,
      successCodes.ADDRESS_CREATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Get User Addresses with Optional Filter
const getUserAddresses = async (req, res) => {
  try {
    const { type } = req.query;
    const filter = { userId: req.user.id };

    if (type) {
      if (!["home", "work", "other"].includes(type.toLowerCase())) {
        return responseHandler.error(res, errorCodes.INVALID_ADDRESS_TYPE);
      }
      filter.type = type.toUpperCase();
    }

    const addresses = await prisma.savedAddresses.findMany({
      where: filter,
      select: {
        id: true,
        userId: true,
        title: true,
        address: true,
        latitude: true,
        longitude: true,
        type: true,
        buildingNumber: true,
        unitNumber: true,
        landmark: true,
        notes: true,
        isPrimary: true,
      },
    });

    // Sort in memory: places isPrimary: true at the top of the array
    const sortedAddresses = addresses.sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0));

    return responseHandler.success(
      res,
      sortedAddresses,
      successCodes.ADDRESSES_FETCHED,
    );
  } catch (error) {
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const updateAddress = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = BigInt(req.user.id); // Ensure BigInt comparison type matches your schema

    // 1. Destructure ALL the new fields from the parsed request
    const {
      title,
      address,
      latitude,
      longitude,
      type,
      typeCustom,
      buildingNumber,
      unitNumber,
      landmark,
      notes,
      isPrimary,
    } = addressSchema.partial().parse(req.body);

    // 2. Wrap inside a transaction to safely handle the primary address toggle
    const updatedAddress = await prisma.$transaction(async (tx) => {
      // If this address is being updated to primary, reset the others first
      if (isPrimary === true) {
        await tx.savedAddresses.updateMany({
          where: { userId },
          data: { isPrimary: false },
        });
      }

      // Update the specific record with all incoming fields
      return await tx.savedAddresses.update({
        where: { id: BigInt(id) },
        data: {
          title,
          address,
          latitude,
          longitude,
          type: type?.toLowerCase(),
          buildingNumber,
          unitNumber,
          landmark,
          notes,
          isPrimary,
        },
        // Optional: Include typeCustom here if you want it returned in the response selection
        select: {
          id: true,
          userId: true,
          title: true,
          address: true,
          latitude: true,
          longitude: true,
          type: true,
          buildingNumber: true,
          unitNumber: true,
          landmark: true,
          notes: true,
          isPrimary: true,
        },
      });
    });

    return responseHandler.success(
      res,
      updatedAddress,
      successCodes.ADDRESS_UPDATED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Delete a Saved Address
const deleteAddress = async (req, res) => {
  try {
    const { id } = req.params;
    const targetId = BigInt(id);

    // 1. Fetch the address first to check its primary status
    const address = await prisma.savedAddresses.findUnique({
      where: { id: targetId },
      select: { isPrimary: true },
    });

    // 2. If address doesn't exist, return 404
    if (!address) {
      return responseHandler.error(res, errorCodes.ADDRESS_NOT_FOUND);
    }

    // 3. Block deletion if it is marked as the primary address
    if (address.isPrimary) {
      return responseHandler.error(
        res,
        errorCodes.PRIMARY_ADDRESS_DELETE_ERROR, // Or your custom code like "CANNOT_DELETE_PRIMARY"
      );
    }

    // 4. Safe to delete since it's a secondary address
    await prisma.savedAddresses.delete({
      where: { id: targetId },
    });

    return responseHandler.success(res, null, successCodes.ADDRESS_DELETED);
  } catch (error) {
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

// Fetch All Addresses (Admin Only) with Pagination
const getAllAddressesAdmin = async (req, res) => {
  try {
    // if (!req.user.isAdmin) return responseHandler.error(res, errorCodes.UNAUTHORIZED);

    const { page = 1, limit = 10 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const addresses = await prisma.savedAddresses.findMany({
      skip,
      take: parseInt(limit),
    });

    const total = await prisma.savedAddresses.count();
    return responseHandler.success(
      res,
      {
        addresses,
        total,
        totalPages: Math.ceil(total / limit),
        page: Number(page),
        limit: Number(limit),
      },
      successCodes.ADDRESSES_FETCHED,
    );
  } catch (error) {
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

export default {
  createAddress,
  updateAddress,
  deleteAddress,
  getUserAddresses,
  getAllAddressesAdmin,
};
