import { Router } from "express";
import authMiddleware from "#middlewares/auth.js";
import bannerControllers from "./banner.controllers.js";

const router = Router();

router.post("/", authMiddleware, bannerControllers.createOfferBanner);
router.get("/", authMiddleware, bannerControllers.getOfferBanners);

export default router;
