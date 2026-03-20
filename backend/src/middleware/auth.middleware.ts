import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

type AuthenticatedRequest = Request & {
  user?: {
    userId: number;
  };
};

export const verifyToken = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  const token =
    typeof authHeader === "string" && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : undefined;

  if (!token) return res.status(401).json({ message: "Unauthorized" });

  const accessSecret = process.env.ACCESS_SECRET;
  if (!accessSecret || accessSecret.trim().length === 0) {
    return res.status(500).json({
      message: "Token configuration is invalid",
    });
  }

  try {
    const decoded = jwt.verify(token, accessSecret);
    if (
      typeof decoded !== "object" ||
      decoded === null ||
      typeof (decoded as { userId?: unknown }).userId !== "number"
    ) {
      return res.status(401).json({ message: "Invalid token" });
    }

    req.user = {
      userId: (decoded as { userId: number }).userId,
    };
    next();
  } catch {
    res.status(401).json({ message: "Invalid token" });
  }
};
