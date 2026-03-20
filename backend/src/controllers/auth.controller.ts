import { Request, Response } from "express";
import bcrypt from "bcrypt";
import { Prisma, User } from "@prisma/client";
import prisma from "../prisma/client";
import {
  generateAccessToken,
  generateRefreshToken,
  REFRESH_TOKEN_TTL_MS,
} from "../utils/jwt";
import jwt from "jsonwebtoken";
import crypto from "crypto";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_HASH_REGEX = /^\$2[abxy]\$\d{2}\$.{53}$/;

const hashToken = (token: string): string => {
  return crypto.createHash("sha256").update(token).digest("hex");
};

const isValidEmail = (email: string): boolean => {
  return EMAIL_REGEX.test(email);
};

const parseCredentials = (
  req: Request
):
  | { email: string; password: string }
  | { errorMessage: string } => {
  const body = req.body as
    | { email?: unknown; password?: unknown }
    | undefined;

  if (!body || typeof body !== "object") {
    return { errorMessage: "Request body must be a valid JSON object" };
  }

  const { email, password } = body;
  if (typeof email !== "string" || typeof password !== "string") {
    return { errorMessage: "Email and password are required" };
  }

  const normalizedEmail = email.trim().toLowerCase();
  const rawPassword = password;
  const trimmedPassword = password.trim();

  if (!normalizedEmail || !trimmedPassword) {
    return { errorMessage: "Email and password are required" };
  }

  if (!isValidEmail(normalizedEmail)) {
    return { errorMessage: "Email format is invalid" };
  }

  return { email: normalizedEmail, password: rawPassword };
};

const parseForgotPasswordInput = (
  req: Request
):
  | { email: string; newPassword: string }
  | { errorMessage: string } => {
  const body = req.body as
    | { email?: unknown; newPassword?: unknown }
    | undefined;

  if (!body || typeof body !== "object") {
    return { errorMessage: "Request body must be a valid JSON object" };
  }

  const { email, newPassword } = body;

  if (typeof email !== "string" || typeof newPassword !== "string") {
    return { errorMessage: "Email and newPassword are required" };
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPassword = newPassword.trim();

  if (!normalizedEmail || !normalizedPassword) {
    return { errorMessage: "Email and newPassword are required" };
  }

  if (!isValidEmail(normalizedEmail)) {
    return { errorMessage: "Email format is invalid" };
  }

  if (normalizedPassword.length < 8) {
    return { errorMessage: "New password must be at least 8 characters long" };
  }

  return { email: normalizedEmail, newPassword: normalizedPassword };
};

const extractRefreshToken = (req: Request): string | null => {
  const body = req.body as { refreshToken?: unknown } | undefined;
  if (!body || typeof body !== "object") {
    return null;
  }

  const { refreshToken } = body;
  if (typeof refreshToken !== "string" || refreshToken.trim().length === 0) {
    return null;
  }

  return refreshToken.trim();
};

const parseRefreshUserId = (refreshToken: string): number => {
  const refreshSecret = process.env.REFRESH_SECRET;
  if (!refreshSecret || refreshSecret.trim().length === 0) {
    throw new Error("REFRESH_SECRET is not configured");
  }

  const decoded = jwt.verify(refreshToken, refreshSecret);
  if (
    typeof decoded !== "object" ||
    decoded === null ||
    typeof (decoded as { userId?: unknown }).userId !== "number"
  ) {
    throw new Error("Refresh token payload is invalid");
  }

  return (decoded as { userId: number }).userId;
};

const isBcryptHash = (value: string): boolean => {
  return BCRYPT_HASH_REGEX.test(value);
};

const findUserByEmail = async (
  normalizedEmail: string
): Promise<User | null> => {
  const exactMatch = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (exactMatch) {
    return exactMatch;
  }

  return prisma.user.findFirst({
    where: {
      email: {
        equals: normalizedEmail,
        mode: "insensitive",
      },
    },
  });
};

const normalizeUserEmailIfPossible = async (
  user: User,
  normalizedEmail: string
): Promise<User> => {
  if (user.email === normalizedEmail) {
    return user;
  }

  const collision = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (collision && collision.id !== user.id) {
    return user;
  }

  try {
    return await prisma.user.update({
      where: { id: user.id },
      data: { email: normalizedEmail },
    });
  } catch {
    return user;
  }
};

const verifyPasswordWithFallback = async (
  user: User,
  inputPassword: string
): Promise<boolean> => {
  if (isBcryptHash(user.password)) {
    const exactMatch = await bcrypt.compare(inputPassword, user.password);
    if (exactMatch) {
      return true;
    }

    const trimmedInput = inputPassword.trim();
    if (trimmedInput !== inputPassword && trimmedInput.length > 0) {
      const trimmedMatch = await bcrypt.compare(trimmedInput, user.password);
      if (trimmedMatch) {
        return true;
      }
    }

    return false;
  }

  const trimmedInput = inputPassword.trim();
  const legacyMatch =
    user.password === inputPassword || user.password === trimmedInput;

  if (!legacyMatch) {
    return false;
  }

  const passwordToHash =
    user.password === inputPassword ? inputPassword : trimmedInput;

  const hashedPassword = await bcrypt.hash(passwordToHash, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { password: hashedPassword },
  });

  return true;
};

const handleAuthError = (err: unknown, res: Response, scope: string) => {
  console.error(`${scope} error:`, err);

  if (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    err.code === "P2021"
  ) {
    return res.status(500).json({
      message:
        "Database schema is outdated for auth flow. Run Prisma migrations or `prisma db push`.",
    });
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    return res.status(503).json({
      message: "Database is unavailable. Please try again after the DB is reachable.",
    });
  }

  if (
    err instanceof Error &&
    (err.message.includes("ACCESS_SECRET") ||
      err.message.includes("REFRESH_SECRET"))
  ) {
    return res.status(500).json({
      message: "Token configuration is invalid",
    });
  }

  return res.status(500).json({ message: "Server error" });
};

// REGISTER
export const register = async (req: Request, res: Response) => {
  try {
    const parsed = parseCredentials(req);
    if ("errorMessage" in parsed) {
      return res.status(400).json({ message: parsed.errorMessage });
    }

    const { email, password } = parsed;
    const existingUser = await findUserByEmail(email);
    if (existingUser)
      return res.status(409).json({ message: "User already exists" });

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: { email, password: hashedPassword },
      select: {
        id: true,
        email: true,
        createdAt: true,
      },
    });

    return res.status(201).json({ message: "User created", user });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return res.status(409).json({ message: "User already exists" });
    }

    return handleAuthError(err, res, "register");
  }
};

// LOGIN
export const login = async (req: Request, res: Response) => {
  try {
    const parsed = parseCredentials(req);
    if ("errorMessage" in parsed) {
      return res.status(400).json({ message: parsed.errorMessage });
    }

    const { email, password } = parsed;

    const foundUser = await findUserByEmail(email);
    if (!foundUser)
      return res.status(401).json({ message: "Invalid credentials" });

    const user = await normalizeUserEmailIfPossible(foundUser, email);

    const isMatch = await verifyPasswordWithFallback(user, password);
    if (!isMatch)
      return res.status(401).json({ message: "Invalid credentials" });

    const accessToken = generateAccessToken(user.id);
    const refreshToken = generateRefreshToken(user.id);
    const refreshTokenHash = hashToken(refreshToken);

    await prisma.refreshToken.create({
      data: {
        tokenHash: refreshTokenHash,
        userId: user.id,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
    });

    await prisma.refreshToken.deleteMany({
      where: {
        userId: user.id,
        OR: [{ revokedAt: { not: null } }, { expiresAt: { lt: new Date() } }],
      },
    });

    return res.json({ accessToken, refreshToken });
  } catch (err) {
    return handleAuthError(err, res, "login");
  }
};

// REFRESH TOKEN
export const refresh = async (req: Request, res: Response) => {
  const refreshToken = extractRefreshToken(req);
  if (!refreshToken) {
    return res.status(400).json({ message: "Refresh token is required" });
  }

  try {
    const userId = parseRefreshUserId(refreshToken);
    const refreshTokenHash = hashToken(refreshToken);

    const tokenRecord = await prisma.refreshToken.findFirst({
      where: {
        tokenHash: refreshTokenHash,
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (!tokenRecord) {
      return res.status(401).json({ message: "Invalid refresh token" });
    }

    const newAccessToken = generateAccessToken(userId);
    return res.json({ accessToken: newAccessToken });
  } catch (err) {
    console.error("refresh error:", err);

    if (
      err instanceof jwt.JsonWebTokenError ||
      err instanceof jwt.TokenExpiredError ||
      (err instanceof Error &&
        err.message.includes("payload is invalid"))
    ) {
      return res.status(401).json({ message: "Invalid refresh token" });
    }

    if (err instanceof Error && err.message.includes("REFRESH_SECRET")) {
      return res.status(500).json({
        message: "Token configuration is invalid",
      });
    }

    if (err instanceof Prisma.PrismaClientInitializationError) {
      return res.status(503).json({
        message: "Database is unavailable. Please try again after the DB is reachable.",
      });
    }

    return res.status(500).json({ message: "Server error" });
  }
};

// LOGOUT
export const logout = async (req: Request, res: Response) => {
  try {
    const refreshToken = extractRefreshToken(req);
    if (!refreshToken) {
      return res.status(400).json({ message: "Refresh token is required" });
    }

    let userId: number;
    try {
      userId = parseRefreshUserId(refreshToken);
    } catch {
      return res.status(200).json({ message: "Logged out successfully" });
    }

    const refreshTokenHash = hashToken(refreshToken);
    await prisma.refreshToken.updateMany({
      where: {
        tokenHash: refreshTokenHash,
        userId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    return res.status(200).json({ message: "Logged out successfully" });
  } catch (err) {
    console.error("logout error:", err);
    return res.status(500).json({ message: "Server error" });
  }
};

// FORGOT PASSWORD
export const forgotPassword = async (req: Request, res: Response) => {
  try {
    const parsed = parseForgotPasswordInput(req);
    if ("errorMessage" in parsed) {
      return res.status(400).json({ message: parsed.errorMessage });
    }

    const { email, newPassword } = parsed;
    const foundUser = await findUserByEmail(email);

    if (!foundUser) {
      return res.status(404).json({ message: "User not found" });
    }

    const user = await normalizeUserEmailIfPossible(foundUser, email);
    const passwordHash = await bcrypt.hash(newPassword, 10);
    const now = new Date();

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { password: passwordHash },
      }),
      prisma.refreshToken.updateMany({
        where: {
          userId: user.id,
          revokedAt: null,
        },
        data: { revokedAt: now },
      }),
    ]);

    return res.status(200).json({
      message: "Password updated successfully. Please login again.",
    });
  } catch (err) {
    console.error("forgotPassword error:", err);
    return res.status(500).json({ message: "Server error" });
  }
};
