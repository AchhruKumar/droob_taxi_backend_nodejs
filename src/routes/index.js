import { Router } from "express";
import authRouter from "#module/auth/auth.routes.js";
import bankRouter from "#module/bankAccount/bank.routes.js";
import roleRouter from "#module/roles/roles.routes.js";
import permissionsRouter from "#module/permissions/permissions.routes.js";
import supportRouter from "#module/support/support.routes.js";
import addressRouter from "#module/savedAddresses/address.routes.js";
import vehicleRouter from "#module/vehicleModule/vehicle.routes.js";
import managementUserRouter from "#module/users/users.routes.js";
import couponRouter from "#module/coupon/coupon.routes.js";
import walletRouter from "#module/wallet/wallet.routes.js";
import pageRouter from "#module/pages/pages.routes.js";
import commonRouter from "#module/common/common.routes.js";
import rideRouter from "#module/ride/ride.routes.js";
import marketingRouter from "#module/marketing/marketing.routes.js";
import dashboardRouter from "#module/dashboard/dashboard.routes.js";
import commissionRouter from "#module/commision/commission.routes.js";
import planRouter from "#module/plans/plans.routes.js";
import zoneRouter from "#module/zones/zones.routes.js";
import cardRoute from "#module/card/card.routes.js";
import restaurantRouter from "#module/resturantModule/restaurant.routes.js";

import bannerRouter from "#module/resturantModule/banner/banner.routes.js";
import driverRouter from "#module/resturantModule/driver/driver.routes.js";

const router = new Router();

router.get("/check", (req, res) => res.send("Route Check"));
router.use("/auth", authRouter);
router.use("/role", roleRouter);
router.use("/permission", permissionsRouter);
router.use("/bank", bankRouter);
router.use("/support", supportRouter);
router.use("/address", addressRouter);
router.use("/vehicle", vehicleRouter);
router.use("/user", managementUserRouter);
router.use("/coupon", couponRouter);
router.use("/wallet", walletRouter);
router.use("/pages", pageRouter);
router.use("/common", commonRouter);
router.use("/ride", rideRouter);
router.use("/marketing", marketingRouter);
router.use("/dashboard", dashboardRouter);
router.use("/commission", commissionRouter);
router.use("/plan", planRouter);
router.use("/zone", zoneRouter);
router.use("/card", cardRoute);

// --------- Resturent Panel Delivery Routes -------
router.use("/restaurant", restaurantRouter);
router.use("/banner", bannerRouter);

export default router;
