import { z } from "zod";

const paymentCardDetailsSchema = z.object({
  transactionRef: z
    .string()
    .trim()
    .min(1, "transactionRef is required")
    .max(50),

  name: z.string().trim().min(1),

  email: z.string().email(),

  phone: z
    .string()
    .trim()
    .min(8)
    .regex(/^\+?[0-9]+$/, "Invalid phone number"),

  addressLine: z.string().trim().min(1),
  country: z.string().trim().min(1),
  city: z.string().trim().min(1),
  state: z.string(),
  zipCode: z.string().trim().min(3),

  cardBrand: z.string().trim().min(1),

  cardLastDigit: z
    .string()
    .regex(/^\d{4}$/, "cardLastDigit must be exactly 4 digits"),

  expiryMonth: z
    .coerce.number()
    .int()
    .min(1)
    .max(12),

  expiryYear: z
    .coerce.number()
    .int()
    .min(new Date().getFullYear()),

  paymentToken: z.string().trim().min(1).optional(),

  userId: z
    .union([z.string(), z.number(), z.bigint()])
    .transform((val) => BigInt(val)),

  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});

const cardDetailIdSchema = z.object({
  id: z.coerce.string(),
});

export { paymentCardDetailsSchema, cardDetailIdSchema };
