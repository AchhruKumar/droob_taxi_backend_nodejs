import { Router } from "express";
import couponController from './coupon.controllers.js'
import authMiddleware from "#middlewares/auth.js";

const router = Router()

router.post("/", authMiddleware, couponController.createCoupon); // Create a new coupon
router.patch("/:id",authMiddleware, couponController.updateCoupon); // Update a coupon
router.patch("/:id/enable",authMiddleware, couponController.enableCoupon); // Enable a coupon
router.patch("/:id/disable",authMiddleware, couponController.disableCoupon); // Disable a coupon
router.get("/:id",authMiddleware, couponController.getCouponByID); // Get a coupon by ID
router.get("/:id/redemptions",authMiddleware, couponController.getCouponRedemptions); // Get coupon redemptions
router.get("/",authMiddleware, couponController.getCoupons); // Get all coupons
router.post("/apply",authMiddleware, couponController.applyCoupon); // Apply a coupon
router.post("/remove",authMiddleware, couponController.removeAppliedCoupon); // Apply a coupon

export default router;