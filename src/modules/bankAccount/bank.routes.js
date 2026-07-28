import { Router } from "express";
import bankAccountController from "./bank.controllers.js";
import authMiddleware from "#middlewares/auth.js"

const router = Router();

// User Routes
router.post("/",authMiddleware, bankAccountController.createBankAccount);
router.get("/", authMiddleware,bankAccountController.getBankAccountById);
router.put("/:id", authMiddleware,bankAccountController.updateBankAccount);
router.delete("/:id", authMiddleware,bankAccountController.deleteBankAccount);

// Admin Routes (Paginated)
router.get("/list", bankAccountController.getAllBankAccounts);

export default router;
