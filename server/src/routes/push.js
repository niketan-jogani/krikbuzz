import { Router } from "express";
import { z } from "zod";
import { optionalAuth } from "../services/auth.js";
import {
  getPublicVapidKey,
  removeSubscription,
  saveSubscription,
} from "../services/pushService.js";

const router = Router();

const subSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

router.get("/public-key", (_req, res) => {
  res.json({ publicKey: getPublicVapidKey() });
});

router.post("/subscribe", optionalAuth, async (req, res) => {
  const parsed = subSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid push subscription object" });
  }
  await saveSubscription({
    userId: req.user?.id || null,
    subscription: parsed.data,
  });
  res.status(201).json({ ok: true });
});

router.delete("/subscribe", async (req, res) => {
  const endpoint = req.body?.endpoint;
  if (!endpoint || typeof endpoint !== "string") {
    return res.status(400).json({ error: "endpoint is required" });
  }
  await removeSubscription(endpoint);
  res.json({ ok: true });
});

export default router;
