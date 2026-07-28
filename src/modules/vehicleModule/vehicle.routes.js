import { Router } from "express";
import vehicleConntrollers from "./vehicle.conntrollers.js";
import authMiddleware from "#middlewares/auth.js";

const router = Router()

// Brand Routes
router.get('/brands', vehicleConntrollers.getBrands);
router.get('/brands/all', authMiddleware, vehicleConntrollers.getAllBrands);
router.post('/brands', authMiddleware, vehicleConntrollers.createBrand);
router.get('/brands/:id', authMiddleware, vehicleConntrollers.getBrandById);
router.delete('/brands/:id', authMiddleware, vehicleConntrollers.deleteBrand);
router.patch('/brands/:id', authMiddleware, vehicleConntrollers.updateBrand);
router.get('/brands/:brandId/models', authMiddleware, vehicleConntrollers.getModelsBrandById)

// Category Routes
router.post("/category", authMiddleware, vehicleConntrollers.createVehicleCategory);
router.get("/category", authMiddleware, vehicleConntrollers.getAllVehicleCategories);
router.patch("/category/:id", authMiddleware, vehicleConntrollers.updateVehicleCategory);
router.patch("/category/:id/enable", authMiddleware, vehicleConntrollers.vehicleCategoryEnable)
router.patch("/category/:id/disable", authMiddleware, vehicleConntrollers.vehicleCategoryDisable)
router.delete("/category/:id", authMiddleware, vehicleConntrollers.deleteVehicleCategory);

// Vehicle Type Routes
router.get("/type/category/:categoryId", authMiddleware, vehicleConntrollers.getAllVehicleTypesByCategory);
router.post("/type", authMiddleware, vehicleConntrollers.createVehicleTypeWithPricing);
router.get("/type", authMiddleware, vehicleConntrollers.getAllVehicleTypesWithPricing);
router.get("/type/estimates", authMiddleware, vehicleConntrollers.getEstimatesOfVehicleType);
router.get("/type/:id", authMiddleware, vehicleConntrollers.getVehicleTypeByID);
router.delete("/type/:id", authMiddleware, vehicleConntrollers.deleteVehicleType)
router.put("/type/:id", authMiddleware, vehicleConntrollers.vehicleUpdateWithPricing)
router.patch("/type/:id/enable", authMiddleware, vehicleConntrollers.vehicleTypeEnable)
router.patch("/type/:id/disable", authMiddleware, vehicleConntrollers.vehicleTypeDisable)

router.post("/", authMiddleware, vehicleConntrollers.createVehicle);
router.get("/", authMiddleware, vehicleConntrollers.getUserVehicles);
router.get("/list", authMiddleware, vehicleConntrollers.getAllVehiclesForAdmin);

router.get("/:id", authMiddleware, vehicleConntrollers.getVehicleById);
router.put("/:id", authMiddleware, vehicleConntrollers.updateVehicle);
router.delete("/:id", authMiddleware, vehicleConntrollers.deleteVehicle);
router.patch("/:driverId/approve", authMiddleware, vehicleConntrollers.approveVehicle);
router.patch("/:driverId/reject", authMiddleware, vehicleConntrollers.rejectVehicle);

router.post("/document", authMiddleware, vehicleConntrollers.createDocument);
router.post("/document/create-multiple", authMiddleware, vehicleConntrollers.createMultipleDocuments);
router.put("/document/:id", authMiddleware, vehicleConntrollers.updateDocument);
router.patch("/document/:id/approve", authMiddleware, vehicleConntrollers.approveDocument);
router.patch("/document/:id/reject", authMiddleware, vehicleConntrollers.rejectDocument);
router.delete("/document/:id", authMiddleware, vehicleConntrollers.deleteDocument);
router.get("/document/driver/:id", authMiddleware, vehicleConntrollers.getAllDriverDocuments);
router.get("/oldDocument/driver/:id", authMiddleware, vehicleConntrollers.getAllDriverOldDocuments);


router.post('/color', authMiddleware, vehicleConntrollers.createColor);
router.get('/color/all', authMiddleware, vehicleConntrollers.getColors);
router.get('/color/list', authMiddleware, vehicleConntrollers.getColorsList);
router.get('/color/:id', authMiddleware, vehicleConntrollers.getColorById);
router.delete('/color/:id', authMiddleware, vehicleConntrollers.deleteColor);
router.patch('/color/:id', authMiddleware, vehicleConntrollers.updateColor);

router.post('/model', authMiddleware, vehicleConntrollers.createModel);
router.get('/model/all', authMiddleware, vehicleConntrollers.getModels);
router.get('/model/:id', authMiddleware, vehicleConntrollers.getModelById);
router.delete('/model/:id', authMiddleware, vehicleConntrollers.deleteModel);
router.patch('/model/:id', authMiddleware, vehicleConntrollers.updateModel);

// router.get('/model/list', authMiddleware, vehicleConntrollers.getModelsList);


export default router