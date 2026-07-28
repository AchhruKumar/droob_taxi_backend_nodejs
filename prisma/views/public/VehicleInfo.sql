SELECT
  v.id AS vehicle_id,
  v."driverId",
  v."vehicleTypeId",
  vm_trans.name AS make,
  mdl_trans.name AS model,
  v.year,
  v."licensePlate",
  v."drivingLicense",
  color_trans.name AS color,
  v."maxRiders",
  v."isApproved",
  v."approvalStatus",
  v."createdAt" AS vehicle_createdat,
  v."updatedAt" AS vehicle_updatedat,
  vt_trans.name AS vehicle_type_name,
  vt."for" AS vehicle_for,
  vt."maxPassengers",
  vt."isActive" AS vehicle_type_active,
  vt."createdAt" AS vehicle_type_createdat,
  vt."updatedAt" AS vehicle_type_updatedat,
  vc_trans.name AS category_name,
  vc_trans.description AS category_description,
  vc.id AS category_id,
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
  vp."createdAt" AS pricing_createdat,
  vp."updatedAt" AS pricing_updatedat,
  vt_trans."languageCode" AS language_code
FROM
  (
    (
      (
        (
          (
            (
              (
                (
                  (
                    (
                      (
                        "Vehicles" v
                        JOIN "VehicleTypes" vt ON ((vt.id = v."vehicleTypeId"))
                      )
                      JOIN "VehicleBrand" vm ON ((vm.id = v.make))
                    )
                    LEFT JOIN "VehicleBrandTranslation" vm_trans ON ((vm_trans."brandId" = vm.id))
                  )
                  LEFT JOIN "VehicleModel" mdl ON ((mdl.id = v."modelId"))
                )
                LEFT JOIN "VehicleModelTranslation" mdl_trans ON (
                  (
                    (mdl_trans."modelId" = mdl.id)
                    AND (
                      mdl_trans."languageCode" = vm_trans."languageCode"
                    )
                  )
                )
              )
              LEFT JOIN "VehicleColors" color ON ((color.id = v."colorId"))
            )
            LEFT JOIN "VehicleColorTranslation" color_trans ON (
              (
                (color_trans."colorId" = color.id)
                AND (
                  color_trans."languageCode" = vm_trans."languageCode"
                )
              )
            )
          )
          LEFT JOIN "VehicleTypesTranslation" vt_trans ON ((vt_trans."vehicleTypeId" = vt.id))
        )
        JOIN "VehicleCategory" vc ON ((vc.id = vt."categoryId"))
      )
      LEFT JOIN "VehicleCategoryTranslation" vc_trans ON (
        (
          (vc_trans."categoryId" = vc.id)
          AND (
            vc_trans."languageCode" = vt_trans."languageCode"
          )
        )
      )
    )
    LEFT JOIN "VehiclePricing" vp ON ((vp."vehicleTypeId" = vt.id))
  );