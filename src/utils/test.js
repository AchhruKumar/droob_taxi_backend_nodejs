// Simulating 5 drivers with random availability and random locations
const drivers = new Map([
    ["driverA", { status: "available", location: getRandomLocation() }],
    ["driverB", { status: "available", location: getRandomLocation() }],
    ["driverC", { status: "available", location: getRandomLocation() }],
    ["driverD", { status: "available", location: getRandomLocation() }],
    ["driverE", { status: "available", location: getRandomLocation() }]
  ]);
  
  // Queue to store ride requests
  let rideQueue = [];
  
  // Map to track riders and if they have been assigned a driver
  let riderAssignments = new Map();
  
  // Randomly generate a location for drivers (latitude, longitude range)
  function getRandomLocation() {
    return {
      latitude: (Math.random() * (90 - (-90)) + (-90)).toFixed(6), // Random latitude between -90 and 90
      longitude: (Math.random() * (180 - (-180)) + (-180)).toFixed(6) // Random longitude between -180 and 180
    };
  }
  
  // Randomly simulate whether a driver accepts or declines the ride
  function willDriverAccept() {
    return Math.random() > 0.3; // 70% chance driver accepts the ride
  }
  
  // Simulate sending notification to a driver (just using console.log here)
  const sendNotification = (driverId, riderId) => {
    console.log(`Sending notification to ${driverId} for Rider ${riderId}`);
  };
  
  // Simulate accepting a ride (driver updates status to "busy")
  const acceptRide = (driverId) => {
    drivers.set(driverId, { ...drivers.get(driverId), status: "busy" });
    console.log(`${driverId} has accepted the ride and is now busy.`);
  };
  
  // Simulate rejecting a ride (driver updates status to "available" again)
  const rejectRide = (driverId) => {
    drivers.set(driverId, { ...drivers.get(driverId), status: "available" });
    console.log(`${driverId} declined the ride.`);
  };
  
  // Add a rider to the queue
  const addRiderToQueue = (riderId) => {
    rideQueue.push(riderId); // Add the rider to the queue
    riderAssignments.set(riderId, false); // Initially, no rider has been assigned a driver
    console.log(`Rider ${riderId} has been added to the queue.`);
  };
  
  // Process the ride requests in the queue
  const processQueue = async () => {
    if (rideQueue.length === 0) {
      console.log("No riders in the queue.");
      return;
    }
  
    const riderId = rideQueue.shift(); // Dequeue the next rider
    console.log(`Processing ride request for Rider ${riderId}...`);
  
    // Check if the rider has already been assigned a driver (to avoid unnecessary notifications)
    if (riderAssignments.get(riderId)) {
      console.log(`Rider ${riderId} has already been assigned a driver. Skipping further notifications.`);
      return;
    }
  
    // Filter available drivers
    const availableDrivers = [...drivers].filter(([driverId, driverData]) => driverData.status === "available");
  
    if (availableDrivers.length === 0) {
      console.log(`No available drivers for Rider ${riderId}. Rider will remain in the queue.`);
      rideQueue.push(riderId); // Re-add the rider to the end of the queue
      return;
    }
  
    // Flag to track if a ride is accepted by any driver
    let rideAccepted = false;
  
    // Iterate over the available drivers and send notifications one by one, without blocking
    for (const [driverId, driverData] of availableDrivers) {
      // Check if the ride has already been accepted by another driver
      if (rideAccepted) {
        console.log(`Ride for Rider ${riderId} has already been accepted. No need to notify further drivers.`);
        break; // Exit the loop as no further notifications need to be sent
      }
  
      // Simulate waiting for 10-15 seconds before notifying
      console.log(`Waiting for 10-15 seconds before notifying ${driverId}...`);
      await new Promise((resolve) => setTimeout(resolve, Math.random() * (15000 - 10000) + 10000)); // Delay of 10-15 seconds
  
      sendNotification(driverId, riderId); // Send notification
  
      // Simulate random acceptance
      if (willDriverAccept()) {
        acceptRide(driverId); // Driver accepts the ride
        rideAccepted = true; // Set flag to true to stop notifying other drivers
        riderAssignments.set(riderId, true); // Mark the rider as assigned a driver
      } else {
        rejectRide(driverId); // Driver declines the ride
      }
    }
  
    if (!rideAccepted) {
      console.log(`No drivers accepted the ride for Rider ${riderId}. Rider will remain in the queue.`);
      rideQueue.push(riderId); // Re-add the rider to the end of the queue if no driver accepts
    }
  };
  
  // Simulate a rider requesting a ride (add to the queue)
  const requestRide = (riderId) => {
    console.log(`Rider ${riderId} is requesting a ride...`);
    addRiderToQueue(riderId); // Add rider to the queue
    processQueue(); // Process the ride request (check if there's an available driver)
  };
  
  // Simulate multiple riders requesting rides asynchronously
  const simulateRiders = () => {
    setTimeout(() => rider1Request(), Math.random() * 5000); // Rider 1 requests after a random time (0-5 seconds)
    setTimeout(() => rider2Request(), Math.random() * 5000); // Rider 2 requests after a random time (0-5 seconds)
    setTimeout(() => rider3Request(), Math.random() * 5000); // Rider 3 requests after a random time (0-5 seconds)
  };
  
  // Simulate three riders requesting rides
  const rider1Request = () => {
    requestRide(1); // Rider 1 requests a ride
  };
  
  const rider2Request = () => {
    requestRide(2); // Rider 2 requests a ride
  };
  
  const rider3Request = () => {
    requestRide(3); // Rider 3 requests a ride
  };
  
  // Calling the simulateRiders function to simulate riders requesting rides
  simulateRiders();
  