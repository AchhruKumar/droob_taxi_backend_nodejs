import errorCodes from "#utils/errorCodes.js";
import successCodes from "#utils/successCodes.js";
import responseHandler from "#utils/responseHandler.js";
import prisma from "../../database/db.js";
import { roleSchema } from "./roles.validation.js";
import handleZodErrors from "#utils/errorHandler.js";
import generateSnowflakeID from "#utils/snowflake.cjs";

// Create a new role

export const createRole = async (req, res) => {
    try {
        const validatedData = roleSchema.parse(req.body);

        const role = await prisma.roles.create({
            data:{
                // id:generateSnowflakeID(),
                name: validatedData.name.toLowerCase() 
            }
        });

        return responseHandler.success(res, role,successCodes.ROLE_CREATED.message);
    } catch (error) {
        return handleZodErrors(res, error);
    }
};

//  Get all roles

// export const getRoles = async (req, res) => {
//     try {
//         console.log('getRoles before')
//         const roles = await prisma.roles.findMany({});
//         console.log('getRoles',roles)
//         return responseHandler.success(res, roles,successCodes.ROLES_FETCHED.message);
//     } catch (error) {
//         return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
//     }
// };

export const getRoles = async (req, res) => {
    try {
        console.log('getRoles before');

        const { page = 1, limit = 10, search = '' } = req.query;
        const skip = (parseInt(page) - 1) * parseInt(limit);

        // Search filter (only searching by `name` since your model has no description field)
        const where = search
            ? { name: { contains: search, mode: 'insensitive' } }
            : {};

        // Fetch roles with pagination and total count
        const [roles, total] = await Promise.all([
            prisma.roles.findMany({
                where,
                skip,
                take: parseInt(limit),
                orderBy: { createdAt: 'desc' }
            }),
            prisma.roles.count({ where })
        ]);

        console.log('getRoles', roles);

        return responseHandler.success(res, {
            roles,
            total,
            page: parseInt(page),
            limit: parseInt(limit),
            totalPages: Math.ceil(total / limit)
        }, successCodes.ROLES_FETCHED.message);
    } catch (error) {
        return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
    }
};


// Get a role by ID
export const getRoleById = async (req, res) => {
    try {
        const { id } = req.params;
        console.log(`Role ${id}`)
        const role = await prisma.roles.findUnique({
            where: { id: BigInt(id) },
            select:{
                id:true,
                name:true
            }
        });

        if (!role) {
            return responseHandler.error(res, errorCodes.ROLE_NOT_FOUND);
        }

        return responseHandler.success(res,role,successCodes.ROLE_FETCHED.message);
    } catch (error) {
        return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
    }
};


// Get role permission

export const getRolePermissions = async (req, res) => {
    try {
        const { id } = req.params;
        let { page = 1, limit = 10 } = req.query;

        // Convert page and limit to numbers
        page = parseInt(page, 10);
        limit = parseInt(limit, 10);

        // Validate parameters
        if (!id || isNaN(id)) {
            return responseHandler.error(res, errorCodes.BAD_REQUEST, "Invalid role ID.");
        }
        if (isNaN(page) || page < 1) page = 1;
        if (isNaN(limit) || limit < 1) limit = 10;

        // Count total permissions for the role
        const totalPermissions = await prisma.rolePermissions.count({
            where: { roleId: BigInt(id) }
        });

        // Fetch paginated permissions
        const rolePermissions = await prisma.rolePermissions.findMany({
            where: { roleId: BigInt(id) },
            include: {
                permission: true
            },
            skip: (page - 1) * limit,
            take: limit
        });

        // Extract permissions
        const permissions = rolePermissions.map(rp => rp.permission);

        return responseHandler.success(res, {
            permissions,
            total: totalPermissions,
            page,
            limit,
            totalPages: Math.ceil(totalPermissions / limit)
        }, successCodes.PERMISSIONS_FETCHED.message);
    } catch (error) {
        return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
    }
};

// Update a role by ID
export const updateRole = async (req, res) => {
    try {
        const { id } = req.params;
        const validatedData = roleSchema.parse(req.body);

        const updatedRole = await prisma.roles.update({
            where: { id: BigInt(id) },
            data: { name: validatedData.name }
        });

        // Update roleName in Profiles

      await prisma.profiles.updateMany({
        where:{
            auth:{
                roleId:BigInt(id)
            }
        },
        data:{
            roleName:updateRole.name
        }
      })

        return responseHandler.success(res, updatedRole,successCodes.ROLE_UPDATED.message);
    } catch (error) {
        return handleZodErrors(res, error);
    }
};


// Delete a role by ID
export const deleteRole = async (req, res) => {
    try {
        const { id } = req.params;

        await prisma.roles.delete({
            where: { id: BigInt(id) }
        });

        return responseHandler.success(res, successCodes.ROLE_DELETED.message);
    } catch (error) {
        return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
    }
};

export default { 
    createRole, 
    getRoles, 
    getRoleById, 
    getRolePermissions,
    updateRole, 
    deleteRole 
}