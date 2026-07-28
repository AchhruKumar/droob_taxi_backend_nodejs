import { Router } from 'express';
import supportController from './support.controllers.js';
import authMiddleware from '#middlewares/auth.js';

const router = Router();

router.get('/tickets',authMiddleware, supportController.getTickets);
router.get('/ticket/:id',authMiddleware, supportController.getTicket);
router.post('/ticket',authMiddleware, supportController.createTicket);
router.patch('/ticket/:id/accept',authMiddleware, supportController.acceptTicket);
router.patch('/ticket/:id/close', supportController.closeTicket);

// Ticket Messages
router.post('/ticket/message',authMiddleware,supportController.createMessage);
router.get('/ticket/:id/messages',authMiddleware, supportController.getTicketMessages);

export default router;
