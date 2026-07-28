import {Router} from 'express';
import staticPageController from './pages.controllers.js';
import authMiddleware from "#middlewares/auth.js";

const router = Router();

// Create a new static page
router.post('/',authMiddleware, staticPageController.createPage);

// Update an existing static page
router.patch('/:id',authMiddleware, staticPageController.updatePage);

// Delete a static page
router.delete('/:id',authMiddleware, staticPageController.deletePage);

// Get list of all pages (without content)
router.get('/',authMiddleware, staticPageController.getAllPages);

// Update an existing static page
router.get('/:id',authMiddleware, staticPageController.getPageByID);

// Get a page by slug (for dynamic rendering)
router.get('/p/:slug', staticPageController.getPageBySlug);

export default router;
