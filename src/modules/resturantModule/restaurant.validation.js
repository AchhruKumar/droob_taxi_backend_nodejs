import { bigint, z } from "zod";

// Enum validation for approvalStatus
const ApprovalStatusEnum = z.enum(["pending", "approved", "rejected"]);

export const DocumentTypeEnum = z.enum([
  "national_id",
  "license",
  "insurance",
  "registration",
  "permit",
  "vehicle_fitness",
  "other",
]);

export const DocumentTargetEnum = z.enum(["driver", "vehicle"]);

const resturantCategorySchema = z.object({
  name: z.string().trim().toLowerCase(), // Adjust max as needed
  description: z.string().optional(),
  languageCode: z.coerce.string(),
});
const resturantSubCategorySchema = z.object({
  name: z.string().trim().toLowerCase(), // Adjust max as needed
  description: z.string().optional(),
  languageCode: z.coerce.string(),
  // categoryId: z.coerce.bigint(),
});

const resturantMenuSchema = z.object({
  name: z.string().trim().toLowerCase(), // Adjust max as needed
  description: z.string().optional(),
  languageCode: z.coerce.string(),
  // categoryId: z.coerce.bigint(),
});
const vehicleTypeTranslationSchema = z.object({
  name: z.string().min(2).trim(),
  languageCode: z.string(),
});

const vehicleTypeSchema = z.object({
  translation: z.array(vehicleTypeTranslationSchema),
  categoryId: z.union([z.string(), z.number()]).transform((val) => BigInt(val)),
  for: z.string(),
  pricing: z.object({
    baseFare: z.number().min(0),
    perUnitDistance: z.number().min(0),
    distanceUnit: z.enum(["km", "mile"]),
    perUnitTime: z.number().min(0),
    timeUnit: z.enum(["sec", "min", "hour"]),
    surgeMultiplier: z.number().min(1),
    waitingCharge: z.number().min(0),
    waitingUnit: z.enum(["sec", "min", "hour"]),
    currency: z.string().length(3),
  }),
});

const vehicleSchema = z.object({
  vehicleTypeId: z
    .union([z.string(), z.number()])
    .transform((val) => BigInt(val)), // Ensure it converts properly
  make: z.string(),
  model: z.string().optional(),
  year: z.coerce.number(),
  licensePlate: z.string().toLowerCase().trim(),
  drivingLicense: z.string().optional(),
  color: z.string().optional(),
  maxRiders: z.coerce.number().default(1), // Standard SUV/van limits
  isApproved: z.boolean().default(false).optional(),
  approvalStatus: ApprovalStatusEnum.default("pending").optional(),
});

const documentSchema = z.object({
  driverId: z.coerce.bigint(),
  documentType: DocumentTypeEnum,
  targetFor: DocumentTargetEnum.optional(),
  filekey: z.string(),
  fileType: z.string(),
  note: z.string().optional().nullable(),
});

const vehicleBrandSchema = z.object({
  name: z.string().toLowerCase().trim(),
  languageCode: z.coerce.string(),
});

const resturantUserSchema = z.object({
  firstName: z.string(),
  lastName: z.string(),
  profileImg: z.string().optional(),
  email: z.string().email(),
  phoneNumber: z.string().optional(),
  countryCode: z.string().optional(),
  roleName: z.string(),
  cuisine: z.string().optional(),
});

const restaurantVehicleSchema = z.object({
  status: z.string().default("active"),
  type: z.string(),
  color: z.string(),
  name: z.string(),
  vehicleNumber: z.string(),
  model: z.string(),
});

const attributeSchema = z.object({
  translations: z
    .array(
      z.object({
        languageCode: z.enum(["en", "ar"]),
        name: z
          .string()
          .trim()
          .min(1, "Name is required")
          .max(100, "Name is too long"),
      })
    )
    .min(2, "English and Arabic translations are required"),
});

export {
  vehicleSchema,
  vehicleTypeSchema,
  documentSchema,
  resturantCategorySchema,
  vehicleBrandSchema,
  vehicleTypeTranslationSchema,
  resturantSubCategorySchema,
  resturantUserSchema,
  resturantMenuSchema,
  restaurantVehicleSchema,
  attributeSchema,
};
