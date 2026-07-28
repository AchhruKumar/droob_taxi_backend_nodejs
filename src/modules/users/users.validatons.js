import { z } from "zod";

// ✅ Management User Schema
const managementUserSchema = z.object({
  firstName: z.string(),
  lastName: z.string(),
  profileImg: z.string().optional(),
  email: z.string().email(),
  phoneNumber: z.string().optional(),
  countryCode: z.string().optional(),
  roleId: z.coerce.string(),
  roleName: z.string().optional(),
});

// ✅ Grant Gift Rides Schema

const grantGiftSchema = z.object({
  captainId: z.string().min(1),
  rides: z.number().min(1),
  planType: z.string().optional(),
  // note: z.string().optional(),
});

export {
  managementUserSchema,
  grantGiftSchema, // ✅ export here
};
