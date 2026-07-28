import { verifyToken } from "#utils/jwt.js";
import cookie from 'cookie';

const socketAuthMiddleware = (socket, next) => {
  let token;

  // 1. Try extracting token from cookies
  const cookieHeader = socket.handshake.headers?.cookie;
  if (cookieHeader) {
    const cookies = cookie.parse(cookieHeader);
    token = cookies.access_token;
  }

  // 2. If no token in cookie, try Authorization header
  if (!token) {
    const authHeader = socket.handshake.headers?.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }
  }

  // 3. auth payload (Browser clients)
  if (!token) {
    const authToken = socket.handshake.auth?.token;
    if (authToken) {
      token = authToken.startsWith("Bearer ") ? authToken.split(" ")[1] : authToken;
    }
  }

  if (!token) {
    return next(new Error('Authentication token missing'));
  }

  try {
    const decoded = verifyToken(token);
    socket.user = decoded; // Attach user data to socket
    next();
  } catch (err) {
    return next(new Error('Invalid token'));
  }
};

export default socketAuthMiddleware;