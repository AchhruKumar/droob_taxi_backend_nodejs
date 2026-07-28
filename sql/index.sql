DROP VIEW IF EXISTS "UserInfo";

CREATE OR REPLACE VIEW "UserInfo" AS
SELECT 
  p.id AS id,
  a.id AS auth_id,
  a."email",
  a."phoneNumber",
  a."countryCode",
  a."password",
  a."isEmailVerified",
  a."isPhoneVerified",
  a."isBlocked",
  a."isDeleted",
  a."deletedAt",
  a."roleId",
  a."isAvailable",
  a."isSuspended",
  a."isWalletBalanceLow",
  a."role_name"
  a."roleId",
  r."name" AS role_name,
  p."firstName",
  p."lastName",
  p."profileImg",
  p."rating",
  p."language",
  f."token" AS fcm_token
FROM "Auth" a
LEFT JOIN "Profiles" p ON a.id = p."authId"
LEFT JOIN "Roles" r ON a."roleId" = r.id
LEFT JOIN "FCMToken" f ON f."userId" = p.id;

DROP VIEW IF EXISTS "VehicleInfo";

CREATE OR REPLACE VIEW "VehicleInfo" AS
SELECT 
  v.id AS vehicle_id,
  v."driverId",
  v."vehicleTypeId",
  v.make,
  v.model,
  v.year,
  v."licensePlate",
  v."drivingLicense",
  v.color,
  v."maxRiders",
  v."isApproved",
  v."approvalStatus",
  v."createdAt" AS vehicle_createdAt,
  v."updatedAt" AS vehicle_updatedAt,

  -- Vehicle Type
  vt_trans.name AS vehicle_type_name,
  vt."for" AS vehicle_for,
  vt."maxPassengers",
  vt."isActive" AS vehicle_type_active,
  vt."createdAt" AS vehicle_type_createdAt,
  vt."updatedAt" AS vehicle_type_updatedAt,

  -- Vehicle Category
  vc_trans.name AS category_name,
  vc_trans.description AS category_description,
  vc.id AS category_id,

  -- Vehicle Pricing
  vp.id AS pricing_id,
  vp."baseFare",
  vp."perUnitDistance",
  vp."distanceUnit",
  vp."perUnitTime",
  vp."timeUnit",
  vp."surgeMultiplier",
  vp."waitingCharge",
  vp."waitingUnit",
  vp.currency,
  vp."createdAt" AS pricing_createdAt,
  vp."updatedAt" AS pricing_updatedAt,

  -- Language (same for both translation tables)
  vt_trans."languageCode" AS language_code

FROM "Vehicles" v
JOIN "VehicleTypes" vt ON vt.id = v."vehicleTypeId"

-- Vehicle Type Translation
LEFT JOIN "VehicleTypesTranslation" vt_trans 
  ON vt_trans."vehicleTypeId" = vt.id

-- Vehicle Category
JOIN "VehicleCategory" vc ON vc.id = vt."categoryId"

-- Vehicle Category Translation (joined on the same languageCode to avoid duplicates)
LEFT JOIN "VehicleCategoryTranslation" vc_trans 
  ON vc_trans."categoryId" = vc.id
 AND vc_trans."languageCode" = vt_trans."languageCode"

-- Pricing
LEFT JOIN "VehiclePricing" vp ON vp."vehicleTypeId" = vt.id;


-- Test

CREATE OR REPLACE VIEW "VehicleInfo" AS
SELECT 
  v.id AS vehicle_id,
  v."driverId",
  v."vehicleTypeId",
  vm_trans.name AS make,   -- ✅ replaced ID with name
  v.model,
  v.year,
  v."licensePlate",
  v."drivingLicense",
  v.color,
  v."maxRiders",
  v."isApproved",
  v."approvalStatus",
  v."createdAt" AS vehicle_createdAt,
  v."updatedAt" AS vehicle_updatedAt,

  -- Vehicle Type
  vt_trans.name AS vehicle_type_name,
  vt."for" AS vehicle_for,
  vt."maxPassengers",
  vt."isActive" AS vehicle_type_active,
  vt."createdAt" AS vehicle_type_createdAt,
  vt."updatedAt" AS vehicle_type_updatedAt,

  -- Vehicle Category
  vc_trans.name AS category_name,
  vc_trans.description AS category_description,
  vc.id AS category_id,

  -- Vehicle Pricing
  vp.id AS pricing_id,
  vp."baseFare",
  vp."perUnitDistance",
  vp."distanceUnit",
  vp."perUnitTime",
  vp."timeUnit",
  vp."surgeMultiplier",
  vp."waitingCharge",
  vp."waitingUnit",
  vp.currency,
  vp."createdAt" AS pricing_createdAt,
  vp."updatedAt" AS pricing_updatedAt,

  -- Language (same for all translations)
  vt_trans."languageCode" AS language_code

FROM "Vehicles" v
JOIN "VehicleTypes" vt 
  ON vt.id = v."vehicleTypeId"

-- Vehicle Make (cast added)
JOIN "VehicleBrand" vm 
  ON vm.id = v.make::bigint

LEFT JOIN "VehicleBrandTranslation" vm_trans 
  ON vm_trans."brandId" = vm.id

-- Vehicle Type Translation
LEFT JOIN "VehicleTypesTranslation" vt_trans 
  ON vt_trans."vehicleTypeId" = vt.id

-- Vehicle Category
JOIN "VehicleCategory" vc 
  ON vc.id = vt."categoryId"

-- Vehicle Category Translation (joined on same languageCode)
LEFT JOIN "VehicleCategoryTranslation" vc_trans 
  ON vc_trans."categoryId" = vc.id
 AND vc_trans."languageCode" = vt_trans."languageCode"

-- Pricing
LEFT JOIN "VehiclePricing" vp 
  ON vp."vehicleTypeId" = vt.id;


-- CREATE VIEW "VehicleInfo" AS
-- SELECT 
--   v.id AS vehicle_id,
--   v."driverId",
--   v."vehicleTypeId",
--   v.make,
--   v.model,
--   v.year,
--   v."licensePlate",
--   v."drivingLicense",
--   v.color,
--   v."maxRiders",
--   v."isApproved",
--   v."approvalStatus",
--   v."createdAt" AS vehicle_createdAt,
--   v."updatedAt" AS vehicle_updatedAt,

--   -- Vehicle Type
--   vt_trans.name AS vehicle_type_name,
--   vt."for" AS vehicle_for,
--   vt."maxPassengers",
--   vt."isActive" AS vehicle_type_active,
--   vt."createdAt" AS vehicle_type_createdAt,
--   vt."updatedAt" AS vehicle_type_updatedAt,

--   -- Vehicle Category
--   vc_trans.name AS category_name,
--   vc_trans.description AS category_description,
--   vc.id AS category_id,

--   -- Vehicle Pricing
--   vp.id AS pricing_id,
--   vp."baseFare",
--   vp."perUnitDistance",
--   vp."distanceUnit",
--   vp."perUnitTime",
--   vp."timeUnit",
--   vp."surgeMultiplier",
--   vp."waitingCharge",
--   vp."waitingUnit",
--   vp.currency,
--   vp."createdAt" AS pricing_createdAt,
--   vp."updatedAt" AS pricing_updatedAt,

--   -- Add language code for identification
--   vt_trans."languageCode" AS vehicle_type_language,
--   vc_trans."languageCode" AS category_language

-- FROM "Vehicles" v
-- JOIN "VehicleTypes" vt ON vt.id = v."vehicleTypeId"
-- LEFT JOIN "VehicleTypesTranslation" vt_trans 
--   ON vt_trans."vehicleTypeId" = vt.id
-- JOIN "VehicleCategory" vc ON vc.id = vt."categoryId"
-- LEFT JOIN "VehicleCategoryTranslation" vc_trans 
--   ON vc_trans."categoryId" = vc.id
-- LEFT JOIN "VehiclePricing" vp ON vp."vehicleTypeId" = vt.id;



-- CREATE VIEW "VehicleInfo" AS
-- SELECT 
--   v.id AS vehicle_id,
--   v."driverId",
--   v."vehicleTypeId",
--   v.make,
--   v.model,
--   v.year,
--   v."licensePlate",
--   v."drivingLicense",
--   v.color,
--   v."maxRiders",
--   v."isApproved",
--   v."approvalStatus",
--   v."createdAt" AS vehicle_createdAt,
--   v."updatedAt" AS vehicle_updatedAt,

--   -- Vehicle Type
--   vt.name AS vehicle_type_name,
--   vt."for" AS vehicle_for,
--   vt."maxPassengers",
--   vt."isActive" AS vehicle_type_active,
--   vt."createdAt" AS vehicle_type_createdAt,
--   vt."updatedAt" AS vehicle_type_updatedAt,

--   -- Vehicle Category
--   vc.id AS category_id,
--   vc.name AS category_name,
--   vc.description AS category_description,

--   -- Vehicle Pricing
--   vp.id AS pricing_id,
--   vp."baseFare",
--   vp."perUnitDistance",
--   vp."distanceUnit",
--   vp."perUnitTime",
--   vp."timeUnit",
--   vp."surgeMultiplier",
--   vp."waitingCharge",
--   vp."waitingUnit",
--   vp.currency,
--   vp."createdAt" AS pricing_createdAt,
--   vp."updatedAt" AS pricing_updatedAt

-- FROM "Vehicles" v
-- JOIN "VehicleTypes" vt ON vt.id = v."vehicleTypeId"
-- JOIN "VehicleCategory" vc ON vc.id = vt."categoryId"
-- LEFT JOIN "VehiclePricing" vp ON vp."vehicleTypeId" = vt.id;



-- CREATE OR REPLACE VIEW "UserInfo" AS
-- SELECT 
--   p.id AS id,
--   a.id AS auth_id,
--   a."email",
--   a."phoneNumber",
--   a."countryCode",
--   a."password",
--   a."isEmailVerified",
--   a."isPhoneVerified",
--   a."isBlocked",
--   a."roleId",
--   r."name" AS role_name,
--   p."firstName",
--   p."lastName",
--   p."profileImg",
--   p."rating",
--   f."token" AS fcm_token
-- FROM "Auth" a
-- LEFT JOIN "Profiles" p ON a.id = p."authId"
-- LEFT JOIN "Roles" r ON a."roleId" = r.id
-- LEFT JOIN "FCMToken" f ON f."userId" = p.id;
