import { z } from "zod";

// Enum for discount types
const DiscountType = z.enum(["percentage", "flat", "free_ride"]);

// Coupon schema validation
// export const couponSchema = z.object({
//     code: z.string().min(3, "Coupon code must be at least 3 characters long."),
//     description: z.string().optional(),
//     discountType: DiscountType,
//     discountValue: z.number().min(0, "Discount value must be non-negative."),
//     maxDiscount: z.number().min(0, "Max discount must be non-negative.").optional(),
//     minFare: z.number().min(0, "Minimum fare must be non-negative.").optional(),
//     firstRideOnly: z.boolean().default(false),
//     usageLimit: z.number().int().min(1, "Usage limit must be at least 1.").optional(),
//     perUserLimit: z.number().int().min(1, "Per user limit must be at least 1.").optional(),
//     applicableRides: z.string().optional(),
//     applicableVehicles: z.string().optional(),
//     startDate: z.preprocess((arg) => new Date(arg), z.date()),
//     expiryDate: z.preprocess((arg) => new Date(arg), z.date()),
//     isActive: z.boolean().default(true),
// });

const CouponSchema = z.object({
  discountType: DiscountType.optional(),
  discountValue: z.number().min(0).optional(),
  maxDiscount: z.number().min(0).optional(),
  minFare: z.number().min(0).optional(),
  firstRideOnly: z.boolean().default(false).optional(),
  isPublic: z.boolean().default(false).optional(),
  usageLimit: z.number().min(1).optional(),
  perUserLimit: z.number().min(1).optional(),
  applicableRides: z.string().optional(),
  applicableVehicles: z.array(z.coerce.bigint()).optional(),
  startDate: z.coerce.date().optional(), // ensures string -> Date conversion
  expiryDate: z.coerce.date().optional(),
  isActive: z.boolean().default(true).optional(),
  totalRedemptions: z.number().min(0).default(0).optional(),
});

const CouponTranslationSchema = z.object({
  languageCode: z.string().min(2).max(5).optional(), // Validates languageCode length, e.g., 'en', 'es'
  code: z.string().max(20).optional(), // Coupon code should have max length of 20
  description: z.string().max(1000).optional(), // Optional: You can limit description length
});

// Coupon redemption schema validation
const applyCouponSchema = z.object({
  userId: z.bigint().positive("Invalid user ID."),
  couponId: z.bigint().positive("Invalid coupon ID."),
  redeemedAt: z.date().default(() => new Date()),
});

export { applyCouponSchema, CouponSchema, CouponTranslationSchema };
