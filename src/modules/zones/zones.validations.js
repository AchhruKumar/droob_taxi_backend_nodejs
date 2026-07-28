import { z } from "zod";

export const zonePolygonPointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const zoneTranslationSchema = z.object({
  languageCode: z.string(),
  name: z.string().min(1),
  description: z.string().optional(),
});

export const createZoneSchema = z.object({
  city: z.string().optional(),
  commission: z.number().min(0),
  multiplier: z.number().min(0),
  disableRegularPackages: z.boolean().default(false),
  isVisible: z.boolean().default(true),
  isActive: z.boolean().default(true),
  createdAt: z.string().datetime().transform((v) => new Date(v)),
  polygon: z.array(zonePolygonPointSchema).min(3).optional(),
  translation: z.array(zoneTranslationSchema).min(1)
});

export const updateZoneSchema = z.object({
  city: z.string().optional(),
  commission: z.number().min(0).optional(),
  multiplier: z.number().min(0).optional(),
  disableRegularPackages: z.boolean().optional(),
  isVisible: z.boolean().optional(),
  isActive: z.boolean().optional(),
  polygon: z
    .array(zonePolygonPointSchema)
    .optional()
    .refine(
      (val) => !val || val.length >= 3,
      { message: "Polygon must have at least 3 points" }
    ),
     translation: z.array(zoneTranslationSchema).min(1)
});
