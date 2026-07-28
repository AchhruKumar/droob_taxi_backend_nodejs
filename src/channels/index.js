import { redis,redisSubscriber } from "../database/redis.js";
import { io } from "../socket/socket.js";

 // Acceptance Handler (runs once globally)
  redisSubscriber.on("message", async (channel, message) => {
    if (channel !== ACCEPTANCE_CHANNEL) return;

    console.log('Acceptance channel',channel)
  
    const { rideId,userId, driverId,status } = JSON.parse(message);
    
    console.log('channel message : ',message)
    // Critical Section - Atomic Acceptance
    const accepted = await redis.setnx(`ride:${rideId}:accepted`, driverId);
    if (!accepted) {
      console.log(`Ride ${rideId} already accepted by another driver`);
      return;
    }
  
    // 1. Mark original ride as completed
    await redis.set(`ride:${rideId}`, "completed");
    await unlockDriver(driverId)
  
    // 2. Notify user
    const redisuserId = await redis.get(`ride:${rideId}:user`);
    console.log('user-driver',userId,driverId)
    if (userId) io.to([userId,driverId.toString()]).emit("ride:accepted", { driverId });
  
    // 3. Cleanup (optional)
    await redis.del(`ride:${rideId}:user`);
  });