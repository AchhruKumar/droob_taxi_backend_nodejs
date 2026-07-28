import { Router } from "express";
import walletController from './wallet.controllers.js'
import authMiddleware from "#middlewares/auth.js";

const router = Router();

// 🏦 Wallet Routes
router.get("/balance", authMiddleware, walletController.getWalletBalance);
router.post("/withdraw", authMiddleware, walletController.requestWithdrawal);
router.post("/withdraw/approve",authMiddleware, walletController.approveWithdrawal);
router.post("/withdraw/reject",authMiddleware, walletController.rejectWithdrawal);
router.get("/withdrawals",authMiddleware, walletController.getAllWithdrawals);
router.get("/:id/withdrawals",authMiddleware, walletController.getWalletWithdrawals);
router.get("/transactions", authMiddleware,walletController.getAllTransactionsOfWallet);

// router.post('/addMoney',walletController.addMoney)

export default router