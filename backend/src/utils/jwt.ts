import jwt from "jsonwebtoken";

const ACCESS_TOKEN_EXPIRY = "15m";
const REFRESH_TOKEN_EXPIRY = "7d";
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const getRequiredSecret = (
  key: "ACCESS_SECRET" | "REFRESH_SECRET"
): string => {
  const value = process.env[key];
  if (!value || value.trim().length === 0) {
    throw new Error(`${key} is not configured`);
  }
  return value;
};

export const generateAccessToken = (userId: number) => {
  const secret = getRequiredSecret("ACCESS_SECRET");
  return jwt.sign({ userId }, secret, {
    expiresIn: ACCESS_TOKEN_EXPIRY,
  });
};

export const generateRefreshToken = (userId: number) => {
  const secret = getRequiredSecret("REFRESH_SECRET");
  return jwt.sign({ userId }, secret, {
    expiresIn: REFRESH_TOKEN_EXPIRY,
  });
};
