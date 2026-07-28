import { Router } from "express";
import savedAddressController from "./address.controller.js"
import authMiddleware from "#middlewares/auth.js";


const router = Router();

// Routes
router.post("/",authMiddleware, savedAddressController.createAddress);
router.get("/",authMiddleware, savedAddressController.getUserAddresses);
router.put("/:id",authMiddleware, savedAddressController.updateAddress);
router.delete("/:id",authMiddleware, savedAddressController.deleteAddress);
router.get("/list",authMiddleware, savedAddressController.getAllAddressesAdmin);

export default router