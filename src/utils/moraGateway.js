import crypto from "crypto";
import { redis } from "../database/redis.js";
import axios from "axios";

const OTP_TTL_SECONDS = 300;        // 5 minutes
const MAX_VERIFY_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 30; // 30 sec

const {
  MORA_SMS_GATEWAY_API_KEY,
  MORA_SMS_GATEWAY_URL,
  MORA_SMS_GATEWAY_SENDER_NAME,
  MORA_SMS_GATEWAY_USER_NAME
} = process.env;


const otpKey = (phone) => `otp:${phone}`;
const attemptsKey = (phone) => `otp:${phone}:attempts`;
const resendKey = (phone) => `otp:${phone}:resend`;

const hashOTP = (otp) =>
  crypto.createHash("sha256").update(otp).digest("hex");

const safeCompare = (a, b) =>
  crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));


const generateOTP = (length = 4) => {
  const min = 10 ** (length - 1);
  const max = 10 ** length - 1;
  return crypto.randomInt(min, max + 1).toString();
};

const normalizePhoneNumber = (phone) => {
  if (!phone) return null;

  return phone
    .toString()
    .trim()
    .replace(/^\+/, "");
};


const sendOTP = async (phone_number) => {
  if (!phone_number) return false;

  const phoneNumber = normalizePhoneNumber(phone_number);
  const otp = generateOTP(4);

  console.log('Generated OTP:', otp,phoneNumber);

  const hash = hashOTP(otp);

  // ✅ Atomic write (no overwrite, no race)
  const ok = await redis.set(
    otpKey(phoneNumber),
    hash,
    "EX",
    OTP_TTL_SECONDS,
    "NX"
  );

  if (!ok) return false; // OTP already active

  // ⛔ NEVER LOG OTP IN PRODUCTION
  console.log("OTP:", otp);

  sendSMS(phoneNumber, `Your OTP is ${otp}`)

  return true;
};

/* =====================================================
   VERIFY OTP (FAST PATH)
===================================================== */
const verifyOTP = async (phone_number, otpCode) => {
  if (!phone_number || !otpCode) return false;

    const phoneNumber = normalizePhoneNumber(phone_number);
  const key = otpKey(phoneNumber);
  const storedHash = await redis.get(key);

  if (!storedHash) return false;

  const incomingHash = hashOTP(otpCode);

  // ✅ Constant-time compare
  if (safeCompare(storedHash, incomingHash)) {
    // 🔥 Single RTT cleanup
    await redis.multi()
      .del(key)
      .del(attemptsKey(phoneNumber))
      .del(resendKey(phoneNumber))
      .exec();

    return true;
  }

  // ❌ Invalid OTP → count attempt
  const attempts = await redis.incr(attemptsKey(phoneNumber));

  if (attempts === 1) {
    await redis.expire(attemptsKey(phoneNumber), OTP_TTL_SECONDS);
  }

  // 🚫 Lock after max attempts
  if (attempts >= MAX_VERIFY_ATTEMPTS) {
    await redis.multi()
      .del(key)
      .del(attemptsKey(phoneNumber))
      .del(resendKey(phoneNumber))
      .exec();
  }

  return false;
};

/* =====================================================
   RESEND OTP (FAST + SAFE)
===================================================== */
const resendOTP = async (phone_number) => {
  if (!phone_number) return false;

    const phoneNumber = normalizePhoneNumber(phone_number);
  // 1️⃣ Check OTP existence
  const exists = await redis.exists(otpKey(phoneNumber));
  if (!exists) {
    // OTP expired → generate new
    return await sendOTP(phoneNumber);
  }

  // 2️⃣ Cooldown enforcement (atomic)
  const allowed = await redis.set(
    resendKey(phoneNumber),
    "1",
    "EX",
    RESEND_COOLDOWN_SECONDS,
    "NX"
  );

  if (!allowed) return false; // Cooldown active

  /**
   * ⚠️ Redis stores only HASH (by design)
   * Resend SAME OTP via your notification layer
   */
  console.log("OTP resent to:", phoneNumber);

  sendSMS(phoneNumber, `Your OTP ${exists}`);

  return true;
};

/* =====================================================
   SEND SMS (STUB)
===================================================== */
const sendSMS = async (phone_number, message) => {
  if (!phone_number || !message) return false;

    const phoneNumber = normalizePhoneNumber(phone_number);
  try {
    const payload = new URLSearchParams({
      api_key: MORA_SMS_GATEWAY_API_KEY,
      username: MORA_SMS_GATEWAY_USER_NAME,
      sender: MORA_SMS_GATEWAY_SENDER_NAME,
      message,
      numbers: phoneNumber,
      return: "json"
    });

    const response = await axios.post(
      `${MORA_SMS_GATEWAY_URL}/sendsms`,
      payload.toString(),
      {
        timeout: 5000,
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        }
      }
    );

    const { status, data } = response.data;

    // ✅ CORRECT SUCCESS CHECK
    const isSuccess =
      status?.code === 200 &&
      status?.error === false &&
      data?.code === 100;

    if (!isSuccess) {
      console.error("❌ Mora SMS failed:", response.data);
      return false;
    }

    // ✅ SUCCESS
    return true;
  } catch (error) {
    console.error("❌ Mora SMS error:", {
      phoneNumber,
      error: error.response?.data || error.message
    });
    return false;
  }
};


/* =====================================================
   EXPORTS
===================================================== */
export default {
  sendOTP,
  resendOTP,
  verifyOTP,
  sendSMS
};
