import { Router } from "express";
import authMiddleware from "#middlewares/auth.js";
import driverControllers from "./driver.controllers.js";

const router = Router();

// router.patch("/:orderId/accept", authMiddleware, driverControllers.acceptFoodOrder);

export default router;
