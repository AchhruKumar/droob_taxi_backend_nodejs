SELECT
  p.id,
  a.id AS auth_id,
  a.email,
  a."phoneNumber",
  a."countryCode",
  a.password,
  a."isEmailVerified",
  a."isPhoneVerified",
  a."isBlocked",
  a."isDeleted",
  a."deletedAt",
  a."roleId",
  a."isSuspended",
  r.name AS role_name,
  p."firstName",
  p."lastName",
  p."profileImg",
  p.rating,
  p.language,
  f.token AS fcm_token,
  CASE
    WHEN (
      EXISTS (
        SELECT
          1
        FROM
          "userSubscription" us
        WHERE
          (
            (us."userId" = p.id)
            AND (us."isActive" = TRUE)
            AND (us."planStatus" = 'active' :: text)
          )
      )
    ) THEN TRUE
    ELSE false
  END AS "isSubscribed",
  CASE
    WHEN (
      EXISTS (
        SELECT
          1
        FROM
          "userTopUp" ut
        WHERE
          (
            (ut."userId" = p.id)
            AND (ut."isActive" = TRUE)
            AND (ut."planStatus" = 'active' :: text)
          )
      )
    ) THEN TRUE
    ELSE false
  END AS "isPackagePurchased",
  COALESCE(
    (
      SELECT
        count(*) AS count
      FROM
        "Rides" rds
      WHERE
        (
          (rds."driverId" = p.id)
          AND (rds.status = 'completed' :: "RideStatus")
        )
    ),
    (0) :: bigint
  ) AS "totalCompletedRides",
  CASE
    WHEN (ds."driverId" IS NOT NULL) THEN TRUE
    ELSE false
  END AS "isOnline",
  CASE
    WHEN (
      (ds."driverId" IS NOT NULL)
      AND (ds.status <> 'available' :: text)
    ) THEN TRUE
    ELSE false
  END AS "isBusy"
FROM
  (
    (
      (
        (
          "Auth" a
          LEFT JOIN "Profiles" p ON ((a.id = p."authId"))
        )
        LEFT JOIN "Roles" r ON ((a."roleId" = r.id))
      )
      LEFT JOIN "FCMToken" f ON ((f."userId" = p.id))
    )
    LEFT JOIN "DriverSession" ds ON ((ds."driverId" = p.id))
  );