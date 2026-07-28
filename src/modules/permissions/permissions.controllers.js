import errorCodes from "#utils/errorCodes.js";
import successCodes from "#utils/successCodes.js";
import responseHandler from "#utils/responseHandler.js";
import prisma from "../../database/db.js";
import { permissionSchema, rolePermissionSchema } from "./permissions.validation.js";
import handleZodErrors from "#utils/errorHandler.js";
import generateSnowflakeID from "#utils/snowflake.cjs";

const createPermission = async (req, res) => {
    try {
        console.log('createPermission')
        const validatedData = permissionSchema.parse(req.body);

        const permission = await prisma.permissions.create({
            data: {
                name: validatedData.name,
                route: validatedData.route,
                method: validatedData.method
            }
        });

        return responseHandler.success(res,permission,successCodes.PERMISSION_CREATED);
    } catch (error) {
        console.log('error',error)
        return handleZodErrors(res, error);
    }
};

const getPermissions = async (req, res) => {
    try {
        const permissions = await prisma.permissions.findMany({});
        return responseHandler.success(res,permissions, successCodes.PERMISSIONS_FETCHED);
    } catch (error) {
        return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
    }
};

const getPermissionById = async (req, res) => {
    try {
        const { id } = req.params;

        const permission = await prisma.permissions.findUnique({
            where: { id: BigInt(id) }
        });

        if (!permission) {
            return responseHandler.error(res, errorCodes.PERMISSION_NOT_FOUND);
        }

        return responseHandler.success(res, permission,successCodes.PERMISSION_FETCHED);
    } catch (error) {
        return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
    }
};

const updatePermission = async (req, res) => {
    try {
        const { id } = req.params;
        const validatedData = permissionSchema.partial().parse(req.body);

        const updatedPermission = await prisma.permissions.update({
            where: { id: BigInt(id) },
            data: {
                name: validatedData.name,
                route: validatedData.route,
                method: validatedData.method
            }
        });

        return responseHandler.success(res,updatedPermission, successCodes.PERMISSION_UPDATED);
    } catch (error) {
        return handleZodErrors(res, error);
    }
};

const deletePermission = async (req, res) => {
    try {
        const { id } = req.params;

        await prisma.permissions.delete({
            where: { id: BigInt(id) }
        });

        return responseHandler.success(res, successCodes.PERMISSION_DELETED);
    } catch (error) {
        return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
    }
};

// const assignPermissionToRole = async (req, res) => {
//     try {
//         const validatedData = rolePermissionSchema.parse(req.body);
//         const { roleId, permissionId } = validatedData;

//         // Fetch role, permission, and existing assignment in one query
//         const [role, permission, existingAssignment] = await Promise.all([
//             prisma.roles.findUnique({ where: { id: BigInt(roleId) } }),
//             prisma.permissions.findUnique({ where: { id: BigInt(permissionId) } }),
//             prisma.rolePermissions.findFirst({
//                 where: { roleId: BigInt(roleId), permissionId: BigInt(permissionId) }
//             })
//         ]);

//         if (!role) return responseHandler.error(res, errorCodes.ROLE_NOT_FOUND);
//         if (!permission) return responseHandler.error(res, errorCodes.PERMISSION_NOT_FOUND);
//         if (existingAssignment) return responseHandler.error(res, errorCodes.PERMISSION_ALREADY_ASSIGNED);

//         // Insert only if not already assigned
//         await prisma.rolePermissions.create({
//             data: { 
//                 id: generateSnowflakeID(), 
//                 roleId: BigInt(roleId), 
//                 permissionId: BigInt(permissionId) 
//             }
//         });

//         return responseHandler.success(res, successCodes.PERMISSION_ASSIGNED);
//     } catch (error) {
//         return handleZodErrors(res, error);
//     }
// };

const assignPermissionToRole = async (req, res) => {
    try {
        const validatedData = rolePermissionSchema.parse(req.body);
        const { roleId, permissionIds } = validatedData;

        if (!Array.isArray(permissionIds) || permissionIds.length === 0) {
            return responseHandler.error(res, errorCodes.BAD_REQUEST, "Permission IDs must be a non-empty array.");
        }

        // Convert values to BigInt
        const roleIDBigInt = BigInt(roleId);
        const permissionIDsBigInt = permissionIds.map(id => BigInt(id));

        // Fetch role and all provided permissions
        const [role, permissions] = await Promise.all([
            prisma.roles.findUnique({ where: { id: roleIDBigInt } }),
            prisma.permissions.findMany({ where: { id: { in: permissionIDsBigInt } } })
        ]);

        if (!role) return responseHandler.error(res, errorCodes.ROLE_NOT_FOUND);
        if (permissions.length !== permissionIds.length) return responseHandler.error(res, errorCodes.PERMISSION_NOT_FOUND);

        // Get existing assignments
        const existingAssignments = await prisma.rolePermissions.findMany({
            where: { roleId: roleIDBigInt, permissionId: { in: permissionIDsBigInt } },
            select: { permissionId: true }
        });

        const alreadyAssignedIds = new Set(existingAssignments.map(p => p.permissionId));
        const newPermissions = permissionIDsBigInt.filter(id => !alreadyAssignedIds.has(id));

        if (newPermissions.length === 0) {
            return responseHandler.error(res, errorCodes.PERMISSION_ALREADY_ASSIGNED);
        }

        // Batch insert new role-permission assignments
        await prisma.rolePermissions.createMany({
            data: newPermissions.map(permissionId => ({
                // id: generateSnowflakeID(),
                roleId: roleIDBigInt,
                permissionId
            }))
        });

        return responseHandler.success(res, successCodes.PERMISSION_ASSIGNED);
    } catch (error) {
        return handleZodErrors(res, error);
    }
};


const removePermissionFromRole = async (req, res) => {
    try {
        const { roleId, permissionIds } = req.body;

        if (!Array.isArray(permissionIds) || permissionIds.length === 0) {
            return responseHandler.error(res, errorCodes.BAD_REQUEST);
        }

        // Convert values to BigInt
        const roleIDBigInt = BigInt(roleId);
        const permissionIDsBigInt = permissionIds.map(id => BigInt(id));

        // Perform batch delete
        const deleted = await prisma.rolePermissions.deleteMany({
            where: { 
                roleId: roleIDBigInt,
                permissionId: { in: permissionIDsBigInt }
            }
        });

        if (deleted.count === 0) {
            return responseHandler.error(res, errorCodes.NOT_FOUND);
        }

        return responseHandler.success(res, successCodes.PERMISSION_REMOVED);
    } catch (error) {
        return handleZodErrors(res, error);
    }
};


const getRolePermissionList = async (req,res) => {
    try {
        const rolePermissions = await prisma.rolePermissions.findMany({
            include:{
                role:true,
                permission:true
            }
        })
        return responseHandler.success(res,rolePermissions, successCodes.ROLES_PERMISSIONS_FETCHED);
    } catch (error) {
        return handleZodErrors(res,error)
    }
}

export default {
    createPermission,
    getPermissions,
    getPermissionById,
    updatePermission,
    deletePermission,
    assignPermissionToRole,
    removePermissionFromRole,
    getRolePermissionList
};
