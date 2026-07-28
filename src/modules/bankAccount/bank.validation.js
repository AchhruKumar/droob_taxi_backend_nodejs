import { z } from "zod";

const bankAccountSchema = z.object({
    bankName: z
        .string()
        .min(2)
        .max(100),
    accountNumber :z.string(),
    bankCode: z.string().optional().nullable(),
    swiftCode: z.string().optional().nullable(),
    holderName: z.string(),
    isPrimary: z.boolean().optional(),
});

const bankAccountIdSchema = z.object({
    id: z.coerce.string(),
});

export {
    bankAccountIdSchema,
    bankAccountSchema
}
