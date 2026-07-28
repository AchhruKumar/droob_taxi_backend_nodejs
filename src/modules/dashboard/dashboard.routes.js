import express from "express";
import authMiddleware from "#middlewares/auth.js";
import dashboardController from './dashboard.controllers.js';

const router = express.Router();

// Route to create a new management user getAllSentEmailAndNotifications
router.get("/",authMiddleware, dashboardController.getDashboardCounts);


export default router;
