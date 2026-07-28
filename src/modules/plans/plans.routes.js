import { Router } from "express";
import plansControllers from "./plans.controllers.js";
import authMiddleware from "#middlewares/auth.js";

const planRouter = Router()

planRouter.post('/subscription',authMiddleware,plansControllers.createSubscriptionPlan)
planRouter.patch('/subscription/:id',authMiddleware,plansControllers.updateSubscriptionPlan)
planRouter.delete('/subscription/:id',authMiddleware,plansControllers.deleteSubscriptionPlan)
planRouter.get('/subscription/all',authMiddleware,plansControllers.getAllSubscriptionPlan)
planRouter.get('/subscription/plans',authMiddleware,plansControllers.getSubscriptionPlan)
planRouter.get('/subscription/purchases/all',authMiddleware,plansControllers.getAllSubscriptionPurchases)
planRouter.get('/subscription/driver/:driverId',authMiddleware,plansControllers.getAllSubscriptionOfDriver)
planRouter.get('/subscription/:id',authMiddleware,plansControllers.getSubscriptionPlanByID)

planRouter.post('/topup',authMiddleware,plansControllers.createtopupPlan)
planRouter.patch('/topup/:id',authMiddleware,plansControllers.updatetopupPlan)
planRouter.delete('/topup/:id',authMiddleware,plansControllers.deletetopupPlan)
planRouter.get('/topup/all',authMiddleware,plansControllers.getAlltopupPlan)
planRouter.get('/topup/plans',authMiddleware,plansControllers.gettopupPlan)
planRouter.get('/topup/purchases/all',authMiddleware,plansControllers.getAllTopUpPurchases)
planRouter.get('/topup/driver/:driverId',authMiddleware,plansControllers.getAllTopUpOfDriver)
planRouter.get('/topup/:id',authMiddleware,plansControllers.gettopupPlanByID)

planRouter.post('/purchase',authMiddleware,plansControllers.purchase)
planRouter.get('/me/purchases',authMiddleware,plansControllers.getMyLastPlan)
planRouter.get('/daily-stats',authMiddleware,plansControllers.getDailyPurchasesAnalytics)
planRouter.get('/stats',authMiddleware,plansControllers.getEarnings)

export default planRouter