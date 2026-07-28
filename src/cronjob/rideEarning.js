import prisma from '../database/db.js';
import { dayjs } from '#utils/dayjs.js';
import cron from 'node-cron';

const PAGE_SIZE = 1000;
const THROTTLE_BETWEEN_PAGES_MS = 50;
const THROTTLE_BETWEEN_DAYS_MS = 200;

// async function generateSummaryForDate(summaryDateStr) {
//   const start = dayjs(summaryDateStr).startOf('day').toDate();
//   const end = dayjs(summaryDateStr).endOf('day').toDate();

//   let page = 0;
//   let hasMore = true;

//   const summary = {
//     totalRides: 0,
//     completedRides: 0,
//     cancelledRides: 0,
//     failedRides: 0,
//     totalGrossFare: 0,
//     totalFares: 0,
//     totalPlatformCommission: 0,
//     totalPlatformEarnings: 0,
//     totalDriverEarnings: 0,
//     totalDiscounts: 0,
//     totalTaxAmount: 0,
//   };

//   while (hasMore) {
//     const payments = await prisma.ridePayments.findMany({
//       where: {
//         createdAt: {
//           gte: start,
//           lte: end,
//         },
//       },
//       include: {
//         ride: {
//           select: { status: true },
//         },
//       },
//       skip: page * PAGE_SIZE,
//       take: PAGE_SIZE,
//     });

//     if (!payments.length) {
//       hasMore = false;
//       break;
//     }

//     for (const p of payments) {
//       summary.totalRides += 1;

//       const rideStatus = p.ride?.status;

//       if (rideStatus === 'completed') summary.completedRides += 1;
//       else if (rideStatus === 'cancelled') summary.cancelledRides += 1;
//       else if (rideStatus === 'failed') summary.failedRides += 1;

//       // Include financials only if payment was made
//       if (p.status === 'paid') {
//         summary.totalGrossFare += parseFloat(p.grossFare || 0);
//         summary.totalFares += parseFloat(p.totalFare || 0);
//         summary.totalPlatformCommission += parseFloat(p.platformCommission || 0);
//         summary.totalPlatformEarnings += parseFloat(p.platformEarnings || 0);
//         summary.totalDriverEarnings += parseFloat(p.driverEarnings || 0);
//         summary.totalDiscounts += parseFloat(p.discountAmount || 0);
//         summary.totalTaxAmount += parseFloat(p.taxAmount || 0);
//       }
//     }

//     page++;
//     await new Promise((res) => setTimeout(res, THROTTLE_BETWEEN_PAGES_MS));
//   }

//   if (summary.totalRides === 0) {
//     console.log(`❌ No rides found for ${summaryDateStr}`);
//     return;
//   }

//   // Round to 2 decimal places
//   for (const key of Object.keys(summary)) {
//     if (typeof summary[key] === 'number') {
//       summary[key] = parseFloat(summary[key].toFixed(2));
//     }
//   }

//   await prisma.rideDailyEarnings.upsert({
//     where: { summaryDate: dayjs(summaryDateStr).startOf('day').toDate() },
//     update: summary,
//     create: {
//       summaryDate: dayjs(summaryDateStr).startOf('day').toDate(),
//       ...summary,
//     },
//   });

//   await prisma.profiles.update({
//     where:{
//       id:BigInt()
//     },
//     data:{
      
//     }
//   })

//   console.log(`✅ Summary saved for ${summaryDateStr}`);
// }

async function generateSummaryForDate(summaryDateStr) {
  const start = dayjs(summaryDateStr).startOf("day").toDate();
  const end = dayjs(summaryDateStr).endOf("day").toDate();
  const logDate = dayjs(summaryDateStr).format("YYYY-MM-DD");

  console.log(`🔍 Generating summary for ${logDate}`);

  let page = 0;
  let hasMore = true;

  const summary = {
    totalRides: 0,
    completedRides: 0,
    cancelledRides: 0,
    failedRides: 0,
    totalGrossFare: 0,
    totalFares: 0,
    totalPlatformCommission: 0,
    totalPlatformEarnings: 0,
    totalDriverEarnings: 0,
    totalDiscounts: 0,
    totalTaxAmount: 0,
  };

  const driverMap = new Map(); // Map<userId, { earnings, completedRides }>

  while (hasMore) {
    const rides = await prisma.rides.findMany({
      where: {
        createdAt: {
          gte: start,
          lte: end,
        },
        status: {
          not: "requested", // ✅ exclude 'requested'
        },
      },
      include: {
        ride_payment: true,
      },
      skip: page * PAGE_SIZE,
      take: PAGE_SIZE,
    });

    console.log('rides:',rides.length)

    if (!rides.length) {
      hasMore = false;
      break;
    }

    for (const ride of rides) {
      const payment = ride.ride_payment;
      const status = ride.status;
      const driverId = ride.driverId;

      summary.totalRides += 1;



      if (status === "completed") summary.completedRides += 1;
      else if (status === "cancelled") summary.cancelledRides += 1;
      else if (status === "failed" || status == "accepted" || status == "arrived" || status == "arriving" || status == "started") summary.failedRides += 1;

      if (payment && payment.status === "paid") {
        const gross = parseFloat(payment.grossFare || 0);
        const total = parseFloat(payment.totalFare || 0);
        const platformCommission = parseFloat(payment.platformCommission || 0);
        const platformEarnings = parseFloat(payment.platformEarnings || 0);
        const driverEarnings = parseFloat(payment.driverEarnings || 0);
        const discountAmount = parseFloat(payment.discountAmount || 0);
        const taxAmount = parseFloat(payment.taxAmount || 0);

        summary.totalGrossFare += gross;
        summary.totalFares += total;
        summary.totalPlatformCommission += platformCommission;
        summary.totalPlatformEarnings += platformEarnings;
        summary.totalDriverEarnings += driverEarnings;
        summary.totalDiscounts += discountAmount;
        summary.totalTaxAmount += taxAmount;

        // ✅ Track only completed rides
        if (driverId && status === "completed") {
          const current = driverMap.get(driverId) || {
            earnings: 0,
            completedRides: 0,
          };
          current.earnings += driverEarnings;
          current.completedRides += 1;
          driverMap.set(driverId, current);
        }
      }
    }

    page++;
    await new Promise((res) => setTimeout(res, THROTTLE_BETWEEN_PAGES_MS));
  }

  if (summary.totalRides === 0) {
    console.log(`❌ No rides found for ${logDate}`);
    return;
  }

  // ✅ Round all values
  for (const key of Object.keys(summary)) {
    if (typeof summary[key] === "number") {
      summary[key] = parseFloat(summary[key].toFixed(2));
    }
  }

  const summaryDateUTC = dayjs(summaryDateStr).startOf("day").toDate();

  // ✅ Save rideDailyEarnings
  console.log(`💾 Saving rideDailyEarnings for ${summaryDateUTC.toISOString()}`);
  await prisma.rideDailyEarnings.upsert({
    where: { summaryDate: summaryDateUTC },
    update: summary,
    create: {
      summaryDate: summaryDateUTC,
      ...summary,
    },
  });

  const driverUpdates = [];
  const profileUpdates = [];

  for (const [userId, data] of driverMap.entries()) {
    console.log(
      `📦 Preparing driver summary for driverId=${userId} | Earnings: ${data.earnings} | Completed: ${data.completedRides}`
    );

    const driverSummaryDate = summaryDateUTC;

    driverUpdates.push(
      prisma.driverDailyEarnings.upsert({
        where: {
          userId_summaryDate: {
            userId,
            summaryDate: driverSummaryDate,
          },
        },
        update: {
          earnings: data.earnings,
          completedRides: data.completedRides,
          totalRides: data.completedRides,
          earningDate: driverSummaryDate,
        },
        create: {
          userId,
          summaryDate: driverSummaryDate,
          earnings: data.earnings,
          completedRides: data.completedRides,
          totalRides: data.completedRides,
          earningDate: driverSummaryDate,
        },
      })
    );

    // profileUpdates.push(
    //   prisma.profiles.update({
    //     where: { id: userId },
    //     data: {
    //       totaTrips: {
    //         increment: data.completedRides,
    //       },
    //     },
    //   })
    // );
  }

  if (driverUpdates.length) {
    console.log(
      `🧾 Saving ${driverUpdates.length} driver earnings and profile updates...`
    );
    await prisma.$transaction([...driverUpdates]);
  } else {
    console.log(`⚠️ No driver earnings to update for ${logDate}`);
  }

  console.log(`✅ Summary saved for ${logDate}`);
}


// async function runForAllPastDates() {

//   const firstPayment = await prisma.rides.findFirst({
//     orderBy: { createdAt: 'asc' },
//     select: { createdAt: true },
//   });

//   console.log('firstPayment',firstPayment)

//   if (!firstPayment) {
//     console.log('❌ No payments found to process.');
//     return;
//   }

//   const startDate = dayjs(firstPayment.createdAt).startOf('day');
//   const yesterday = dayjs().subtract(1, 'day').startOf('day');

//   console.log(`🔁 Backfilling from ${startDate.format('YYYY-MM-DD')} to ${yesterday.format('YYYY-MM-DD')}`);

// for (let d = startDate; d.isBefore(yesterday) || d.isSame(yesterday); d = d.add(1, 'day')) {
//   const dateStr = d.format('YYYY-MM-DD');
//   await generateSummaryForDate(dateStr);
//   await new Promise((res) => setTimeout(res, THROTTLE_BETWEEN_DAYS_MS));
// }


//   console.log('🎉 Backfill complete.');
// }

// Schedule daily job at 1:00 AM IST

async function runForAllPastDates() {
  // Step 1: Get last processed date from RideDailyEarnings
  const lastProcessed = await prisma.rideDailyEarnings.findFirst({
    orderBy: { summaryDate: 'desc' },
    select: { summaryDate: true },
  });

  let startDate;

  if (lastProcessed) {
    // Start from the next day of last processed
    startDate = dayjs(lastProcessed.date).add(1, 'day').startOf('day');
  } else {
    // Fallback: use first ride created
    const firstRide = await prisma.rides.findFirst({
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    });

    if (!firstRide) {
      console.log('❌ No rides found to process.');
      return;
    }

    startDate = dayjs(firstRide.createdAt).startOf('day');
  }

  const yesterday = dayjs().subtract(1, 'day').startOf('day');

  console.log(`🔁 Backfilling from ${startDate.format('YYYY-MM-DD')} to ${yesterday.format('YYYY-MM-DD')}`);

  for (let d = startDate; d.isBefore(yesterday) || d.isSame(yesterday); d = d.add(1, 'day')) {
    const dateStr = d.format('YYYY-MM-DD');
    console.log(`Processing: ${dateStr}`);
    try {
      await generateSummaryForDate(dateStr); // Your actual processor
    } catch (err) {
      console.error(`❌ Failed to process ${dateStr}`, err);
    }
    await new Promise((res) => setTimeout(res, THROTTLE_BETWEEN_DAYS_MS));
  }

  console.log('🎉 Backfill complete.');
}


cron.schedule('0 1 * * *', async () => {
  const yesterdayStr = dayjs().subtract(1, 'day').format('YYYY-MM-DD');
  console.log(`🕐 [CRON] Running summary for: ${yesterdayStr}`);
  try {
    await generateSummaryForDate(yesterdayStr);
  } catch (err) {
    console.error(`❌ Error generating summary for ${yesterdayStr}:`, err);
  }
}, {
  timezone: 'Asia/Kolkata',
});

// Manual run on start (for first-time full backfill)
(async () => {
  try {
    console.log('🚀 Starting ride earnings processor...');
    await runForAllPastDates();
  } catch (err) {
    console.error('❌ Failed to backfill:', err);
  } finally {
    await prisma.$disconnect();
  }
})();