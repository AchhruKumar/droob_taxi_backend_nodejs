import handleZodErrors from "#utils/errorHandler.js";
import responseHandler from "#utils/responseHandler.js";
import prisma from "../../database/db.js";
import successCodes from "#utils/successCodes.js";
import errorCodes from "#utils/errorCodes.js";
import CustomError from "#utils/customError.js";
import { notificationQueue } from "../../queues/index.js";

// const getWalletBalance = async (req, res) => {
//     try {
//         const { id, authId } = req.user;

//         const wallet = await prisma.wallets.findUnique({
//             where: { userId: id },
//             select: {
//                 id: true,
//                 balance: true,
//                 currency: true
//             }
//         });

//         if (!wallet) {
//             return responseHandler.error(res, errorCodes.WALLET_NOT_FOUND);
//         }

//         if (wallet.balance >= 0) {

//             await prisma.auth.update({
//                 where: {
//                     id: BigInt(authId)
//                 },
//                 data: {
//                     isSuspended: false
//                 }

//             })
//         }

//         return responseHandler.success(res, wallet, successCodes.WALLET_FETCHED);
//     } catch (error) {
//         return responseHandler.error(res, errorCodes.SERVER_ERROR);
//     }
// };

const getWalletBalance = async (req, res) => {
  try {
    const { id, authId } = req.user;

    const wallet = await prisma.wallets.findUnique({
      where: { userId: id },
      select: {
        id: true,
        balance: true,
        currency: true,
      },
    });

    if (!wallet) {
      return responseHandler.error(res, errorCodes.WALLET_NOT_FOUND);
    }

    // Round balance to 2 decimal places
    const roundedBalance = Number(wallet.balance.toFixed(2));

    // If balance is non-negative, ensure account is not suspended
    if (roundedBalance >= 0) {
      await prisma.auth.update({
        where: { id: BigInt(authId) },
        data: { isSuspended: false },
      });
    }
    return responseHandler.success(
      res,
      {
        ...wallet,
        balance: roundedBalance.toFixed(2), // ✅ converts to string
      },
      successCodes.WALLET_FETCHED,
    );
  } catch (error) {
    console.error("Error fetching wallet balance:", error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const requestWithdrawal = async (req, res) => {
  try {
    const { id } = req.user;
    const { amount, bankAccountId } = req.body;

    const wallet = await prisma.wallets.findUnique({
      where: { userId: id },
      select: {
        id: true,
        userDriver: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
      },
    });
    const existingWithdraw = await prisma.walletWithdrawals.findFirst({
      where: {
        walletId: wallet.id,
        status: "pending",
      },
    });

    if (existingWithdraw) {
      return responseHandler.error(
        res,
        errorCodes.PENDING_WITHDRAWAL_ALREADY_EXISTS,
      );
    }

    if (!wallet) {
      return responseHandler.error(res, errorCodes.WALLET_NOT_FOUND);
    }

    if (wallet.balance < amount) {
      return responseHandler.error(res, errorCodes.INSUFFICIENT_FUNDS);
    }

    await prisma.walletWithdrawals.create({
      data: {
        walletId: wallet.id,
        userId: id,
        amount,
        bankAccountId,
        status: "pending",
      },
    });

    try {
      const capitalize = (str) =>
        str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
      const firstName = capitalize(wallet.userDriver.firstName);
      const lastName = capitalize(wallet.userDriver.lastName);

      const payload = {
        service: "payout",
        translations: [
          {
            languageCode: "en",
            title: `${firstName} ${lastName} requested a payout of ${amount}`,
          },
          {
            languageCode: "ar",
            title: `${firstName} ${lastName} طلب سحب مبلغ ${amount}`,
          },
        ],
      };

      await notificationQueue.add("notify-admin", payload, {
        jobId: `admin-withdraw-${Date.now()}`,
      });
    } catch (notifyErr) {
      console.warn("withdraw notification error", notifyErr.message);
    }

    return responseHandler.success(res, successCodes.WITHDRAWAL_REQUESTED);
  } catch (error) {
    console.error(error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const approveWithdrawal = async (req, res) => {
  try {
    const { withdrawalId } = req.body;

    const withdrawal = await prisma.walletWithdrawals.findUnique({
      where: { id: withdrawalId },
      include: { wallet: true },
    });
    console.log("withdrawal", withdrawal);

    if (!withdrawal)
      return responseHandler.error(res, errorCodes.WALLET_NOT_FOUND);
    if (withdrawal.status !== "pending")
      return responseHandler.error(res, errorCodes.ALREADY_PROCESSED);

    await prisma.$transaction(async (prisma) => {
      const wallet = await prisma.wallets.findUnique({
        where: { id: withdrawal.walletId },
        select: { balance: true },
      });

      if (wallet.balance < withdrawal.amount) {
        // ❌ Just update status (no transaction created)
        await prisma.walletWithdrawals.update({
          where: { id: withdrawalId },
          data: { status: "rejected" },
        });

        return responseHandler.success(res, successCodes.WITHDRAWAL_REJECTED);
      }

      await handleWalletTransaction({
        walletId: withdrawal.walletId,
        withdrawalId: withdrawal.id,
        amount: withdrawal.amount,
        transactionType: "debit",
        source: "wallet_withdraw",
        tx: prisma,
      });

      // 3️⃣ Update withdrawal status
      await prisma.walletWithdrawals.update({
        where: { id: withdrawalId },
        data: { status: "approved" },
      });

      // await prisma.wallets.update({
      //     where: { id: withdrawal.walletId },
      //     data: { balance: { decrement: withdrawal.amount } },
      // });

      // await prisma.walletTransactions.create({
      //     data: {
      //         walletId: withdrawal.walletId,
      //         amount: withdrawal.amount,
      //         transactionType: "debit",
      //         source: "wallet_withdraw",
      //         status: "completed",
      //     }
      // });
    });

    return responseHandler.success(res, successCodes.WITHDRAWAL_APPROVED);
  } catch (error) {
    console.log("error", error);
    return responseHandler.error(res, error);
  }
};

const rejectWithdrawal = async (req, res) => {
  try {
    const { withdrawalId } = req.body;

    const withdrawal = await prisma.walletWithdrawals.findUnique({
      where: { id: withdrawalId },
    });

    if (!withdrawal)
      return responseHandler.error(res, errorCodes.WITHDRAWAL_NOT_FOUND);
    if (withdrawal.status !== "pending")
      return responseHandler.error(res, errorCodes.ALREADY_PROCESSED);

    // ❌ Just update status (no transaction created)
    await prisma.walletWithdrawals.update({
      where: { id: withdrawalId },
      data: { status: "rejected" },
    });

    return responseHandler.success(res, successCodes.WITHDRAWAL_REJECTED);
  } catch (error) {
    console.error(error);
    return responseHandler.error(res, errorCodes.SERVER_ERROR);
  }
};

const getAllWithdrawals = async (req, res) => {
  try {
    const {
      search = "",
      page = 1,
      limit = 10,
      sortBy = "createdAt",
      sortOrder = "desc",
      status,
    } = req.query;

    const skip = (Number(page) - 1) * Number(limit);

    // Build filters
    const filters = {
      ...(status && { status }),
      ...(search && {
        AND: search
          .trim()
          .split(/\s+/)
          .map((word) => ({
            OR: [
              { user: { firstName: { contains: word, mode: "insensitive" } } },
              { user: { lastName: { contains: word, mode: "insensitive" } } },
            ],
          })),
      }),
    };

    // Use Prisma transaction for performance optimization
    const [withdrawals, total] = await prisma.$transaction([
      prisma.walletWithdrawals.findMany({
        where: filters,
        skip,
        take: Number(limit),
        orderBy: { [sortBy]: sortOrder },
        include: {
          user: true, // Include user profile
          bank: true, // Include bank details
        },
      }),
      prisma.walletWithdrawals.count({ where: filters }),
    ]);

    // If no withdrawals found
    if (withdrawals.length === 0) {
      return responseHandler.error(res, errorCodes.WITHDRAWAL_NOT_FOUND);
    }

    return responseHandler.success(
      res,
      {
        withdrawals,
        total,
        totalPages: Math.ceil(total / Number(limit)),
        page: Number(page),
        limit: Number(limit),
      },
      successCodes.WITHDRAWALS_FETCHED,
    );
  } catch (error) {
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getWalletWithdrawals = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      sortBy = "createdAt",
      sortOrder = "desc",
      status,
    } = req.query;
    const { id: walletId } = req.params;
    console.log("walletWithDrawl", walletId);
    const skip = (Number(page) - 1) * Number(limit);

    // Build filters
    const filters = {
      walletId: BigInt(walletId),
      ...(status && { status }),
    };

    // Use Prisma transaction for performance optimization
    const [withdrawals, total] = await prisma.$transaction([
      prisma.walletWithdrawals.findMany({
        where: filters,
        skip,
        take: Number(limit),
        orderBy: { [sortBy]: sortOrder },
        select: {
          id: true,
          amount: true,
          status: true,
          adminId: true,
          createdAt: true,
          updatedAt: true,
          bank: {
            select: {
              id: true,
              bankName: true,
              bankCode: true,
            },
          },
        },
      }),
      prisma.walletWithdrawals.count({ where: filters }),
    ]);

    // If no withdrawals found
    // if (withdrawals.length === 0) {
    //     return responseHandler.error(res, errorCodes.WITHDRAWAL_NOT_FOUND);
    // }

    return responseHandler.success(
      res,
      {
        withdrawals,
        total,
        totalPages: Math.ceil(total / Number(limit)),
        page: Number(page),
        limit: Number(limit),
      },
      successCodes.WITHDRAWALS_FETCHED,
    );
  } catch (error) {
    console.log(error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getAllTransactionsOfWallet = async (req, res) => {
  try {
    const { id, role } = req.user;
    const {
      transactionType,
      status,
      paymentMethod,
      page = 1,
      limit = 10,
      sortBy = "createdAt",
      sortOrder = "desc",
    } = req.query;

    const { id: walletId } = req.params;

    // Validate input
    const wallet = await prisma.wallets.findUnique({
      where: { userId: BigInt(id) },
      select: { id: true },
    });

    if (!wallet) {
      return responseHandler.error(res, errorCodes.WALLET_NOT_FOUND);
    }

    const filters = {
      walletId: BigInt(wallet.id),
      ...(transactionType && { transactionType }),
      ...(status && { status }),
      ...(paymentMethod && { paymentMethod }),
    };

    const skip = (Number(page) - 1) * Number(limit);

    const [transactions, total] = await prisma.$transaction([
      prisma.walletTransactions.findMany({
        where: {
          ...filters,
          amount: {
            gt: 0,
          },
        },
        skip,
        take: Number(limit),
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.walletTransactions.count({ where: filters }),
    ]);

    return responseHandler.success(
      res,
      {
        transactions: transactions.length === 0 ? [] : transactions,
        total,
        totalPages: Math.ceil(total / Number(limit)),
        page: Number(page),
        limit: Number(limit),
      },
      successCodes.TRANSACTIONS_FETCHED,
    );
  } catch (error) {
    return responseHandler.error(res, error);
  }
};

const addMoney = async (body) => {
  try {
    const { userId, amount, transactionId, tran_status } = body;

    return await prisma.$transaction(async (txn) => {
      const profile = await txn.profiles.findUnique({
        where: {
          id: BigInt(userId),
        },
        select: {
          id: true,
          authId: true,
        },
      });

      if (!profile) {
        throw new Error("Profile not found");
      }

      let updatedWallet;

      const wallet = await prisma.wallets.findFirst({
        where: {
          userId: BigInt(userId),
        },
      });

      if (!wallet) {
        throw new Error("Wallet not found");
      }

      if (tran_status == "A" || tran_status == "paid") {
        updatedWallet = await txn.wallets.update({
          where: {
            id: BigInt(wallet.id),
            userId: BigInt(userId),
          },
          data: {
            balance: {
              increment: parseFloat(amount),
            },
          },
        });

        await txn.auth.update({
          where: {
            id: BigInt(profile.authId),
          },
          data: {
            isWalletBalanceLow: false,
          },
        });

        await successWalletTopup(txn, {
          walletId: wallet.id,
          transactionId,
          amount: parseFloat(amount),
          status: "completed",
        });
      } else {
        await failedWalletTopup(txn, {
          walletId: wallet.id,
          transactionId,
          amount: parseFloat(amount),
          status: "failed",
        });
      }

      console.log("updated");

      return { ...updatedWallet };
    });
  } catch (error) {
    console.log("Add payment to wallet error : ", error);
    return error;
  }
};

const successWalletTopup = async (txn, data) => {
  try {
    const walletTransaction = await txn.walletTransactions.create({
      data: {
        walletId: BigInt(data.walletId),
        amount: data.amount,
        paymentMethod: "card",
        status: data.status,
        source: "wallet_topup",
        transactionType: "credit",
        transactionId: data.transactionId,
      },
    });

    return walletTransaction;
  } catch (error) {
    throw new CustomError(500, error.message);
  }
};

const failedWalletTopup = async (txn, data) => {
  try {
    const walletTransaction = await txn.walletTransactions.create({
      data: {
        walletId: BigInt(data.walletId),
        amount: data.amount,
        paymentMethod: "card",
        status: data.status,
        source: "wallet_topup",
        transactionType: "credit",
        transactionId: data.transactionId,
      },
    });

    return walletTransaction;
  } catch (error) {
    throw new CustomError(500, error.message);
  }
};

// Helper Wallet Transaction Function

const handleWalletTransaction = async ({
  walletId,
  withdrawalId,
  amount,
  transactionType,
  source,
  paymentMethod = null,
  transactionId = null,
  rideId = null,
  tx = null,
}) => {
  console.log(
    "transactionType",
    transactionType,
    amount,
    source,
    paymentMethod,
    transactionId,
    rideId,
  );
  if (!walletId || !amount || isNaN(amount)) {
    throw new CustomError(errorCodes.WALLET_INVALID_INPUT);
  }

  const prismaClient = tx || prisma;

  let wallet;

  wallet = await prismaClient.wallets.findUnique({
    where: { id: walletId },
    select: { balance: true },
  });

  if (!wallet) throw new CustomError(errorCodes.WALLET_NOT_FOUND);

  let transactionStatus = "completed";

  // Check for insufficient funds
  console.log(
    "transactionType0001",
    transactionType === "debit" &&
      parseFloat(wallet.balance) < parseFloat(amount),
    parseFloat(wallet.balance) < parseFloat(amount),
  );

  if (
    transactionType === "debit" &&
    parseFloat(wallet.balance) < parseFloat(amount)
  ) {
    transactionStatus = "failed";

    const failedTx = await prismaClient.walletTransactions.create({
      data: {
        walletId,
        amount,
        transactionType,
        source,
        paymentMethod,
        transactionId,
        rideId,
        status: transactionStatus,
      },
    });

    await prisma.walletWithdrawals.update({
      where: { id: withdrawalId },
      data: { status: "rejected" },
    });

    throw new CustomError(errorCodes.INSUFFICIENT_FUNDS);
  }

  // Proceed with transaction
  const createAndUpdate = async (db) => {
    const transaction = await db.walletTransactions.create({
      data: {
        walletId,
        amount,
        transactionType,
        source,
        paymentMethod,
        transactionId,
        rideId,
        status: transactionStatus,
      },
    });

    wallet = await db.wallets.update({
      where: { id: walletId },
      data: {
        balance: {
          [transactionType === "credit" ? "increment" : "decrement"]: amount,
        },
      },
    });

    return transaction;
  };

  return tx
    ? createAndUpdate(prismaClient)
    : await prisma.$transaction(createAndUpdate);
};

export default {
  getWalletBalance,
  requestWithdrawal,
  approveWithdrawal,
  rejectWithdrawal,
  getAllWithdrawals,
  getWalletWithdrawals,
  getAllTransactionsOfWallet,
  addMoney,
  handleWalletTransaction,
  failedWalletTopup,
};
