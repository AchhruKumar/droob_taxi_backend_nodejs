SELECT
  date("createdAt") AS date,
  "commisionFromTopup",
  count(*) AS total_rides,
  sum("driverEarnings") AS total_driver_earnings,
  sum("platformCommission") AS total_platform_commission,
  sum("totalFare") AS total_fare
FROM
  "RidePayments"
GROUP BY
  (date("createdAt")),
  "commisionFromTopup"
ORDER BY
  (date("createdAt")) DESC;