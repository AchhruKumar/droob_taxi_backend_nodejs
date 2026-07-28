import {z} from 'zod'

// DurationType enum
const DurationTypeEnum = z.enum(["days", "months"]);
const TopUpTypeEnum = z.enum(["normal", "special"]);

export const subscriptionPlanTranslationSchema = z.object({
  languageCode: z.string(),
  name: z.string().min(1),
  description: z.string().optional(),
});

export const topUpPlanTranslationSchema = z.object({
  languageCode: z.string(),
  name: z.string().min(1),
  description: z.string().optional(),
});


const subscriptionPlanSchema = z.object({
  name: z.string().trim().toLowerCase().optional(),
  description: z.string().optional().optional(),
  durationType: DurationTypeEnum.optional().default("months"),
  duration: z.number().int().nonnegative().optional().default(0),
  price: z.number().nonnegative().optional().default(0.0),
  isActive: z.boolean().optional().default(true),
  isPublic: z.boolean().optional().default(true),
  translations: z.array(subscriptionPlanTranslationSchema)
});

const baseTopupPlanSchema = {
  name: z.string().trim().toLowerCase().optional(),
  description: z.string().optional(),
  type:TopUpTypeEnum.default("normal").optional(),
  durationType: z.enum(["days", "months"]).optional(),
  duration: z.number().min(0).optional(),
  price: z.preprocess((v) => Number(v), z.number().nonnegative()).optional(),
  rideCount: z.number().min(0).optional(),
  isActive: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  translations: z.array(subscriptionPlanTranslationSchema).optional()
};

const topupPlanSchema = z.object(baseTopupPlanSchema);

const updateTopupPlanSchema = z.object({
  ...baseTopupPlanSchema,
});

export default {
  subscriptionPlanSchema,
  topupPlanSchema,
  updateTopupPlanSchema,
}