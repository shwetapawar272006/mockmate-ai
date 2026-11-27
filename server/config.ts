import crypto from "node:crypto";
import path from "node:path";

const fallbackJwtSecret = crypto.randomBytes(32).toString("hex");

export const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || "development",
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  jwtSecret: process.env.JWT_SECRET || fallbackJwtSecret,
  jwtExpiresInSeconds: 60 * 60 * 24, // 24 hours
  dbPath: process.env.DB_PATH || path.resolve(process.cwd(), "data", "mockmate.db"),
  codeSandboxUrl: (process.env.CODE_SANDBOX_URL || "").trim(),
  appUrl: process.env.APP_URL || "http://localhost:3000",
};
