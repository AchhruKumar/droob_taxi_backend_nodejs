import { bigint, z } from 'zod'

// Enum validation for approvalStatus
const ApprovalStatusEnum = z.enum(["pending", "approved", "rejected"]);

export const DocumentTypeEnum = z.enum([
  'national_id',
  'license',
  'insurance',
  'registration',
  'permit',
  'vehicle_fitness',
  'exterior_front',
  'exterior_back',
  'other'
])

export const DocumentTargetEnum = z.enum(['driver', 'vehicle'])

const vehicleCategorySchema = z.object({
  name: z.string().trim().toLowerCase(), // Adjust max as needed
  description: z.string().optional(),
  languageCode: z.coerce.string()
})

/** 🔹 Zod Validation Schemas */
// const vehicleTypeSchema = z.object({
//   name: z.string().min(2).trim(),
//   categoryId: z
//     .union([z.string(), z.number()])
//     .transform((val) => BigInt(val)), // Ensure it converts properly
//   for: z.string(),
//   pricing: z.object({
//     baseFare: z.number().min(0),
//     perUnitDistance: z.number().min(0),
//     distanceUnit: z.enum(["km", "mile"]),
//     perUnitTime: z.number().min(0),
//     timeUnit: z.enum(["sec", "min", "hour"]),
//     surgeMultiplier: z.number().min(1),
//     waitingCharge: z.number().min(0),
//     waitingUnit: z.enum(["sec", "min", "hour"]),
//     currency: z.string().length(3),
//   }),
// });

// Vehicle schema validation


const vehicleTypeTranslationSchema = z.object({
  name: z.string().min(2).trim(),
  languageCode: z.string()
});

const vehicleTypeSchema = z.object({
  translation: z.array(vehicleTypeTranslationSchema),
  categoryId: z.union([z.string(), z.number()]).transform(val => BigInt(val)),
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
    perMinuteCharge: z.number().min(0),
    minimumFare: z.number().min(0),
    minSurgeCharges: z.number().min(0)
  })
});

// const ARABIC_LETTERS_REGEX = /[ابجدرسصطعقكلمنهوي]/g;
// const DIGITS_REGEX = /[0-9]/g;

// function parseSaudiPlate(value) {
//   const letters = value.match(ARABIC_LETTERS_REGEX) || [];
//   const digits = value.match(DIGITS_REGEX) || [];

//   if (letters.length !== 3 || digits.length !== 4) {
//     return null;
//   }

//   return {
//     letters,
//     number: digits.join(""),
//     normalized: `${letters.join("")}${digits.join("")}`
//   };
// }

const ARABIC_LETTERS = "ابجدرسصطعقكلمنهوي";

const EN_TO_AR = {
  A: "ا",
  B: "ب",
  J: "ج",
  D: "د",
  R: "ر",
  S: "س",
  X: "ص",
  T: "ط",
  E: "ع",
  G: "ق",
  K: "ك",
  L: "ل",
  Z: "م",
  N: "ن",
  H: "ه",
  U: "و",
  V: "ي",
};

const ARABIC_LETTERS_REGEX = new RegExp(`[${ARABIC_LETTERS}]`, "g");
const ENGLISH_LETTERS_REGEX = /[A-Z]/gi;
const DIGITS_REGEX = /[0-9]/g;

function normalizePlateInput(value) {
  return value
    .toUpperCase()
    .replace(ENGLISH_LETTERS_REGEX, (ch) => EN_TO_AR[ch] || "");
}

function parseSaudiPlate(value) {
  const normalizedInput = normalizePlateInput(value);

  const letters = normalizedInput.match(ARABIC_LETTERS_REGEX) || [];
  const digits = normalizedInput.match(DIGITS_REGEX) || [];

  if (letters.length !== 3 || digits.length !== 4) {
    return null;
  }

  return {
    letters,
    number: digits.join(""),
    normalized: `${letters.join("")}${digits.join("")}`,
  };
}

const vehicleSchema = z.object({
    vehicleTypeId: z.union([z.string(), z.number()]).transform((v) => BigInt(v)),
    make: z.coerce.bigint(),
    vehicleModelName: z.string().optional(),
    model: z.string().optional(),
    year: z.coerce.number().optional(),
    licensePlate: z.string().trim(),
    licensePlateLeft: z.string().trim().optional(),
    licensePlateMiddle: z.string().trim().optional(),
    licensePlateRight: z.string().trim().optional(),
    licensePlateNumber: z.string().trim().optional(),
    sequenceNumber: z.string().optional(),
    drivingLicense: z.string().optional(),
    color: z.string().optional(),
    maxRiders: z.coerce.number().default(1),
    isApproved: z.boolean().default(false).optional(),
    approvalStatus: ApprovalStatusEnum.default("pending").optional(),
    colorId: z.coerce.bigint().optional(),
    modelId: z.coerce.bigint().optional(),
  })


const documentSchema = z.object({
  driverId: z.coerce.bigint(),
  documentType: DocumentTypeEnum,
  targetFor: DocumentTargetEnum.optional(),
  filekey: z.string(),
  fileType: z.string(),
  note: z.string().optional().nullable()
})

const vehicleBrandSchema = z.object({
  name: z.string().toLowerCase().trim(),
  languageCode: z.coerce.string()
});


//
// Common Translation Schema
//
const translationSchema = z.object({
  languageCode: z.string(),
  name: z.string()
});

const updateTranslationSchema = z.object({
  id: z.bigint().optional(),
  languageCode: z.string(),
  name: z.string()
});

//
// Vehicle Colors
//
export const createVehicleColorSchema = z.object({
  translations: z.array(translationSchema)
});

export const updateVehicleColorSchema = z.object({
  id: z.bigint(),
  translations: z.array(updateTranslationSchema).optional()
});

//
// Vehicle Models
//
export const createVehicleModelSchema = z.object({
  brandId: z.coerce.bigint(),
  translations: z.array(translationSchema)
});

export const updateVehicleModelSchema = z.object({
  id: z.coerce.bigint(),
  brandId: z.coerce.bigint().optional(),
  translations: z.array(updateTranslationSchema).optional()
});

export {
  vehicleSchema,
  vehicleTypeSchema,
  documentSchema,
  vehicleCategorySchema,
  vehicleBrandSchema,
  vehicleTypeTranslationSchema
}