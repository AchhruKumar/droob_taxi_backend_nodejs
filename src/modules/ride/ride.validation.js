import { z } from 'zod'

const rideSchema = z.object({
  driverId: z
  .union([z.string(), z.number()])
  .transform((val) => BigInt(val)).optional(),
  userId: z
  .union([z.string(), z.number()])
  .transform((val) => BigInt(val)).optional(),
  vehicleId: z
      .union([z.string(), z.number()])
      .transform((val) => BigInt(val)).optional(),
  vehicleTypeId: z
  .union([z.string(), z.number()])
  .transform((val) => BigInt(val)),
  type: z.enum(['standard', 'scheduled', 'shared', 'manual']).default('standard'),
  status: z.enum([
    'requested', 'accepted', 'scheduled', 'arriving', 'arrived',
    'started', 'completed', 'canceled', 'no_show','not_found'
  ]).default('requested'),
  paymentMethod: z.enum(['cash', 'card', 'wallet', 'stc_pay','apple_pay']).default('cash'),
  pickup: z.string(),
  pickupLat: z.string(),
  pickupLng: z.string(),
  dropoff: z.string(),
  dropoffLat: z.string(),
  dropoffLng: z.string(),
  polyline: z.string(),
  fare: z.number(),
  distance: z.number().default(0.0),
  duration: z.number().default(1),
  scheduledAt: z.coerce.date().nullable().optional(),
  scheduledBy: z.enum(['user', 'driver']).optional(),
  acceptedAt: z.coerce.date().nullable().optional(),
  arrivedAt: z.coerce.date().nullable().optional(),
  rideStartedAt: z.coerce.date().nullable().optional(),
  rideEndedAt: z.coerce.date().nullable().optional(),
  canceledAt: z.coerce.date().nullable().optional(),
  seats: z.number().default(1).optional(),
  malePassenger: z.number().default(0).optional(),
  femalePassenger: z.number().default(0).optional(),
  note:z.string().default("").optional(),
  discountCode: z.string().nullable().optional(),
  discountType: z.enum(['flat', 'percentage', 'free_ride']).nullable().optional(),
  
  discountValue: z.number().default(0).optional(),
  maxDiscount: z.number().default(0).optional(),
  serviceType:z.enum(['ride','food']).optional()
})

const ridePaymentSchema = z.object({
  rideId: z.bigint(),
  userId: z.bigint().nullable().optional(),
  paymentMethod: z.enum(['cash', 'wallet','stc_pay','apple_pay']).default('cash'),
  transactionId: z.string().nullable().optional(),
  baseFare: z.number(),
  surgeCharges: z.number().optional().default(0.0),
  waitingCharges: z.number().optional().default(0.0),
  grossFare: z.number(),
  discountAmount: z.number().nullable().optional(),
  totalFare: z.number(),
  userPaidFare: z.number().nullable().optional(),
  platformCommission: z.number().nullable().optional(),
  platformEarnings: z.number().nullable().optional(),
  driverEarnings: z.number().nullable().optional(),
  taxRate: z.number().optional().default(15.0),
  taxAmount: z.number().optional().default(0.0),
  taxInclusive: z.boolean().optional().default(true),
  taxType: z.string().nullable().optional(),
  status: z.enum(['pending', 'initiated', 'paid', 'failed', 'refunded', 'disputed']).default('pending'),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});

const ridePassengerSchema = z.object({
  firstName: z.string(),
  lastName: z.string().nullable().optional(),
  email: z.string().email().nullable().optional(),
  countryCode: z.string(),
  phoneNumber: z.string(),
  documentType: z.string().optional(),
  documentId: z.string().optional()
})

const rideStatusLogSchema = z.object({
  rideId: z
  .union([z.string(), z.number()])
  .transform((val) => BigInt(val)),
  status: z.enum([
    'requested', 'accepted', 'scheduled', 'arriving', 'arrived',
    'started', 'completed', 'canceled', 'no_show',
  ]).default('requested')
})

const rideChatSchema = z.object({
  rideId: z.union([z.string(), z.number(), z.bigint()])
    .transform((val) => BigInt(val))
    .refine(val => val > 0n, { message: 'rideId must be a positive BigInt' }),
  senderId: z.union([z.string(), z.number(), z.bigint()])
    .transform((val) => BigInt(val))
    .refine(val => val > 0n, { message: 'senderId must be a positive BigInt' }),
  message: z.string().nullable().optional(),
  type: z.enum(['text', 'image', 'video', 'file']).optional().default('text'),
  mediaURL: z.string().nullable().optional(),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});

const DriverSessionSchema = z.object({
  driverId: z.string(), // `${detail.id}` → likely a BigInt to string
  fullName: z.string(), // `${detail.firstName} ${detail.lastName}}`
  profile: z.string().nullable(), // `${detail.profileImg}` (can be null)
  
  vehicleId: z.string(), // `${detail.Vehicles.id}`
  vehicleTypeId: z.string(), // `${detail.Vehicles.vehicleType.id}`
  vehicleType: z.string(), // `${detail.Vehicles.vehicleType.name}`
  vehicleNumber: z.string(), // `${detail.Vehicles.licensePlate}`
  vehicleTypeFor: z.string(), // `${detail.Vehicles.vehicleType.for}`
  vehicleModel: z.string(), // `${detail.Vehicles.model}`
  vehicleMake: z.string(), // `${detail.Vehicles.make}`

  status: z.literal("available"), // fixed value in your object
  currentRideType: z.string().nullable(), // empty string by default
  available_seats: z.string(), // `${detail.Vehicles.maxRiders}` → string

  isLocked: z.enum(["true", "false"]), // `String(false)` → always string
  isSharingRideMode: z.boolean(), // direct boolean (not stringified)
});

export {
  rideSchema,
  ridePaymentSchema,
  ridePassengerSchema,
  rideStatusLogSchema,
  rideChatSchema,
  DriverSessionSchema
}