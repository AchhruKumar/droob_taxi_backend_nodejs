import {
  rideRequestQueue,
  foodRequestQueue,
} from "../index.js";

/* =========================
   🚖 Ride Request
========================= */
async function requestRide(data) {
  console.log(`🚖 Adding ride request job to rideRequestQueue`);

  await rideRequestQueue.add(
    "ride-request",
    data,
    {
      jobId: `ride-${data.id}-${Date.now()}`,
    }
  );
}

/* =========================
   🍔 Food Request
========================= */
async function requestFood(data) {
  console.log(`🍔 Adding food request job to foodRequestQueue`);

  await foodRequestQueue.add(
    "food-request",
    data,
    {
      jobId: `food-${data.id}-${Date.now()}`,
    }
  );
}

export {
  requestRide,
  requestFood,
};