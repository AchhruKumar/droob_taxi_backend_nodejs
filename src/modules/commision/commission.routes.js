import express from "express";
import authMiddleware from "#middlewares/auth.js";
import commissionControllers from "./commission.controllers.js";

const router = express.Router();

// Route to create a new management user getAllSentEmailAndNotifications
router.get("/",authMiddleware, commissionControllers.getCommissonValues);
router.post("/update",authMiddleware, commissionControllers.updateCommissionValue);


export default router;
