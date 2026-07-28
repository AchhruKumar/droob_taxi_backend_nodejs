import express from "express";
import marketingController from "./marketing.controllers.js";
import authMiddleware from "#middlewares/auth.js";

const router = express.Router();

// Route to create a new management user getAllSentEmailAndNotifications
router.post("/",authMiddleware, marketingController.sendMarketingEmailsAndNotification);

// Route to get all management Sent Email And Notifications
router.get("/getAll",authMiddleware, marketingController.getAllSentEmailAndNotifications);

router.post("/subscribeToTopicApi",authMiddleware, marketingController.subscribeToTopicApi);

router.get("/getNotifications", authMiddleware, marketingController.getNotifications);

router.put("/markNotificationAsRead/all", authMiddleware, marketingController.markAllNotificationAsRead);

router.put("/markNotificationAsRead/:notificationId", authMiddleware, marketingController.markNotificationAsRead);

router.delete("/:notificationId", authMiddleware, marketingController.deleteNotification);

export default router;
