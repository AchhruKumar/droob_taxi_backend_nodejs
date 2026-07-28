import errorCodes from "#utils/errorCodes.js";
import successCodes from "#utils/successCodes.js";
import responseHandler from "#utils/responseHandler.js";
import prisma from "../../database/db.js";
import handleZodErrors from "#utils/errorHandler.js";
import {
  cardDetailIdSchema,
  paymentCardDetailsSchema,
} from "./card.validation.js";

const createCardDetail = async (req, res) => {
  try {
    const { id: userID } = req.user;
    const userLang = res.locals.lang || "en"; // ✅ add userLang here

    // ✅ Validate & sanitize input
    const validatedData = paymentCardDetailsSchema.parse(req.body);

    const {
      transactionRef,
      name,
      email,
      phone,
      addressLine,
      country,
      city,
      state,
      zipCode,
      expiryMonth,
      expiryYear,
      cardBrand,
      cardLastDigit,
      paymentToken,
    } = validatedData;

    /**
     * 1️⃣ Check duplicate transaction
     */
    const transactionExists = await prisma.paymentCardDetails.findUnique({
      where: { transactionRef },
    });

    if (transactionExists) {
      return responseHandler.error(
        res,
        "Card details already exist for this transaction",
      );
    }

    /**
     * 2️⃣ Check duplicate card for same user
     */
    const cardExists = await prisma.paymentCardDetails.findFirst({
      where: {
        userId: BigInt(userID),
        cardBrand,
        cardLastDigit,
      },
    });

    if (cardExists) {
      return responseHandler.error(
        res,
        "This card is already saved for this user",
      );
    }

    /**
     * 3️⃣ Create card record
     */
    const cardDetail = await prisma.paymentCardDetails.create({
      data: {
        transactionRef,
        name,
        email,
        phone,
        addressLine,
        country,
        city,
        state,
        zipCode,
        cardBrand,
        expiryMonth,
        expiryYear,
        cardLastDigit,
        paymentToken,
        userId: BigInt(userID),
      },
    });

    return responseHandler.success(
      res,
      cardDetail,
      successCodes.CARD_CREATE.message,
    );
  } catch (error) {
    console.error("createCardDetail error:", error);

    // Zod validation error
    if (error.name === "ZodError") {
      return responseHandler.error(res, error.errors[0].message);
    }

    return responseHandler.error(res, errorCodes.SERVER_ERROR.message);
  }
};

// const createCardDetail = async (req, res) => {
//   try {
//     const { id: userID } = req.user;

//     const {
//       transactionRef,
//       name,
//       email,
//       phone,
//       addressLine,
//       country,
//       city,
//       state,
//       zipCode,
//       expiryMonth,
//       expiryYear,
//       cardBrand,
//       cardLastDigit,
//       payment_token,
//     } = req.body;

//     const validatedData = paymentCardDetailsSchema.partial().parse(req.body);

//     const existingCard = await prisma.paymentCardDetails.findUnique({
//       where: { transactionRef },
//     });

//     if (existingCard) {
//       return responseHandler.error(
//         res,
//         "Card details already exist for this transaction",
//       );
//     }

//     const cardDetail = await prisma.paymentCardDetails.create({
//       data: {
//         transactionRef,
//         name,
//         email,
//         phone,
//         addressLine,
//         country,
//         city,
//         state,
//         zipCode,
//         cardBrand,
//         expiryMonth,
//         expiryYear,
//         cardLastDigit,
//         userId: BigInt(userID),
//         payment_token,
//       },
//     });

//     return responseHandler.success(
//       res,
//       cardDetail,
//       successCodes.CARD_CREATE.message,
//     );
//   } catch (error) {
//     console.error("createCardDetail error:", error);
//     return responseHandler.error(res, errorCodes.SERVER_ERROR.message);
//   }
// };

// Get all bank accounts
// const getCardList = async (req, res) => {
//   const { id: userID } = req.user;

//   try {
//     let { page = 1, limit = 10 } = req.query;
//     page = parseInt(page);
//     limit = parseInt(limit);
//     const skip = (page - 1) * limit;

//     const cardList = await prisma.PaymentCardDetails.findMany({
//       skip,
//       take: limit,
//       orderBy: { createdAt: "desc" },
//     });

//     const total = await prisma.PaymentCardDetails.count();

//     return responseHandler.success(
//       res,
//       {
//         cardList,
//         total,
//         totalPages: Math.ceil(total / limit),
//         page: Number(page),
//         limit: Number(limit),
//       },
//       successCodes.CARD_DATA_FETCHED,
//     );
//   } catch (error) {
//     return handleZodErrors(res, error);
//   }
// };


const getCardList = async (req, res) => {
  const { id: userID } = req.user;

  try {
    let { page = 1, limit = 10 } = req.query;
    page = parseInt(page);
    limit = parseInt(limit);

    const skip = (page - 1) * limit;

    const cardList = await prisma.PaymentCardDetails.findMany({
      where: {
        userId: userID,   // 👈 filter by user
      },
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
    });

    const total = await prisma.PaymentCardDetails.count({
      where: {
        userId: userID,   // 👈 same filter for count
      },
    });

    return responseHandler.success(
      res,
      {
        cardList,
        total,
        totalPages: Math.ceil(total / limit),
        page: Number(page),
        limit: Number(limit),
      },
      successCodes.CARD_DATA_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};


const deleteCard = async (req, res) => {
  try {
    const { id } = cardDetailIdSchema.parse(req.params);

    await prisma.PaymentCardDetails.delete({ where: { id: BigInt(id) } });

    return responseHandler.success(res, successCodes.CARD_DELETED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

export default {
  createCardDetail,
  getCardList,
  deleteCard,
};
