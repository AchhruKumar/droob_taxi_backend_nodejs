import { Router } from "express";
import permissionController from "./permissions.controllers.js";

const router = Router();

// Create a new permission
router.post("/", permissionController.createPermission);

// Get all permissions
router.get("/list", permissionController.getPermissions);

// Route to get Roles and Permission from a role
router.get("/role-permission-list", permissionController.getRolePermissionList);

// Get a specific permission by ID
router.get("/:id", permissionController.getPermissionById);

// Update a permission by ID
router.put("/:id", permissionController.updatePermission);

// Delete a permission by ID
router.delete("/:id", permissionController.deletePermission);

// Route to assign a permission to a role
router.post("/assign", permissionController.assignPermissionToRole);

// Route to remove a permission from a role
router.post("/revoke", permissionController.removePermissionFromRole);




export default router;
