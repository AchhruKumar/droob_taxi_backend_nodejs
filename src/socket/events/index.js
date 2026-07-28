const registerSocketHandlers = (io) => {
  io.on("connection", (socket) => {
    console.log(
      `🟢 User connected: ${socket.id} - ${JSON.stringify(socket.user)}`,
    );

    // === Chat Events ===

    socket.on("join:room", ({ room }) => {
      socket.join(room);
      console.log(`📥 ${socket.id} joined room ${room}`);
      socket.emit("room:joined", { userId: socket.id });
    });

    socket.on("leave:room", ({ room }) => {
      socket.emit("room:left", { userId: socket.id });
      socket.leave(room);
      console.log(`📤 ${socket.id} left room ${room}`);
    });

    // === Ride Events ===

    socket.on("ride:location:update", (data) => {
      console.log(`🚕 Ride location:`, data);
      const { rideId, lat, long } = data;
      io.to(rideId).emit("ride:location:update", data);
    });

    socket.on("ride:checkGiftedUsed", (data) => {
      console.log("✅ RECEIVED:", data);
    });

    socket.on("ride:polyline:update", (data) => {
      console.log(`🚕 Ride polyline:`, data);
      const { rideId, polyline, routeType } = data;
      io.to(rideId).emit("ride:polyline:update", data);
    });

    socket.on("disconnect", () => {
      console.log(`🔴 User disconnected: ${socket.id}`);
    });
  });
};

export default registerSocketHandlers;
