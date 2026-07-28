import { Router } from "express";
import categoryConntrollers from "./restaurant.controllers.js";
import authMiddleware from "#middlewares/auth.js";

const router = Router();

router.get('/getActiveOrder', authMiddleware, categoryConntrollers.getActiveOrder);



router.post("/attribute", authMiddleware, categoryConntrollers.createAttribute);
router.get("/getAllAttribute", authMiddleware, categoryConntrollers.getAttributes);
router.patch("/attribute/:id", authMiddleware, categoryConntrollers.updateAttribute);
router.delete("/attribute/:id", authMiddleware, categoryConntrollers.deleteAttribute);

// Brand Routes
router.get("/brands/all", categoryConntrollers.getAllBrands);
router.get("/brands", categoryConntrollers.getBrands);
router.post("/brands", categoryConntrollers.createBrand);
router.get("/brands/:id", categoryConntrollers.getBrandById);
router.delete("/brands/:id", categoryConntrollers.deleteBrand);
router.patch("/brands/:id", categoryConntrollers.updateBrand);

// Category Routes
// router.post("/category", categoryConntrollers.createVehicleCategory);

router.post(
  "/category",
  // authMiddleware,
  categoryConntrollers.createRestaurantMainCategory,
);

router.get(
  "/category/:id",
  // authMiddleware,
  categoryConntrollers.getRestaurantMainCategoryById,
);
router.get(
  "/sub-category/:id",
  // authMiddleware,
  categoryConntrollers.getRestaurantCategoryById,
);

router.post(
  "/add-restaurant",
  // authMiddleware,
  categoryConntrollers.createResturantOwnerWithDetails,
);

router.patch(
  "/edit-restaurant",
  // authMiddleware,
  categoryConntrollers.editResturantOwnerDetails,
);
router.patch(
  "/edit-restaurant-profile",
  // authMiddleware,
  categoryConntrollers.editResturantOwnerDetailsForUSer,
);

router.post(
  "/sub-category",
  // authMiddleware,
  categoryConntrollers.createRestaurantCategory,
);

router.get(
  "/sub-category",
  categoryConntrollers.getAllrestaurantMainSubCategories,
);
router.post(
  "/create-menu",
  authMiddleware,
  categoryConntrollers.createRestaurantMenu,
);
router.patch(
  "/edit-menu/:id",
  authMiddleware,
  categoryConntrollers.editRestaurantMenu,
);

router.patch(
  "/set-availability/:id",
  authMiddleware,
  categoryConntrollers.setAvailabilityOfDish,
);

router.get("/get-menu/:id", categoryConntrollers.getRestaurantMenuById);

router.get(
  "/get-own-menu",
  authMiddleware,
  categoryConntrollers.getOwnMenuList,
);

router.get(
  "/get-menu-items",
  authMiddleware,
  categoryConntrollers.getMenuListOfRestaurant,
);

router.patch("/sub-category/:id", categoryConntrollers.editRestaurantCategory);

router.get("/category", categoryConntrollers.getAllrestaurantMainCategories);
router.get(
  "/get-all-restaurant",
  categoryConntrollers.getAllRegisteredRestaurants,
);
router.get(
  "/get-dashboard-data",
  categoryConntrollers.getRestaurantDashboardStats,
);

router.get("/get-all-orders", categoryConntrollers.getAllOrders);

router.post(
  "/create-cupons",
  authMiddleware,
  categoryConntrollers.createCouponForRestaurant,
);
router.get(
  "/get-cupon/:id",
  authMiddleware,
  categoryConntrollers.getCouponById,
);

router.patch(
  "/update-cupon/:id",
  authMiddleware,
  categoryConntrollers.updateCoupon,
);
router.delete(
  "/delete-coupon/:id",
  authMiddleware,
  categoryConntrollers.deleteCupon,
);

router.get(
  "/get-restaurant-coupons/:restaurantId",
  authMiddleware,
  categoryConntrollers.getRestaurantCoupons,
);
router.get(
  "/get-all-cupons/:restaurantId",
  authMiddleware,
  categoryConntrollers.getRestaurantCoupons,
);
router.get(
  "/get-all-coupons",
  authMiddleware,
  categoryConntrollers.getAllCouponsForAdmin,
);

router.post(
  "/apply-coupon",
  authMiddleware,
  categoryConntrollers.validateCouponForRestaurant,
);

router.post(
  "/create-promotions",
  authMiddleware,
  categoryConntrollers.createPromotion,
);

router.patch(
  "/edit-promotions/:id",
  authMiddleware,
  categoryConntrollers.editPromotion,
);

router.get(
  "/get-promotion/:id",
  authMiddleware,
  categoryConntrollers.getPromotionById,
);
router.get(
  "/get-all-promotion",
  authMiddleware,
  categoryConntrollers.getAllPromotions,
);
router.delete(
  "/delete-promotion/:id",
  authMiddleware,
  categoryConntrollers.deletePromotion,
);

router.get(
  "/get-all-promotion-type/:type",
  authMiddleware,
  categoryConntrollers.getPromotionsByType,
);

router.get(
  "/get-order-history",
  authMiddleware,
  categoryConntrollers.getUserOrdersHistory,
);

router.get("/get-order-details/:orderId", categoryConntrollers.getOrderById);

router.get(
  "/get-all-orders-restaurant",
  categoryConntrollers.getAllOrdersForRestaurant,
);

router.get(
  "/get-resturant-dashboard-data",
  authMiddleware,
  categoryConntrollers.getAdminDashboardOverview,
);

router.get(
  "/get-resturant-reviews/:resturantId",
  categoryConntrollers.getRestaurantReviews,
);

router.post(
  "/add-food-review",
  authMiddleware,
  categoryConntrollers.addRestaurantReview,
);

router.get("/get-details/:id", categoryConntrollers.getRestaurantById);

router.get(
  "/get-admin-transactions",
  categoryConntrollers.getAdminCommissionHistory,
);

router.patch("/category/:id", categoryConntrollers.updateResturantCategory);
router.delete("/category/:id", categoryConntrollers.deleteRestaurantCategory);
router.delete(
  "/sub-category/:id",
  categoryConntrollers.deleteRestaurantmainCategory,
);

router.post("/add-calculation", categoryConntrollers.addCalculated);
router.post("/add-order", authMiddleware, categoryConntrollers.addOrder);

router.post(
  "/remove-quantity",
  authMiddleware,
  categoryConntrollers.decreaseCartItemQuantity,
);
router.delete(
  "/clear-cart",
  authMiddleware,
  categoryConntrollers.clearUserCart,
);

router.get(
  "/get-cart",
  authMiddleware,
  categoryConntrollers.getUserCartDetails,
);

router.post(
  "/request-withdraw",
  categoryConntrollers.createRestaurantWithdrawRequest,
);
router.get(
  "/get-withdraw-request",
  categoryConntrollers.getAllWithdrawRequests,
);
router.patch(
  "/change-withdraw-status",
  categoryConntrollers.updateWithdrawRequestStatus,
);

router.get(
  "/get-wallet-data/:resturantId",
  categoryConntrollers.getRestaurantFinanceData,
);
router.patch(
  "/update-availability",
  authMiddleware,
  categoryConntrollers.updateRestaurantAvailability,
);
router.get(
  "/notifications",
  authMiddleware,
  categoryConntrollers.getRestaurantNotifications,
);
router.get(
  "/notifications/unread-count",
  authMiddleware,
  categoryConntrollers.getRestaurantNotificationCount,
);
router.patch(
  "/notifications/mark-read",
  authMiddleware,
  categoryConntrollers.markNotificationsAsRead,
);
router.patch(
  "/notifications/mark-read/:id",
  authMiddleware,
  categoryConntrollers.markNotificationsAsRead,
);
router.patch("/edit-order/:orderId", categoryConntrollers.editOrder);

router.patch(
  "/update-order-status/:orderId",
  categoryConntrollers.updateOrderStatus,
);
router.patch("/complete-order/:orderId", categoryConntrollers.completeOrder);

router.post(
  "/add-bank-details",
  categoryConntrollers.createRestaurantBankDetails,
);

router.post(
  "/edit-bank-details/:resturantId",
  categoryConntrollers.getRestaurantBankDetails,
);
router.get(
  "/get-bank-details/:resturantId",
  categoryConntrollers.getRestaurantBankDetails,
);

router.get("/get-all-bank", categoryConntrollers.getAllBankDetails);

router.post("/add-order", categoryConntrollers.addOrder);

router.patch("/edit-calculation/:id", categoryConntrollers.editCalculated);
router.get("/get-calculation", categoryConntrollers.getCalculatedById);

router.delete("/menu/:id", categoryConntrollers.deleteMenuItem);

router.get(
  "/type/category/:categoryId",
  categoryConntrollers.getAllVehicleTypesByCategory,
);

router.post("/type", categoryConntrollers.createVehicleTypeWithPricing);
router.get("/type", categoryConntrollers.getAllVehicleTypesWithPricing);
router.get("/type/:id", categoryConntrollers.getVehicleTypeByID);
router.delete("/type/:id", categoryConntrollers.deleteVehicleType);
router.put("/type/:id", categoryConntrollers.vehicleUpdateWithPricing);
router.patch("/type/:id/enable", categoryConntrollers.vehicleTypeEnable);
router.patch("/type/:id/disable", categoryConntrollers.vehicleTypeDisable);

router.get(
  "/get-restaurant-vehicle/:id",
  categoryConntrollers.getRestaurantVehicleById,
);
router.get(
  "/get-all-restaurant-vehicles",
  categoryConntrollers.getAllRestaurantVehicles,
);
router.post(
  "/add-vehicle",
  authMiddleware,
  categoryConntrollers.createRestaurantVehicle,
);
router.post("/", authMiddleware, categoryConntrollers.createVehicle);
router.get("/", authMiddleware, categoryConntrollers.getUserVehicles);
router.get("/list", categoryConntrollers.getAllrestaurantMainCategories);

router.get("/:id", authMiddleware, categoryConntrollers.getVehicleById);
router.put("/:id", authMiddleware, categoryConntrollers.updateVehicle);
router.delete("/:id", authMiddleware, categoryConntrollers.deleteVehicle);
router.delete(
  "/delete-bank-details/:id",
  authMiddleware,
  categoryConntrollers.deleteBankDetails,
);
router.get(
  "/get-resturant-earnings/:resturantId",
  authMiddleware,
  categoryConntrollers.getRestaurantEarnings,
);
router.get(
  "/get-resturant-comminsion/:resturantId",
  authMiddleware,
  categoryConntrollers.getRestaurantCommissions,
);
router.get(
  "/get-resturant-order-summary/:resturantId",
  authMiddleware,
  categoryConntrollers.getRestaurantDashboardSummary,
);
router.get(
  "/get-resturant-top-items/:resturantId",
  authMiddleware,
  categoryConntrollers.getRestaurantTopItems,
);
router.get(
  "/get-resturant-sales-category/:resturantId",
  authMiddleware,
  categoryConntrollers.getRestaurantSalesByCategory,
);
router.get(
  "/get-resturant-customer-segments/:resturantId",
  authMiddleware,
  categoryConntrollers.getRestaurantCustomerSegments,
);

router.patch(
  "/:driverId/approve",
  authMiddleware,
  categoryConntrollers.approveVehicle,
);
router.patch("/approve", authMiddleware, categoryConntrollers.approveByAdmin);

router.patch(
  "/:driverId/reject",
  authMiddleware,
  categoryConntrollers.rejectVehicle,
);

router.post("/document", authMiddleware, categoryConntrollers.createDocument);
router.post(
  "/document/create-multiple",
  authMiddleware,
  categoryConntrollers.createMultipleDocuments,
);
router.put(
  "/document/:id",
  authMiddleware,
  categoryConntrollers.updateDocument,
);
router.patch(
  "/document/:id/approve",
  authMiddleware,
  categoryConntrollers.approveDocument,
);
router.patch(
  "/document/:id/reject",
  authMiddleware,
  categoryConntrollers.rejectDocument,
);
router.delete(
  "/document/:id",
  authMiddleware,
  categoryConntrollers.deleteDocument,
);
router.get(
  "/document/driver/:id",
  authMiddleware,
  categoryConntrollers.getAllDriverDocuments,
);

router.patch(
  "/:orderId/accept",
  authMiddleware,
  categoryConntrollers.acceptFoodOrder,
);

router.post("/pay", authMiddleware, categoryConntrollers.payOrderFare);


router.patch(
  '/:id/cancel',
  authMiddleware,
  categoryConntrollers.cancelRequestedOrder
);

router.get(
  "/order/:id/detail",
  authMiddleware,
  categoryConntrollers.getOrderDetailById,
);


router.patch(
  '/:id/edit',
  authMiddleware,
  categoryConntrollers.modifyOrderApi
);

// Driver is Going to Pickup Point
router.patch('/:id/arriving',authMiddleware,categoryConntrollers.driverArriving);
router.patch('/:id/arrived',authMiddleware,categoryConntrollers.driverArrivedToResturent);
router.patch('/:id/start',authMiddleware,categoryConntrollers.startOrder);
router.patch('/:id/end',authMiddleware,categoryConntrollers.endOrder);

router.patch('/:id/arrivingToCustomer',authMiddleware,categoryConntrollers.arrivingToCustomer);
router.patch('/:id/arrivedToCustomer',authMiddleware,categoryConntrollers.arrivedToCustomer);
router.patch('/:id/delivered',authMiddleware,categoryConntrollers.orderDeliverd);
router.patch('/:id/completed',authMiddleware,categoryConntrollers.completed);

export default router;
