import { Router } from "express";
import commonControllers from "./common.controllers.js";
import authMiddleware from "#middlewares/auth.js";

const router = Router();

router.post("/upload", authMiddleware, commonControllers.generateUploadUrl);
router.post("/download", authMiddleware, commonControllers.generateDownloadUrl);
router.get('/translate',commonControllers.translateText)
export default router;