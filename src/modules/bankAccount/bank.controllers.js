import errorCodes from "#utils/errorCodes.js";
import successCodes from "#utils/successCodes.js";
import responseHandler from "#utils/responseHandler.js";
import prisma from "../../database/db.js";
import { bankAccountSchema, bankAccountIdSchema } from "./bank.validation.js";
import handleZodErrors from "#utils/errorHandler.js";

// Create a new bank account
const createBankAccount = async (req, res) => {
    try {

        const { id: driverId, authId } = req.user;

        const validatedData = bankAccountSchema.partial().parse(req.body);

        // Ensure the account number is unique
        const existingAccount = await prisma.bankAccounts.findUnique({
            where: { accountNumber: validatedData.accountNumber },
        });

        if (existingAccount) {
            return responseHandler.error(res, errorCodes.ACCOUNT_ALREADY_EXISTS);
        }

        const existingBankAccount = await prisma.bankAccounts.findFirst({
            where: {
                driverId: BigInt(driverId),
            },
        });

        if (existingBankAccount) {
            return responseHandler.error(res, errorCodes.BANK_ACCOUNT_ALREADY_EXISTS_FOR_DRIVER);
        }

        const [bankAccount, auth] = await prisma.$transaction([
            prisma.bankAccounts.create({
                data: {
                    driverId: BigInt(driverId),
                    bankName: req.body.bankName,
                    accountNumber: req.body.accountNumber,
                    bankCode: req.body.bankCode,
                    swiftCode: req.body.swiftCode,
                    holderName: req.body.holderName,
                    isPrimary: req.body.isPrimary || false,
                },
            }),

            prisma.auth.update({
                where: {
                    id: BigInt(authId),
                },
                data: {
                    isBankUploaded: true,
                },
            }),

        ]);

        return responseHandler.success(res, bankAccount, successCodes.BANK_ACCOUNT_CREATED);
    } catch (error) {
        return handleZodErrors(res, error);
    }
};

// Get all bank accounts
const getAllBankAccounts = async (req, res) => {
    try {
        let { page = 1, limit = 10 } = req.query;
        page = parseInt(page);
        limit = parseInt(limit);
        const skip = (page - 1) * limit;

        const bankAccounts = await prisma.bankAccounts.findMany({
            skip,
            take: limit,
            orderBy: { createdAt: "desc" },
        });

        const total = await prisma.bankAccounts.count();

        return responseHandler.success(res, {
            bankAccounts,
            total,
            totalPages: Math.ceil(total / limit),
            page: Number(page),
            limit: Number(limit)
        }, successCodes.BANK_ACCOUNTS_FETCHED);
    } catch (error) {
        return handleZodErrors(res, error);
    }
};

// Get a list bank accounts by Driver ID
const getBankAccountById = async (req, res) => {
    try {
        const { id } = req.user;
        console.log(id);
        const bankAccount = await prisma.bankAccounts.findMany({ where: { driverId: BigInt(id) } });

        if (!bankAccount) {
            return responseHandler.error(res, errorCodes.BANK_ACCOUNT_NOT_FOUND);
        }

        return responseHandler.success(res, bankAccount, successCodes.BANK_ACCOUNT_FETCHED);
    } catch (error) {
        return handleZodErrors(res, error);
    }
};

// Update a bank account
const updateBankAccount = async (req, res) => {
    try {
        const { authId } = req.user;
        const { id } = bankAccountIdSchema.parse(req.params);
        const validatedData = bankAccountSchema.partial().parse(req.body);

        return prisma.$transaction(async (tx) => {

            const updatedAccount = await tx.bankAccounts.update({
                where: { id: BigInt(id) },
                data: {
                    ...validatedData
                },
            })

            const auth = await tx.auth.update({
                where: {
                    id: BigInt(authId),
                },
                data: {
                    isBankUploaded: true,
                },
            })

            console.log('tx : ',auth,updatedAccount)

            return responseHandler.success(res, updatedAccount, successCodes.BANK_ACCOUNT_UPDATED);

        })
    } catch (error) {
        return handleZodErrors(res, error);
    }
};

// const updateBankAccount = async (req, res) => {
//   try {
//     const { id: bankAccountId } = bankAccountIdSchema.parse(req.params);
//     const validatedData = bankAccountSchema.partial().parse(req.body);
//     const driverId = BigInt(req.user.id);

//     const updatedAccount = await prisma.$transaction(async (tx) => {
//       // 🔒 Ownership check
//       const bankAccount = await tx.bankAccounts.findFirst({
//         where: {
//           id: BigInt(bankAccountId),
//           driverId,
//         },
//       });

//       if (!bankAccount) {
//         return responseHandler.error(res, errorCodes.BANK_ACCOUNT_NOT_FOUND);
//       }

//       // 🏦 Update bank account
//       const updated = await tx.bankAccounts.update({
//         where: { id: BigInt(bankAccountId) },
//         data: validatedData,
//       });

//       // 🔁 RESET DRIVER WASL STATE
//       await tx.profiles.update({
//         where: { id: driverId },
//         data: {
//           waslSubmission: false,
//           waslSubmissionError: null,
//           waslEligibility: null,
//           waslRejectionReason: null,
//           waslEligibilityExpiry: null,
//           approvalStatus: "pending",
//           rejectionNote: null,
//           rejectionParts: [],
//         },
//       });

//       return updated;
//     });

//     return responseHandler.success(
//       res,
//       updatedAccount,
//       successCodes.BANK_ACCOUNT_UPDATED
//     );
//   } catch (error) {
//     if (error.message === "BANK_ACCOUNT_NOT_FOUND") {
//       return responseHandler.error(res, errorCodes.BANK_ACCOUNT_NOT_FOUND);
//     }

//     return handleZodErrors(res, error);
//   }
// };


// Delete a bank account

const deleteBankAccount = async (req, res) => {
    try {
        const { id } = bankAccountIdSchema.parse(req.params);

        await prisma.bankAccounts.delete({ where: { id: BigInt(id) } });

        return responseHandler.success(res, successCodes.BANK_ACCOUNT_DELETED);
    } catch (error) {
        return handleZodErrors(res, error);
    }
};

export default {
    createBankAccount,
    updateBankAccount,
    deleteBankAccount,
    getBankAccountById,
    getAllBankAccounts
}