import { z } from "zod";

// Zod Schema for Validation
const addressSchema = z.object({
  title: z.string(),
  address: z.string(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  type: z.string(),
  buildingNumber: z.string().optional().nullable(),
  unitNumber: z.string().optional().nullable(),    
  landmark: z.string().optional().nullable(),       
  notes: z.string().optional().nullable(),        
  isPrimary: z.boolean().default(false),          
});

export {
    addressSchema
}