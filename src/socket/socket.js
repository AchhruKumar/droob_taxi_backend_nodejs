// src/socket.js
import { Server } from 'socket.io';
import socketAuthMiddleware from '#middlewares/socketAuth.js';
import registerSocketHandlers from './events/index.js';

import { redis,redisSubscriber } from '../database/redis.js';
import { createAdapter } from '@socket.io/redis-adapter';

let socketPORT = process.env.SOCKET_PORT || 3059; // Default port
export let io = null; // Only one instance

export function initSocketServer() {
  if (io) {
    console.log('Socket server is already running');
    return io;
  }

  io = new Server(socketPORT, {
    cors: { origin: '*' }
  });

  io.adapter(createAdapter(redis, redisSubscriber)); // Use Redis adapter

  io.on('connection', socket => {
    console.log('New socket connection');
    // Your socket logic here...
  });

  console.log(`Socket server started on port ${socketPORT}`);

  io.use(socketAuthMiddleware);

  registerSocketHandlers(io);

  return io;

}

export function getSocketServer() {
  if (!io) throw new Error('Socket server not initialized yet.');
  return io;
}