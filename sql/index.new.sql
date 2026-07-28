
-- DROP VIEW IF EXISTS "UserInfo";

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
--   a."isDeleted",
--   a."deletedAt",
--   a."roleId",
--   a."isSuspended",
--   r."name" AS role_name,
--   p."firstName",
--   p."lastName",
--   p."profileImg",
--   p."rating",
--   p."language",
--   f."token" AS fcm_token,

--   -- ✅ Subscription status
--   CASE 
--     WHEN EXISTS (
--       SELECT 1 
--       FROM "userSubscription" us 
--       WHERE us."userId" = p.id 
--         AND us."isActive" = TRUE 
--         AND us."planStatus" = 'active'
--     ) THEN TRUE 
--     ELSE FALSE 
--   END AS "isSubscribed",

--   -- ✅ Top-up package status
--   CASE 
--     WHEN EXISTS (
--       SELECT 1 
--       FROM "userTopUp" ut 
--       WHERE ut."userId" = p.id 
--         AND ut."isActive" = TRUE 
--         AND ut."planStatus" = 'active'
--     ) THEN TRUE 
--     ELSE FALSE 
--   END AS "isPackagePurchased",

--   -- ✅ Total completed rides (for drivers only)
--   COALESCE((
--     SELECT COUNT(*) 
--     FROM "Rides" rds 
--     WHERE rds."driverId" = p.id 
--       AND rds."status" = 'completed'
--   ), 0) AS "totalCompletedRides"

-- FROM "Auth" a
-- LEFT JOIN "Profiles" p ON a.id = p."authId"
-- LEFT JOIN "Roles" r ON a."roleId" = r.id
-- LEFT JOIN "FCMToken" f ON f."userId" = p.id;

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
  a."isSuspended",
  a."isWalletBalanceLow",
  r."name" AS role_name,
  p."firstName",
  p."lastName",
  p."profileImg",
  p."rating",
  p."language",
  p."dateOfBirth_gregorian",
  p."dateOfBirth_hijri",
  p."nationalId",
  p."isSaudiNational",
  f."token" AS fcm_token,
  a."isVehicleUploaded",
  a."isDocumentUploaded",
  a."isBankUploaded",
  p."rejectionNote",
  p."rejectionParts",

  -- ✅ Subscription status
  CASE 
    WHEN EXISTS (
      SELECT 1 
      FROM "userSubscription" us 
      WHERE us."userId" = p.id 
        AND us."isActive" = TRUE 
        AND us."planStatus" = 'active'
    ) THEN TRUE 
    ELSE FALSE 
  END AS "isSubscribed",

  -- ✅ Top-up package status
  CASE 
    WHEN EXISTS (
      SELECT 1 
      FROM "userTopUp" ut 
      WHERE ut."userId" = p.id 
        AND ut."isActive" = TRUE 
        AND ut."planStatus" = 'active'
    ) THEN TRUE 
    ELSE FALSE 
  END AS "isPackagePurchased",

  -- ✅ Total completed rides (for drivers only)
  COALESCE((
    SELECT COUNT(*) 
    FROM "Rides" rds 
    WHERE rds."driverId" = p.id 
      AND rds."status" = 'completed'
  ), 0) AS "totalCompletedRides",

  -- ✅ Driver online status
  CASE 
    WHEN ds."driverId" IS NOT NULL THEN TRUE 
    ELSE FALSE 
  END AS "isOnline",

  -- ✅ Driver busy status
  CASE 
    WHEN ds."driverId" IS NOT NULL AND ds."status" != 'available' THEN TRUE 
    ELSE FALSE 
  END AS "isBusy"

FROM "Auth" a
LEFT JOIN "Profiles" p ON a.id = p."authId"
LEFT JOIN "Roles" r ON a."roleId" = r.id
LEFT JOIN "FCMToken" f ON f."userId" = p.id
LEFT JOIN "DriverSession" ds ON ds."driverId" = p.id;









DROP VIEW IF EXISTS "VehicleInfo";
CREATE OR REPLACE VIEW "VehicleInfo" AS
SELECT 
  v.id AS vehicle_id,
  v."driverId",
  v."vehicleTypeId",
  vm_trans.name AS make,   -- brand name

  -- 🔥 MODEL (translated)
  mdl_trans.name AS model,

  v.year,
  v."licensePlate",
  v."drivingLicense",

  -- 🔥 COLOR (translated)
  color_trans.name AS color,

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

  -- Language
  vt_trans."languageCode" AS language_code

FROM "Vehicles" v
JOIN "VehicleTypes" vt 
  ON vt.id = v."vehicleTypeId"

-- BRAND
JOIN "VehicleBrand" vm 
  ON vm.id = v.make::bigint

LEFT JOIN "VehicleBrandTranslation" vm_trans 
  ON vm_trans."brandId" = vm.id

-- 🔥 MODEL JOIN (added)
LEFT JOIN "VehicleModel" mdl
  ON mdl.id = v."modelId"

LEFT JOIN "VehicleModelTranslation" mdl_trans
  ON mdl_trans."modelId" = mdl.id
 AND mdl_trans."languageCode" = vm_trans."languageCode"

-- 🔥 COLOR JOIN (added)
LEFT JOIN "VehicleColors" color
  ON color.id = v."colorId"

LEFT JOIN "VehicleColorTranslation" color_trans
  ON color_trans."colorId" = color.id
 AND color_trans."languageCode" = vm_trans."languageCode"

-- TYPE TRANSLATION
LEFT JOIN "VehicleTypesTranslation" vt_trans 
  ON vt_trans."vehicleTypeId" = vt.id

-- CATEGORY
JOIN "VehicleCategory" vc 
  ON vc.id = vt."categoryId"

LEFT JOIN "VehicleCategoryTranslation" vc_trans 
  ON vc_trans."categoryId" = vc.id
 AND vc_trans."languageCode" = vt_trans."languageCode"

-- PRICING
LEFT JOIN "VehiclePricing" vp 
  ON vp."vehicleTypeId" = vt.id;



-- DROP VIEW IF EXISTS "VehicleInfo";

-- CREATE OR REPLACE VIEW "VehicleInfo" AS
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

--   -- Language (same for both translation tables)
--   vt_trans."languageCode" AS language_code

-- FROM "Vehicles" v
-- JOIN "VehicleTypes" vt ON vt.id = v."vehicleTypeId"

-- -- Vehicle Type Translation
-- LEFT JOIN "VehicleTypesTranslation" vt_trans 
--   ON vt_trans."vehicleTypeId" = vt.id

-- -- Vehicle Category
-- JOIN "VehicleCategory" vc ON vc.id = vt."categoryId"

-- -- Vehicle Category Translation (joined on the same languageCode to avoid duplicates)
-- LEFT JOIN "VehicleCategoryTranslation" vc_trans 
--   ON vc_trans."categoryId" = vc.id
--  AND vc_trans."languageCode" = vt_trans."languageCode"

-- -- Pricing
-- LEFT JOIN "VehiclePricing" vp ON vp."vehicleTypeId" = vt.id;


-- Test

-- CREATE OR REPLACE VIEW "VehicleInfo" AS
-- SELECT 
--   v.id AS vehicle_id,
--   v."driverId",
--   v."vehicleTypeId",
--   vm_trans.name AS make,   -- ✅ replaced ID with name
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

--   -- Language (same for all translations)
--   vt_trans."languageCode" AS language_code

-- FROM "Vehicles" v
-- JOIN "VehicleTypes" vt 
--   ON vt.id = v."vehicleTypeId"

-- -- Vehicle Make (cast added)
-- JOIN "VehicleBrand" vm 
--   ON vm.id = v.make::bigint

-- LEFT JOIN "VehicleBrandTranslation" vm_trans 
--   ON vm_trans."brandId" = vm.id

-- -- Vehicle Type Translation
-- LEFT JOIN "VehicleTypesTranslation" vt_trans 
--   ON vt_trans."vehicleTypeId" = vt.id

-- -- Vehicle Category
-- JOIN "VehicleCategory" vc 
--   ON vc.id = vt."categoryId"

-- -- Vehicle Category Translation (joined on same languageCode)
-- LEFT JOIN "VehicleCategoryTranslation" vc_trans 
--   ON vc_trans."categoryId" = vc.id
--  AND vc_trans."languageCode" = vt_trans."languageCode"

-- -- Pricing
-- LEFT JOIN "VehiclePricing" vp 
--   ON vp."vehicleTypeId" = vt.id;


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



/* ===========================================================
   🚀 MATERIALIZED ANALYTICS SYSTEM (PostgreSQL compatible)
   - Daily subscription & top-up sales
   - Plan weightage
   - Global KPI summary
   - Payment gateway breakdown
   =========================================================== */

---------------------------------------------------------------
-- 1️⃣ DAILY PURCHASE ANALYTICS
---------------------------------------------------------------
-- DROP MATERIALIZED VIEW IF EXISTS daily_purchases_analytics_mat CASCADE;

-- CREATE MATERIALIZED VIEW daily_purchases_analytics_mat AS
-- WITH min_date AS (
--   SELECT COALESCE(MIN("createdAt"), NOW()) AS start_date FROM "userSubscription"
-- )
-- SELECT
--   d::date AS date,
--   COUNT(DISTINCT us."id") AS total_subscription_purchases,
--   COALESCE(SUM(us."planPrice"), 0) AS total_subscription_amount,
--   COUNT(DISTINCT ut."id") AS total_topup_purchases,
--   COALESCE(SUM(ut."planPrice"), 0) AS total_topup_amount
-- FROM
--   generate_series(
--     (SELECT start_date FROM min_date),
--     NOW(),
--     INTERVAL '1 day'
--   ) d
-- LEFT JOIN "userSubscription" us
--   ON DATE(us."createdAt") = d::date
--   AND us."planStatus" = 'active'
--   AND us."isActive" = true
-- LEFT JOIN "userTopUp" ut
--   ON DATE(ut."createdAt") = d::date
--   AND ut."planStatus" = 'active'
--   AND ut."isActive" = true
-- GROUP BY d::date
-- ORDER BY d::date DESC;

-- CREATE INDEX IF NOT EXISTS idx_daily_purchases_analytics_mat_date
-- ON daily_purchases_analytics_mat(date);

DROP MATERIALIZED VIEW IF EXISTS daily_purchases_analytics_mat CASCADE;

CREATE MATERIALIZED VIEW daily_purchases_analytics_mat AS
WITH min_date AS (
  SELECT COALESCE(MIN("createdAt")::date, CURRENT_DATE) AS start_date
  FROM "userSubscription"
)
SELECT
  d::date AS date,
  COUNT(DISTINCT us."id") AS total_subscription_purchases,
  COALESCE(SUM(us."planPrice"), 0) AS total_subscription_amount,
  COUNT(DISTINCT ut."id") AS total_topup_purchases,
  COALESCE(SUM(ut."planPrice"), 0) AS total_topup_amount
FROM
  generate_series(
    (SELECT start_date FROM min_date),
    CURRENT_DATE,   -- include today
    INTERVAL '1 day'
  ) d
LEFT JOIN "userSubscription" us
  ON us."createdAt" >= d::date
  AND us."createdAt" < (d::date + INTERVAL '1 day')
  AND us."planStatus" = 'active'
  AND us."isActive" = true
LEFT JOIN "userTopUp" ut
  ON ut."createdAt" >= d::date
  AND ut."createdAt" < (d::date + INTERVAL '1 day')
  AND ut."planStatus" in ('active','expired')
  AND ut."isActive" = true
GROUP BY d::date
ORDER BY d::date DESC;

CREATE INDEX IF NOT EXISTS idx_daily_purchases_analytics_mat_date
ON daily_purchases_analytics_mat(date);

---------------------------------------------------------------
-- 2️⃣ PLAN SALES WEIGHTAGE
---------------------------------------------------------------
DROP MATERIALIZED VIEW IF EXISTS plan_sales_weightage_mat CASCADE;

CREATE MATERIALIZED VIEW plan_sales_weightage_mat AS
SELECT
  'subscription' AS plan_type,
  sp."name" AS plan_name,
  COUNT(us."id") AS total_sales,
  COALESCE(SUM(us."planPrice"), 0) AS total_revenue,
  ROUND(
    100 * SUM(us."planPrice") / NULLIF(SUM(SUM(us."planPrice")) OVER(), 0),
    2
  ) AS revenue_percent
FROM "userSubscription" us
JOIN "subscriptionPlans" sp ON sp."id" = us."planId"
WHERE us."planStatus" = 'active' AND us."isActive" = true
GROUP BY sp."name"

UNION ALL

SELECT
  'topup' AS plan_type,
  tp."name" AS plan_name,
  COUNT(ut."id") AS total_sales,
  COALESCE(SUM(ut."planPrice"), 0) AS total_revenue,
  ROUND(
    100 * SUM(ut."planPrice") / NULLIF(SUM(SUM(ut."planPrice")) OVER(), 0),
    2
  ) AS revenue_percent
FROM "userTopUp" ut
JOIN "topUpPlans" tp ON tp."id" = ut."planId"
WHERE ut."planStatus" = 'active' AND ut."isActive" = true
GROUP BY tp."name"
ORDER BY total_revenue DESC;

CREATE INDEX IF NOT EXISTS idx_plan_sales_weightage_mat_type
ON plan_sales_weightage_mat(plan_type);

---------------------------------------------------------------
-- 3️⃣ KPI SUMMARY
---------------------------------------------------------------
DROP MATERIALIZED VIEW IF EXISTS subscription_topup_kpi_summary_mat CASCADE;

CREATE MATERIALIZED VIEW subscription_topup_kpi_summary_mat AS
SELECT
  (SELECT COUNT(*) FROM "userSubscription") AS total_subscriptions,
  (SELECT COUNT(*) FROM "userSubscription" WHERE "planStatus" = 'active' AND "isActive" = true) AS active_subscriptions,
  (SELECT COALESCE(SUM("planPrice"),0) FROM "userSubscription" WHERE "planStatus" = 'active' AND "isActive" = true) AS total_subscription_revenue,

  (SELECT COUNT(*) FROM "userTopUp") AS total_topups,
  (SELECT COUNT(*) FROM "userTopUp" WHERE "planStatus" = 'active' AND "isActive" = true) AS active_topups,
  (SELECT COALESCE(SUM("planPrice"),0) FROM "userTopUp" WHERE "planStatus" = 'active' AND "isActive" = true) AS total_topup_revenue,

  (
    (SELECT COALESCE(SUM("planPrice"),0) FROM "userSubscription" WHERE "planStatus" = 'active' AND "isActive" = true)
    +
    (SELECT COALESCE(SUM("planPrice"),0) FROM "userTopUp" WHERE "planStatus" = 'active' AND "isActive" = true)
  ) AS total_combined_revenue;

---------------------------------------------------------------
-- 4️⃣ PAYMENT GATEWAY ANALYTICS
---------------------------------------------------------------
DROP MATERIALIZED VIEW IF EXISTS payment_gateway_analytics_mat CASCADE;

CREATE MATERIALIZED VIEW payment_gateway_analytics_mat AS
SELECT *
FROM (
  SELECT
    gateway,
    SUM(subscription_count) AS total_subscription_count,
    SUM(subscription_revenue) AS total_subscription_revenue,
    SUM(topup_count) AS total_topup_count,
    SUM(topup_revenue) AS total_topup_revenue
  FROM (
    SELECT
      us."paymentGateway" AS gateway,
      COUNT(us."id") AS subscription_count,
      COALESCE(SUM(us."planPrice"),0) AS subscription_revenue,
      0 AS topup_count,
      0 AS topup_revenue
    FROM "userSubscription" us
    WHERE us."planStatus" = 'active' AND us."isActive" = true
    GROUP BY us."paymentGateway"

    UNION ALL

    SELECT
      ut."paymentGateway" AS gateway,
      0 AS subscription_count,
      0 AS subscription_revenue,
      COUNT(ut."id") AS topup_count,
      COALESCE(SUM(ut."planPrice"),0) AS topup_revenue
    FROM "userTopUp" ut
    WHERE ut."planStatus" = 'active' AND ut."isActive" = true
    GROUP BY ut."paymentGateway"
  ) combined
  GROUP BY gateway
) final
ORDER BY (total_subscription_revenue + total_topup_revenue) DESC;

CREATE INDEX IF NOT EXISTS idx_payment_gateway_analytics_mat_gateway
ON payment_gateway_analytics_mat(gateway);


CREATE OR REPLACE VIEW ride_payment_commission_summary AS
SELECT
    DATE("createdAt") AS "date",
    "commisionFromTopup",
    COUNT(*) AS total_rides,
    SUM("driverEarnings") AS total_driver_earnings,
    SUM("platformCommission") AS total_platform_commission,
    SUM("totalFare") AS total_fare
FROM "RidePayments"
GROUP BY DATE("createdAt"), "commisionFromTopup"
ORDER BY DATE("createdAt") DESC;


