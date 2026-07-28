import errorCodes from "#utils/errorCodes.js";
import { verifyToken } from "#utils/jwt.js";
import responseHandler from "#utils/responseHandler.js";
import prisma from "../database/db.js";
import { redis } from "../database/redis.js";

// const authMiddleware = (req, res, next) => {
//     const token = req.cookies.access_token;
//     console.log(`Access token: ${token}`);
    
//     if (!token) {
//         return responseHandler.error(res, "UNAUTHORIZED");
//     }

//     try {
//         const decoded = verifyToken(token);
//         req.user = decoded; // Attach user data to request
//         next();
//     } catch (error) {
//         return responseHandler.error(res, "INVALID_TOKEN");
//     }
// };

// const authMiddleware = (req, res, next) => {
//     // 1. Check token in cookies (for web)
//     let token = req.cookies?.access_token;

//     // 2. If not found, check in Authorization header (for mobile apps)
//     if (!token && req.headers.authorization?.startsWith('Bearer ')) {
//         token = req.headers.authorization.split(' ')[1];
//     }

//     console.log(`Access token: ${token}`);

//     if (!token) {
//         return responseHandler.error(res,errorCodes.UNAUTHORIZED);
//     }

//     try {
//         const decoded = verifyToken(token);
//         req.user = decoded; // Attach user data to request
//         next();
//     } catch (error) {
//         return responseHandler.error(res, "INVALID_TOKEN");
//     }
// };



const ACCESS_TOKEN_EXPIRY_SECONDS = 8 * 60 * 60; // 8 hours


const authMiddleware = async (req, res, next) => {
    console.log('Auth Middleware Enter')
  let token = req.cookies?.access_token;

  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  console.log('Auth Middleware Enter token',token)

  if (!token) {
    return responseHandler.error(res, errorCodes.UNAUTHORIZED);
  }

  let decoded;
  let redisKey;

  try {
    // Decode JWT without verifying yet (to extract user ID & role)
    decoded = verifyToken(token); 

    console.log('VerifyToken : ',decoded)

    if(decoded?.role == 'guest'){
      console.log('Decoded guest ::: ',decoded)
      req.user = decoded
      next();
      return  // Skip Redis check for admin
    }

    if (!decoded || !decoded.id || !decoded.roleId) {
        console.log('Decoded ::: ',decoded)
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    if(decoded.role == 'admin'){
      console.log('Decoded Admin ::: ',decoded)
      req.user = decoded
      next();
      return  // Skip Redis check for admin
    }

    redisKey = `auth_token:${decoded.id}`;
    
    // Step 1: Check token in Redis
    let storedToken = await redis.get(redisKey);

    // Step 2: If not in Redis, check DB
    if (!storedToken) {
      console.log('storedToken',storedToken,decoded)
      const tokenRecord = await prisma.authToken.findFirst({
        where: {
          profileId: BigInt(decoded.id)
        }
      });

      console.log('tokenRecord',tokenRecord)

      if (tokenRecord) {
         console.log('tokenRecord IF',tokenRecord)
        storedToken = tokenRecord.token;
        await redis.set(redisKey, storedToken, 'EX', ACCESS_TOKEN_EXPIRY_SECONDS);
      }

    }

    
    // Step 3: Compare tokens first
    if (storedToken !== token) {
        console.log('storedToken !== token ', storedToken !== token)
      return responseHandler.error(res, errorCodes.UNAUTHORIZED);
    }

    console.log("AuthMiddleware URL:", req.originalUrl);

    // Step 5: Success
    req.user = decoded;
    next();
  } catch (error) {
    console.error("Auth Middleware Error:", error.message);
    return responseHandler.error(res, errorCodes.UNAUTHORIZED);
  }
};


export default authMiddleware
