import { Router } from "express";
import { z } from "zod";
import { Match } from "../models/Match.js";
import { requireAuth } from "../services/auth.js";
import {
  getLeaderboard,
  getUserPredictions,
  submitPrediction,
} from "../services/predictionService.js";
import { publishMatchEvent } from "../ws/hub.js";

const router = Router();

const predictionSchema = z.object({
  innings: z.union([z.literal(1), z.literal(2), z.string().regex(/^[12]$/)]).transform(Number),
  over: z.coerce.number().int().min(1).max(50),
  bucket: z.enum(["0-5", "6-10", "11+"]),
});

router.post("/:id/predictions", requireAuth, async (req, res) => {
  const parsed = predictionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Expected { innings: 1|2, over: number, bucket: '0-5'|'6-10'|'11+' }",
      details: parsed.error.flatten().fieldErrors,
    });
  }

  try {
    const prediction = await submitPrediction({
      user: req.user,
      matchId: req.params.id,
      innings: parsed.data.innings,
      over: parsed.data.over,
      bucket: parsed.data.bucket,
    });

    await publishMatchEvent(req.params.id, {
      type: "prediction_submitted",
      matchId: req.params.id,
      round: prediction.round,
      innings: prediction.innings,
      over: prediction.over,
      userName: req.user.name,
    });

    res.status(201).json({ prediction });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/:id/predictions/me", requireAuth, async (req, res) => {
  const match = await Match.findById(req.params.id).lean();
  if (!match) {
    return res.status(404).json({ error: "Match not found" });
  }
  const predictions = await getUserPredictions(req.user.id, req.params.id);
  res.json({ predictions, currentRound: match.round });
});

router.get("/:id/leaderboard", async (req, res) => {
  const exists = await Match.exists({ _id: req.params.id });
  if (!exists) {
    return res.status(404).json({ error: "Match not found" });
  }
  const leaderboard = await getLeaderboard(req.params.id, 50);
  res.json({ matchId: req.params.id, leaderboard });
});

export default router;
