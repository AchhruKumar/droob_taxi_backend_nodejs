import {Router} from 'express';
import roleController from './roles.controller.js';
import authMiddleware from "#middlewares/auth.js";

const router = Router();

router.get('/check',(req,res)=>res.send('Role Check'))

// Create a new role
router.post('/', authMiddleware,roleController.createRole);

// Get all roles
router.get('/list', authMiddleware,roleController.getRoles);

// Get a specific role by ID
router.get('/:id',authMiddleware, roleController.getRoleById);

// Get permissions of role
router.get('/:id/permissions',authMiddleware,roleController.getRolePermissions)

// Update a role by ID
router.put('/:id',authMiddleware, roleController.updateRole);

// Delete a role by ID
router.delete('/:id', authMiddleware,roleController.deleteRole);

export default router;
