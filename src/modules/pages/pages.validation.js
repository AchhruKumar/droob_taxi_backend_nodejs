// utils/validation/staticPage.schema.js

import { z } from "zod";

export const createStaticPageSchema = z.object({
  title: z.string().min(1, "Title is required"),
  content: z.string().min(1, "Content is required"),
  slug: z.string().optional(), // Can be auto-generated
});

export const updateStaticPageSchema = createStaticPageSchema.partial();
