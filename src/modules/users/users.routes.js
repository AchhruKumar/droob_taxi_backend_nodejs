import express from "express";
import usersControllers from "./users.controllers.js";
import authMiddleware from "#middlewares/auth.js";

const router = express.Router();

// Route to create a new management user
router.post("/", usersControllers.createManagementUser);

// Route to get all drivers
router.get("/",authMiddleware, usersControllers.getUsers);

// Route to get all drivers
router.get("/list",authMiddleware, usersControllers.getUsersListForMarketing);

// Route to get my profile
router.get('/me',authMiddleware, usersControllers.getMyProfile)

// Route to get all details of driver
router.get("/details", authMiddleware, usersControllers.getDetails);

// Route to get a specific user by ID
router.get("/:id",authMiddleware, usersControllers.getUserDetailById);

router.get('/:id/ride-earnings',authMiddleware, usersControllers.getDriverDailyEarnings);

router.get('/:id/reviews',authMiddleware, usersControllers.getUserReviewList);

// Route to update User Profile
router.patch("/",authMiddleware, usersControllers.updateProfile);

router.patch('/set-language',authMiddleware,usersControllers.setAppLanguage)

router.delete("/:id",authMiddleware, usersControllers.deleteUser);

router.post("/driver/grant-gift-ride",authMiddleware, usersControllers.grantGiftRides);

// router.get("/driver/getGiftRideDetails",authMiddleware, usersControllers.getGiftRideDetails);
router.post("/verify-email", usersControllers.verifyEmailToken);

router.post("/add-resturant-owner", usersControllers.createResturantOwnerUser);
router.post("/add-resturant-details", usersControllers.createresturantDetails);
router.get("/resturant-user/:id", usersControllers.getResturantUserById);

router.post("/send-otp-email",  usersControllers.sendOtpController)
router.post("/verify-email-otp", usersControllers.verifyEmailOtp)

export default router;
