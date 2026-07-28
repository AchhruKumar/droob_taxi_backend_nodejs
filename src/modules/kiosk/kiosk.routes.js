import { Router } from "express";
import kioskController from "./kiosk.controllers.js";
import authMiddleware from "#middlewares/auth.js";

const router = Router();
// User Routes
router.post("/", authMiddleware, kioskController.createKioskDevice);
router.get("/", authMiddleware, kioskController.getKioskList);
router.get("/:id", authMiddleware,kioskController.getKioskDeviceById);
router.put("/:id", authMiddleware,kioskController.updateKioskDevice);

// router.delete("/:id", authMiddleware, cardController.deleteCard);

// Admin Routes (Paginated)
// router.get("/list", bankAccountController.getAllBankAccounts);

export default router;
// "accessToken": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6Ijg5MjQwNzk1NzEzOTAwNTQ1IiwiYXV0aElkIjoiODkyNDA3OTU3MTM5MDA1NDQiLCJyb2xlSWQiOiI4ODk2NjUxODgxNzE2NTMxMiIsInJvbGUiOiJ1c2VyIiwiaWF0IjoxNzY5MTU1NDA5LCJqdGkiOiJlMWZjY2VkYy1hYWMyLTRhZTctODk3OS1lNDM4MDhkMDQwNDUiLCJleHAiOjE3NzE3NDc0MDl9.LzbUSs0CPPpuNETeg9GE0StmeMetkR2OM1IZRs8dtb_stLOBQlX-5YCNt2ZNbVpBiEJhjdQFYB2P6pcmjl0zzg822_jnHzV9AXOdZd8IA7Mn6Bzlmf6WgbEftXQrVqMypK0OYuHR1YS9GvBdoYLr3GHOvWZr5FSJYKMz-z50IYKRHfG2rqiyjnDD4lDHydmDHQdeeI9GRzc12vLugaAnO00_szDPa8q6Zk38Nfll3Jz86lsLAoBWuZmY_7Jj1-2-go51kDIJgFISIMukT0IXbb37XoixsZOya7FTOoZB3ZkLeCFYkSNnXH2tuUY1IueTZAyNui2Fei_yPgrWDfBL0rSulSgwXpAGiE1P9Vxn51iyXCm0jwnH4ATulRnJIyfFgE6CnRW6SBFwrQlhqZT3YAqnP0H7sUP7ct7YCnq25lttrspS7OZNie9tJK8Gk4OLIrBphMoULXGVe3T1t3eCmI9gSiKi3AnDv-ugqVsFKQ4zvBsSu7yBthSQi8JmmddP22T8vwIWMBRvaqoXprj1QYJBwCHQiwFETbawVCBVop_T-Zr8trf-eiqDFqPE_8IlFkId6xKJ7Z2ebNKk7u4EHsxlxEADnPebymrMr_h2B_KfVfEqotbOjVhF2pDSoApKbuGB0BchbI1muJqhUeFqYi0KVUkf3AGdJwmMH8WTwmw"
