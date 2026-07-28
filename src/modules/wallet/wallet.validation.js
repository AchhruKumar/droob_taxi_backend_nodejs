import { z } from 'zod';

// Enums validation
const PaymentMethod = z.enum(["cash", "card", "wallet", "bank_transfer"]);
const PaymentStatus = z.enum(["pending", "completed", "failed", "refunded", "disputed"]);
const TransactionType = z.enum(["credit", "debit"]);
const TransactionSource = z.enum([
  "ride", "ride_earning", "admin_commission", "penalty", "ride_refund", 
  "wallet_topup", "admin_bonus", "wallet_withdraw", "referral_bonus", 
  "surge_pricing", "promotional_discount", "adjustment"
]);
const TransactionStatus = z.enum(["pending", "processing", "completed", "failed", "canceled"]);
const walletTransactionStatus = z.enum(["pending", "processing", "completed", "failed", "canceled"]);

// Wallets validation
const WalletsSchema = z.object({
  id: z.bigint(),
  userId: z.bigint(),
  balance: z.number().min(0),
  currency: z.string().default("USD"),
  createdAt: z.date().default(new Date()),
  updatedAt: z.date().default(new Date()),
});

// Wallet Transactions validation
const WalletTransactionsSchema = z.object({
  id: z.bigint(),
  walletId: z.bigint(),
  amount: z.number().positive(),
  transactionType: TransactionType,
  source: TransactionSource,
  paymentMethod: PaymentMethod.optional(),
  transactionId: z.string().nullable(),
  rideId: z.bigint().nullable(),
  status: TransactionStatus,
  createdAt: z.date().default(new Date()),
  updatedAt: z.date().default(new Date()),
});

// Wallet Withdrawals validation
const WalletWithdrawalsSchema = z.object({
  id: z.bigint(),
  walletId: z.bigint(),
  transactionId: z.bigint().nullable(),
  amount: z.number().positive(),
  status: TransactionStatus,
  bankAccountId: z.bigint(),
  adminId: z.bigint().nullable(),
  createdAt: z.date().default(new Date()),
  updatedAt: z.date().default(new Date()),
});

export { 
    WalletsSchema, 
    WalletTransactionsSchema, 
    WalletWithdrawalsSchema, 
    PaymentMethod, 
    PaymentStatus, 
    TransactionType, 
    TransactionSource, 
    TransactionStatus 
};