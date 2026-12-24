import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import { config } from "./config.js";
import { closeDb, connectDb } from "./db.js";
import { closeRedis, initRedis } from "./redis.js";
import askRouter from "./routes/ask.js";
import authRouter from "./routes/auth.js";
import chatRouter from "./routes/chat.js";
import healthRouter from "./routes/health.js";
import matchesRouter from "./routes/matches.js";
import predictionsRouter from "./routes/predictions.js";
import pushRouter from "./routes/push.js";
import {
  getMatchSnapshot,
  startDemoSimulator,
  stopDemoSimulator,
} from "./services/matchService.js";
import { initPushService } from "./services/pushService.js";
import {
  attachWebSocketHub,
  closeWebSocketHub,
  setSnapshotProvider,
} from "./ws/hub.js";

const app = express();

// CORS configured for dev & single-origin prod
const allowedOrigins =
  config.corsOrigin === "*"
    ? true
    : config.corsOrigin.split(",").map((o) => o.trim()).filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);
app.use(express.json({ limit: "256kb" }));

// Expose API instance ID header so judges can verify G1 load balancing live!
app.use((_req, res, next) => {
  res.setHeader("X-Krikbuzz-Instance", config.instanceId);
  next();
});

// Routes matching exact contract
app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/matches", matchesRouter);
app.use("/api/matches", predictionsRouter);
app.use("/api/matches", chatRouter);
app.use("/api/matches", askRouter);
app.use("/api/push", pushRouter);

// Serve built React PWA from ./public when running as a single-container cloud deployment
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const staticDir = path.resolve(__dirname, "../public");
if (fs.existsSync(staticDir)) {
  app.use(express.static(staticDir));
  app.use((req, res, next) => {
    if (req.method === "GET" && !req.path.startsWith("/api/") && req.path !== "/ws") {
      return res.sendFile(path.join(staticDir, "index.html"));
    }
    return next();
  });
}

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
});

// Error handler (Express 5 catches async route errors automatically)
app.use((err, _req, res, _next) => {
  console.error("[server:error]", err);
  res.status(err.status || 500).json({
    error: err.message || "Internal server error",
  });
});

async function main() {
  await connectDb();
  await initRedis();
  await initPushService();

  const server = http.createServer(app);
  setSnapshotProvider(getMatchSnapshot);
  attachWebSocketHub(server);

  server.listen(config.port, () => {
    console.log(
      `[server] Krikbuzz Live API (${config.instanceId}) listening on http://localhost:${config.port}`
    );
    startDemoSimulator();
  });

  const shutdown = async (signal) => {
    console.log(`\n[server] ${signal} received, shutting down gracefully...`);
    await stopDemoSimulator();
    await closeWebSocketHub();
    server.close();
    await closeRedis();
    await closeDb();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("[server] Fatal startup error:", err);
  process.exit(1);
});
