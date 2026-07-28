module.exports = {
  apps: [
    {
      name: "app-3050",
      script: "./src/app.js",
      instances: 1, // Set to 'max' for cluster mode
      autorestart: true, // Auto restart on crash
      env: {
        PORT: 3050,
      },
      watch: false,
    },
    {
      name: "cron-surge-worker",
      script: "./src/cronjob/surgeDetection.js",
      autorestart: false,
      watch: false,
      max_restarts: 0,
    },
    {
      name: "cron-ride-earning",
      script: "./src/cronjob/rideEarning.js",
    },
    {
      name: "cron-wasl-intial-eligibility",
      script: "./src/cronjob/waslIntialEligibility.js",
    },
    {
      name: "cron-wasl-expiry-eligibility",
      script: "./src/cronjob/waslExpiryEligibility.js",
    },

    // {
    //   name: "cron-cart-pending",
    //   script: "./src/cronjob/cartToPending.js",
    //   autorestart: true,
    //   watch: false,
    // },
  ],
};
