import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import prisma from "./database/db.js";
import mainRouter from "./routes/index.js";
import cookieParser from "cookie-parser";
import path from "path";
import { fileURLToPath } from "url";
import { redis } from "./database/redis.js";
import { initSocketServer } from "./socket/socket.js";
import { dayjs, utcTime } from "#utils/dayjs.js";
import worker from "./queues/workers/request.js";
import foodWorker from "./queues/workers/requestfood.js";

import notificationWorker from "./queues/workers/notification.js";
// import rideTimeoutWorker from './queues/workers/ridetimeout.js';
import paymetWorker from "./queues/workers/payment.js";
import marketingWorker from "./queues/workers/marketing.js";
import walletControllers from "#module/wallet/wallet.controllers.js";
import rideControllers from "#module/ride/ride.controllers.js";
import plansControllers from "#module/plans/plans.controllers.js";
import { warmUpZones } from "#utils/zones.js";
// import { syncElmLookups } from "./cronjob/elmLookupSync.js";
import restaurantControllers from "#module/resturantModule/restaurant.controllers.js";

const app = express();

// To get __dirname in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Set EJS as the view engine
app.set("view engine", "ejs");

// Set the views directory
app.set("views", path.join(__dirname, "views"));

// 🔹 Middleware
const allowedOrigins = [
  "capacitor://localhost",
  "droobnasa.com",
  "http://localhost:5173",
  "http://localhost:5174",
  "http://10.0.1.42:5173/",
  "http://10.0.1.37:5173",
  "localhost",
  "devhubspace.in",
  "http://apidroob.indeedtraining.in",
  "https://apidroob.indeedtraining.in",
  "https://dev.indeedtraining.in:8018", // ✅ added here
];

const corsOptions = {
  origin: function (origin, callback) {
    if (
      !origin ||
      allowedOrigins.includes(origin) ||
      // allow all localhost + LAN IPs
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
      /^http:\/\/192\.168\.\d+\.\d+(?::\d+)?$/.test(origin) ||
      /^http:\/\/10\.\d+\.\d+\.\d+(?::\d+)?$/.test(origin) ||
      /:\/\/(.+\.)?indeedtraining\.in(:\d+)?$/.test(origin) ||
      /:\/\/(.+\.)?droobnasa\.com(:\d+)?$/.test(origin) ||
      /:\/\/(.+\.)?devhubspace\.in(:\d+)?$/.test(origin)
    ) {
      callback(null, true);
    } else {
      console.log("Blocked Origin:", origin); // 👈 debug
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true,
};
app.use(cors(corsOptions));
app.use(helmet());
app.use(express.json()); // For JSON request bodies
app.use(cookieParser());

BigInt.prototype.toJSON = function () {
  return this.toString();
};

// Place this early in your Express/Fastify pipeline
app.use((req, res, next) => {
  res.locals.lang = (req.headers["accept-language"] || "en").toLowerCase();
  next();
});

// 🔹 Sample Route
app.get("/", (req, res) => {
  res.send("Server is running 🚀");
});

app.get("/api/time", (req, res) => {
  res.send({ time: utcTime() });
});

app.use((req, res, next) => {
  console.log("Incoming request:", req.method, req.originalUrl);
  next();
});

app.use("/api", mainRouter);

// Ensure body parsing middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// app.post("/ipn", async (req, res) => {
//   try {
//     const body = req.body;
//     console.log("Raw IPN Body:", body);

//     // Support both direct body and body.data format
//     const payload = body.data ? body.data : body;

//     const tran_ref =
//       payload.tran_ref || payload.transactionReference;

//     const tran_total =
//       payload.tran_total || payload.cartAmount;

//     const cart_description =
//       payload.cart_description || payload.cartDescription;

//     const payment_result =
//       payload.payment_result || payload.paymentResult;

//     const response_status =
//       payment_result?.responseStatus || payment_result?.response_status;

//     if (!cart_description) {
//       console.log("cart_description missing");
//       return res.send("ok");
//     }

//     const decodedJson = JSON.parse(
//       Buffer.from(cart_description, "base64").toString("utf8")
//     );

//     console.log("Decoded cart Body:", decodedJson);

//     const event = decodedJson.t;
//     const userId = decodedJson.u ? BigInt(decodedJson.u) : null;
//     const rideId = decodedJson.r ? BigInt(decodedJson.r) : null;
//     const purchaseId = decodedJson.p ? BigInt(decodedJson.p) : null;
//     const planType = decodedJson.pt;

//     if (response_status !== "A") {
//       console.log("Payment not authorised:", response_status);
//       return res.send("ok");
//     }

//     if (event === "wallet" && userId) {
//       await walletControllers.addMoney({
//         userId,
//         amount: parseFloat(tran_total),
//         transactionId: tran_ref,
//         tran_status: response_status,
//       });

//       console.log("Wallet updated successfully");
//     }

//     if (event === "ride_payment" && userId && rideId) {
//       await rideControllers.handleRideCardPayment({
//         userId,
//         rideId,
//         amount: parseFloat(tran_total),
//         transactionId: tran_ref,
//         tran_status: response_status,
//       });
//     }

//     if (event === "plan_purchase" && userId && purchaseId) {
//       await plansControllers.purchasePlanWebhook({
//         driverId: userId,
//         purchaseId,
//         planType,
//         transactionId: tran_ref,
//         paymentGateway: "pay_tab",
//         status: "active",
//       });

//       await plansControllers.refreshAllMaterializedViews();
//     }

//     return res.send("ok");
//   } catch (error) {
//     console.log("IPN Error:", error);
//     return res.status(500).send("error");
//   }
// });

app.post("/ipn", async (req, res) => {
  try {
    const body = req.body;

    // Destructure needed fields
    const {
      tran_ref,
      tran_total,
      cart_description,
      payment_result: paymentResultRaw,
    } = body;

    // Parse payment_result if string
    const payment_result = paymentResultRaw
      ? typeof paymentResultRaw === "string"
        ? JSON.parse(paymentResultRaw)
        : paymentResultRaw
      : null;

    const decodedJson = JSON.parse(
      Buffer.from(cart_description, "base64").toString("utf8"),
    );

    const event = decodedJson.t;
    const userId = decodedJson.u ? BigInt(decodedJson.u) : null;
    const rideId = decodedJson.r ? BigInt(decodedJson.r) : null;
    const purchaseId = decodedJson.p ? BigInt(decodedJson.p) : null;
    const orderId = decodedJson.o ? BigInt(decodedJson.o) : null;
    const planType = decodedJson.pt;
    const response_status = payment_result?.response_status;

    console.log("Request Body : ", body);
    console.log("Decoded cart Body : ", decodedJson);

    if (event == "wallet") {
      if (userId) {
        await walletControllers.addMoney({
          userId,
          amount: parseFloat(tran_total),
          transactionId: tran_ref,
          tran_status: response_status,
        });
        console.log("Wallet updated successfully");
      } else {
        console.log("UserId not present");
      }
    } else if (event == "ride_payment") {
      console.log("ride_payment : ", userId, rideId, tran_total);
      if (userId && rideId) {
        await rideControllers.handleRideCardPayment({
          userId,
          rideId,
          amount: parseFloat(tran_total),
          transactionId: tran_ref,
          tran_status: response_status,
        });
      } else {
        console.log("RideId or UserId not present.");
      }
    } else if (event == "plan_purchase") {
      if (userId && purchaseId) {
        console.log("plan_purchased");

        await plansControllers.purchasePlanWebhook({
          driverId: userId,
          purchaseId,
          planType,
          transactionId: tran_ref,
          paymentGateway: "pay_tab",
          status: response_status == "A" ? "active" : "failed",
        });

        await plansControllers.refreshAllMaterializedViews();
      }
    } else if (event == "order_payment") {
      console.log("order_payment : ", userId, orderId, tran_total);

      if (userId && orderId) {
        await restaurantControllers.handleOrderCardPayment({
          userId,
          orderId,
          amount: parseFloat(tran_total),
          transactionId: tran_ref,
          tran_status: response_status,
        });
      } else {
        console.log("OrderId or UserId not present.");
      }
    } 
    // else if (event == "order_modification") {
    //   console.log("order_modification : ", userId, orderId, tran_total);

    //   if (userId && orderId) {
    //     await restaurantControllers.handleOrderModifyCardPayment({
    //       userId,
    //       orderId,
    //       amount: parseFloat(tran_total),
    //       transactionId: tran_ref,
    //       tran_status: response_status,
    //     });
    //   } else {
    //     console.log("OrderId or UserId not present.");
    //   }
    // }

    return res.send("ok");
  } catch (error) {
    console.log("IPN Error : ", error);
    return res.status(200).send("ok");
  }
});

// PayTabs
// app.post('/ipn', async (req, res) => {
//   try {
//     const { tran_ref, tran_total, cart_description, payment_result } = req.body

//     const decodedJson = JSON.parse(Buffer.from(cart_description, 'base64').toString('utf8'))

//     const event = decodedJson.t
//     const userId = decodedJson.u ? BigInt(decodedJson.u) : null
//     const rideId = decodedJson.r ? BigInt(decodedJson.r) : null
//     const purchaseId = decodedJson.p ? BigInt(decodedJson.p) : null
//     const planType = decodedJson.pt
//     const response_status = payment_result.response_status
//     // const planId = decodedJson.p ? BigInt(decodedJson.p) : null

//     console.log('Request Body : ', req.body)
//     console.log('Decoded Body : ', decodedJson)

//     if (event == 'wallet') {

//       if (userId) {
//         await walletControllers.addMoney({
//           userId,
//           amount: parseFloat(tran_total),
//           transactionId: tran_ref,
//           tran_status: response_status
//         })
//       }
//       else {
//         console.log('UserId not present')
//       }

//     }
//     else if (event == 'ride_payment') {
//       console.log('ride_payment : ',userId, rideId,tran_total)
//       if (userId && rideId) {
//         await rideControllers.handleRideCardPayment({
//           userId,
//           rideId,
//           amount: parseFloat(tran_total),
//           transactionId: tran_ref,
//           tran_status: response_status
//         })
//       }
//       else {
//         console.log('RideId or UserId not present.')
//       }
//     }
//     else if (event == 'plan_purchase') {
//       if (userId && purchaseId) {
//         console.log('plan_purchased')
//         console.log('tran_ref : ', tran_ref)
//         console.log('tran_total : ', tran_total)
//         console.log('cart_description : ', cart_description)
//         console.log('payment_result : ', payment_result)

//         await plansControllers.purchasePlanWebhook({
//           driverId: userId,
//           purchaseId,
//           planType,
//           transactionId: tran_ref,
//           paymentGateway: 'pay_tab',
//           status: payment_result?.response_status == 'A' ? 'active' : 'failed'
//         })

//         await plansControllers.refreshAllMaterializedViews()

//         // await plansControllers.purchasePlanWebhook({
//         //   driverId: userId,
//         //   planId,
//         //   amount: tran_total,
//         //   paymentGateway: 'pay_tab',
//         //   status: payment_result?.response_status == 'A' ? 'paid' : 'failed',
//         //   transactionId: tran_ref
//         // })
//       }
//     }

//     return res.send('ok')

//   } catch (error) {
//     console.log('IPN Error : ', error)
//     return error
//   }
// })

// Moyasar
app.post("/weebhook", async (req, res) => {
  try {
    const { type, data } = req.body;

    const { id, status, amount, description } = data;
    const decodedJson = JSON.parse(
      Buffer.from(description, "base64").toString("utf8"),
    );

    const event = decodedJson.t;
    const userId = decodedJson.u ? BigInt(decodedJson.u) : null;
    const purchaseId = decodedJson.p ? BigInt(decodedJson.p) : null;
    const planType = decodedJson.pt;
    const rideId = decodedJson.r ? BigInt(decodedJson.r) : null;

    console.log("status : ", type, event, userId, status, amount, id);

    if (type == "payment_paid") {
      if (event == "plan_purchase") {
        if (userId && purchaseId) {
          console.log("plan_purchased");
          await plansControllers.purchasePlanWebhook({
            driverId: userId,
            purchaseId,
            planType,
            status,
            transactionId: id,
            paymentGateway: "moyasar",
            status: "active",
          });

          await plansControllers.refreshAllMaterializedViews();
        } else {
          console.log("UserId or planId not present");
        }
      } else if (event == "wallet") {
        if (userId) {
          await walletControllers.addMoney({
            userId,
            amount: parseFloat(amount / 100),
            transactionId: id,
            tran_status: status,
          });
        } else {
          console.log("UserId not present");
        }
      } else if (event == "ride_payment") {
        if (userId && rideId) {
          await rideControllers.handleRideCardPayment({
            userId,
            rideId,
            amount: parseFloat(amount),
            transactionId: id,
            tran_status: status,
          });
        } else {
          console.log("RideId or UserId not present.");
        }
      }
    } else if (type == "payment_failed") {
      await plansControllers.purchasePlanWebhook({
        driverId: userId,
        purchaseId,
        planType,
        status,
        transactionId: id,
        paymentGateway: "moyasar",
        status: "failed",
      });
      await plansControllers.refreshAllMaterializedViews();
    }

    console.log("Moyasar webhook : ", data);

    return res.send("ok");
  } catch (error) {
    console.log("IPN Error : ", error);
    return error;
  }
});

// 🔹 Gracefully Close Prisma Connection
const shutdown = async () => {
  console.log("Shutting down gracefully...");
  await prisma.$disconnect();
  // await redis.flushall();
  await redis.quit();
  process.exit(0);
};

process.on("SIGINT", shutdown); // Handle CTRL+C
process.on("SIGTERM", shutdown); // Handle Termination Signals

// 🔹 Start Server
// app.listen(process.env.PORT, () => {
//   console.log(`Server is running on http://localhost:${process.env.PORT}`);
//   initSocketServer(); // Initialize Socket Server
//   warmUpZones();
//   console.log(
//     "twillio .",
//     process.env.TWILIO_ACCOUNT_SID,
//     process.env.TWILIO_AUTH_TOKEN,
//     process.env.TWILIO_VERIFY_SID,
//   );
// });

// http://192.168.1.28:3050/api/ride/current-active

app.listen(process.env.PORT, "192.168.1.77", () => {
  console.log(`Server is running on http://192.168.1.77:${process.env.PORT}`);
  initSocketServer(); // Initialize Socket Server
  warmUpZones();
});
