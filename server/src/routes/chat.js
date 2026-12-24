import { Router } from "express";
import { z } from "zod";
import { Match } from "../models/Match.js";
import { requireAuth } from "../services/auth.js";
import { getRecentChat, postChatMessage } from "../services/chatService.js";
import { publishMatchEvent } from "../ws/hub.js";

const router = Router();

const chatSchema = z.object({
  text: z.string().trim().min(1, "Message cannot be empty").max(300, "Max 300 characters"),
});

router.get("/:id/chat", async (req, res) => {
  const exists = await Match.exists({ _id: req.params.id });
  if (!exists) {
    return res.status(404).json({ error: "Match not found" });
  }
  const messages = await getRecentChat(req.params.id, 50);
  res.json({ messages });
});

router.post("/:id/chat", requireAuth, async (req, res) => {
  const exists = await Match.exists({ _id: req.params.id });
  if (!exists) {
    return res.status(404).json({ error: "Match not found" });
  }

  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Chat message text (1-300 chars) is required" });
  }

  try {
    const message = await postChatMessage({
      user: req.user,
      matchId: req.params.id,
      text: parsed.data.text,
    });

    await publishMatchEvent(req.params.id, {
      type: "chat",
      matchId: req.params.id,
      message,
    });

    res.status(201).json({ message });
  } catch (err) {
    if (err.status === 429 && err.retryAfterSeconds) {
      res.set("Retry-After", String(err.retryAfterSeconds));
    }
    res.status(err.status || 500).json({
      error: err.message,
      moderationSource: err.moderationSource,
    });
  }
});

export default router;
