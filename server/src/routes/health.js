import { Router } from "express";
import { config } from "../config.js";
import { isRedisEnabled } from "../redis.js";
import { isGeminiEnabled } from "../services/aiService.js";
import { getConnectedClientCount } from "../ws/hub.js";

const router = Router();

router.get("/", (_req, res) => {
  res.json({
    status: "ok",
    instanceId: config.instanceId,
    redis: isRedisEnabled(),
    gemini: isGeminiEnabled(),
    wsClients: getConnectedClientCount(),
  });
});

export default router;
