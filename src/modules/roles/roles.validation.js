import { z } from "zod";

const roleSchema = z.object({
    name: z.string().min(2, "Role name must be at least 2 characters long"),
});

export {
    roleSchema
}
