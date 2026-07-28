import express from "express";
import authController from "./auth.controller.js";
import authMiddleware from "#middlewares/auth.js";
 // Assume MSG91 utility for sending OTPs

const router = express.Router();

router.post("/signup/send-otp",authController.sendSignupOTP);

router.post("/signup", authController.verifySignupOTPAndCreateUser);

router.post("/login/phone/send-otp",authController.sendLoginOTP);

router.post("/login/phone", authController.verifyLoginOTP);
    
router.post("/phone/resend-otp",authController.resendOTP);

router.post("/login/email", authController.loginWithEmailAndPassword);

router.post("/set-fcm-token", authMiddleware, authController.updateFCMToken);

// router.get("/refresh-token", authController.refreshToken);

router.patch("/block/:id", authController.blockUserById);

router.patch("/unblock/:id", authController.unblockUserById);

router.patch("/suspend/:id", authController.suspendUserById);

router.patch("/unsuspend/:id", authController.unsuspendUserById);

router.patch("/change-password",authMiddleware,authController.changePassword);

router.delete("/delete",authMiddleware,authController.deleteUserAccount)

router.post("/login/restaurant-panel", authController.loginWithEmailAndPasswordResturantpanel);


export default router