import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || "development",
  instanceId:
    process.env.INSTANCE_ID || `api-${process.pid}-${Math.random().toString(36).slice(2, 6)}`,
  mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/krikbuzz_live",
  redisUrl: process.env.REDIS_URL || "",
  jwtSecret: process.env.JWT_SECRET || "dev-change-me-super-secret-krikbuzz-jwt-key-2026",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  adminEmail: (process.env.ADMIN_EMAIL || "admin@krikbuzz.live").toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || "Admin@Krikbuzz2026",
  adminName: process.env.ADMIN_NAME || "Match Admin",
  simulatorEnabled: process.env.SIMULATOR_ENABLED !== "false",
  singleInstance: process.env.SINGLE_INSTANCE === "true",
  simulatorIntervalMs: Math.max(500, Number(process.env.SIMULATOR_INTERVAL_MS || 2500)),
  demoOversPerInnings: Math.max(1, Number(process.env.DEMO_OVERS_PER_INNINGS || 5)),
  demoBreakMs: Math.max(1000, Number(process.env.DEMO_BREAK_MS || 6000)),
  maxStoredBallsPerMatch: Math.max(200, Number(process.env.MAX_STORED_BALLS || 1000)),
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModelFast: process.env.GEMINI_MODEL_FAST || "gemini-3.5-flash-lite",
  geminiModelQa: process.env.GEMINI_MODEL_QA || "gemini-helium",
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY || "",
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || "",
  vapidSubject: process.env.VAPID_SUBJECT || "mailto:admin@krikbuzz.live",
  corsOrigin: process.env.CORS_ORIGIN || "*",
};
