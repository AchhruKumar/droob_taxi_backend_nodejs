import jwt from "jsonwebtoken";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { projectRoot } from "#utils/globalpath.js";

// Load RSA keys
const PRIVATE_KEY = fs.readFileSync(path.resolve(projectRoot, "./src/keys/private.key"), "utf8");
const PUBLIC_KEY = fs.readFileSync(path.resolve(projectRoot, "./src/keys/public.key"), "utf8");

// Token Expiry Config
const ACCESS_TOKEN_EXPIRY = "30d"; // Short-lived
const REFRESH_TOKEN_EXPIRY = "30d"; // Long-lived

// Generate Access Token
const generateAccessToken = (payload) => {
  return jwt.sign(
    {
      ...payload,
      iat: Math.floor(Date.now() / 1000),
      jti: crypto.randomUUID(),
    },
    PRIVATE_KEY,
    {
      algorithm: "RS256",
      expiresIn: ACCESS_TOKEN_EXPIRY,
    }
  );
};

// Generate Refresh Token
const generateRefreshToken = (payload) => {
  return jwt.sign(
    {
      userId: payload.userId, // Only store minimal info
      iat: Math.floor(Date.now() / 1000),
      jti: crypto.randomUUID(),
    },
    PRIVATE_KEY,
    {
      algorithm: "RS256",
      expiresIn: REFRESH_TOKEN_EXPIRY,
    }
  );
};

// **New Function to Generate Both Tokens**
const generateTokens = (user) => {
  return {
    accessToken: generateAccessToken(user),
  };
  // refreshToken: generateRefreshToken(user),
};

const generateShortToken = (payload) => {
  const token = jwt.sign(
    {
      ...payload,
      iat: Math.floor(Date.now() / 1000),
      jti: crypto.randomUUID(),
    },
    PRIVATE_KEY,
    {
      algorithm: "RS256",
      expiresIn: '30m',
    }
  );

  return token;
}

// Verify Token (Access or Refresh)
const verifyToken = (token) => {
  try {
    return jwt.verify(token, PUBLIC_KEY, { algorithms: ["RS256"] });
  } catch (error) {
    console.error("JWT verification failed:", error.message);
    return null;
  }
};

// Refresh Token Function (Generate New Access Token)
const refreshAccessToken = (refreshToken) => {
  try {
    const decoded = verifyToken(refreshToken);
    if (!decoded) return null;

    return generateAccessToken({ userId: decoded.userId });
  } catch (error) {
    console.error("Refresh token invalid:", error.message);
    return null;
  }
};

export {
  generateTokens,
  verifyToken,
  refreshAccessToken,
  generateShortToken
};
