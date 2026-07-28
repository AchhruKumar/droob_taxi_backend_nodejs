import { Router } from "express";
import authMiddleware from "#middlewares/auth.js";
import zoneController from "./zones.controllers.js";

const zoneRouter = Router();

zoneRouter.post("/", authMiddleware, zoneController.createZone);
zoneRouter.get("/", authMiddleware, zoneController.getAllZones);
zoneRouter.get("/:id", authMiddleware, zoneController.getZoneById);
zoneRouter.patch("/:id", authMiddleware, zoneController.updateZone);
zoneRouter.delete("/:id", authMiddleware, zoneController.deleteZone);
zoneRouter.get("/surge/heatmap", authMiddleware, zoneController.getSurgeHeatmap);
zoneRouter.get("/surge/history", authMiddleware, zoneController.getSurgeHistory);

export default zoneRouter;
