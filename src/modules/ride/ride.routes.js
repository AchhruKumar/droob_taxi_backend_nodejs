import { Router } from "express";
import rideController from "./ride.controllers.js";
import authMiddleware from "#middlewares/auth.js";

const router = new Router();

// Fetch all rides based on user and driver
router.get('/', authMiddleware, rideController.getAllRides);

// Fetch all rides based on user and driver
router.get('/current-active', authMiddleware, rideController.getActiveRide);

// drier earning
router.get('/earnings', authMiddleware, rideController.getDriverEarnings);

// drier ride payment history
router.get('/payment-history', authMiddleware, rideController.getDriverRidesPaymentHistory);

// Fetch ride Details by rideId
router.get('/detail/:id', authMiddleware, rideController.getRideDetailsById);

// Fetch ride Details by rideId
router.get('/:userId/rides', authMiddleware, rideController.getAllRidesByUserId);

// Fetch ride Details by rideId
router.get('/:driverId/rides', authMiddleware, rideController.getAllRidesByUserId);

// fetch all messages
router.get('/:rideId/messages',authMiddleware,rideController.getRideMessages)

// start accepting ride requests (Driver only)
router.get('/ride-mode', authMiddleware, rideController.getDriverSession);

// ride stats
router.get('/stats', authMiddleware, rideController.getRidesEarningsSummary);


// Create a new ride request (user only)
router.post('/', authMiddleware, rideController.createRideRequest);

// Driver can create a ride
router.post('/manual',authMiddleware,rideController.createManualRide);

router.post('/manual/estimate',authMiddleware,rideController.getManualRideEstimate);


// start accepting ride requests (Driver only)
router.post('/ride-mode', authMiddleware, rideController.startOrStopAcceptingRides);

// Save ride rating
router.post('/:rideId/rating',authMiddleware,rideController.saveRideRating)

// pay ride fare
router.post('/pay',authMiddleware,rideController.payRideFare)

// pay ride fare
router.post('/:rideId/change-payment',authMiddleware,rideController.changePaymentMethod)

// save ride chat message
router.post('/send-message',authMiddleware,rideController.sendRideMessage)

// Cancel a ride request (user only)
router.patch('/:id/cancel', authMiddleware, rideController.cancleRequestedRide);

// Accept a ride request (driver only)
router.patch('/:id/accept', authMiddleware, rideController.acceptRideRequest);

// Driver is Going to Pickup Point
router.patch('/:id/arriving',authMiddleware,rideController.driverArriving);

// Driver is arrived at Pickup Point
router.patch('/:id/arrived',authMiddleware,rideController.driverArrived);

// Driver start ride from pickup point
router.patch('/:id/start',authMiddleware,rideController.startRide);

// For passenger/user
router.patch('/:id/cancel-by-user', authMiddleware, rideController.cancelByUser);

// For driver
router.patch('/:id/cancel-by-driver', authMiddleware, rideController.cancelByDriver);

// Driver confirms cash received
router.patch('/:id/collect-cash', authMiddleware, rideController.cashCollected);
     
// End a ride (Driver only)
router.patch('/:id/end', authMiddleware, rideController.endRide);

// Retry a ride
router.patch('/:id/retry',authMiddleware,rideController.retryRideRequest)

// cancel expired scheduled rides
router.patch('/expire',authMiddleware,rideController.expireRide)

router.get("/:rideId/live-tracking",rideController.generateLiveTrackingURL)

router.get("/:rideId/giftRideDetailByRideID", authMiddleware, rideController.giftRideDetailByRideID)



export default router