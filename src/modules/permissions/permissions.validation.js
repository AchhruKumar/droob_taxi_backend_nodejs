import { z } from "zod";

const permissionSchema = z.object({
    name: z.string().min(3, "Permission name must be at least 3 characters"),
    route: z.string().min(5, "Route must be a valid URL path"),
    method: z.enum(["GET", "POST", "PUT", "DELETE", "PATCH"]),
});

const rolePermissionSchema = z.object({
    roleId: z.number().int().positive("Role ID must be a positive integer"),
    permissionId: z.number().int().positive("Permission ID must be a positive integer")
});


export {
    permissionSchema,
    rolePermissionSchema
}