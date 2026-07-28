import { Worker } from "bullmq";
import { redis } from "../../database/redis.js";

const worker = new Worker('payment-queue', async (job) => {


    const {rideId,driverId,userId,paymentMethod,totalFare } = job.data

    if(paymentMethod === 'cash'){
        // Process cash payment
        console.log(`Processing cash payment for ride ${rideId} with amount ${totalFare}`);
        io.to(rideId.toString()).emit('ride:payment:cash',{
            rideId: rideDetail.id.toString(),
            PaymentStatus:rideDetail.ride_payment.status,
            grossFare: rideDetail.ride_payment.totalFare,
        })
    }


    // Process the job here
    console.log('payment worker job : ',job.data)
    console.log(`Processing job ${job.id} with data:`, job.data);
    // Simulate some processing time
    await new Promise(resolve => setTimeout(resolve, 1000));
    console.log(`Job ${job.id} completed`);
},{ connection: redis, concurrency: 20 })

export default worker