import { Router } from "express";
import { z } from "zod";
import { Ball } from "../models/Ball.js";
import { InningsSummary } from "../models/InningsSummary.js";
import { Match } from "../models/Match.js";
import { computeMatchScorecard } from "../engine/cricket.js";
import { requireAdmin, requireAuth } from "../services/auth.js";
import {
  formatBallDoc,
  forceResetRound,
  getMatchSnapshot,
  recordNextBall,
  setSimulatorPaused,
} from "../services/matchService.js";

const router = Router();

router.get("/", async (_req, res) => {
  const matches = await Match.find({}).sort({ createdAt: 1 }).lean();

  const payload = await Promise.all(
    matches.map(async (m) => {
      const roundBalls = await Ball.find({ matchId: m._id, round: m.round })
        .sort({ seq: 1 })
        .lean();
      const scorecard = computeMatchScorecard(m, roundBalls);
      return {
        id: m._id,
        title: m.title,
        venue: m.venue,
        series: m.series,
        format: m.format,
        oversPerInnings: m.oversPerInnings,
        round: m.round,
        lastSeq: m.lastSeq,
        status: scorecard.status,
        simulatorPaused: Boolean(m.simulatorPaused),
        resultText: scorecard.resultText,
        summaryLine: scorecard.summaryLine,
        activeInnings: scorecard.activeInnings,
        openPrediction: scorecard.openPrediction,
        teams: scorecard.teams,
      };
    })
  );

  res.json({ matches: payload });
});

router.get("/:id", async (req, res) => {
  const snapshot = await getMatchSnapshot(req.params.id);
  if (!snapshot) {
    return res.status(404).json({ error: "Match not found" });
  }
  res.json(snapshot);
});

router.get("/:id/balls", async (req, res) => {
  const matchId = req.params.id;
  const exists = await Match.exists({ _id: matchId });
  if (!exists) {
    return res.status(404).json({ error: "Match not found" });
  }

  const sinceRaw = req.query.since;
  const since =
    sinceRaw !== undefined && sinceRaw !== "" ? Number.parseInt(String(sinceRaw), 10) : 0;

  if (Number.isNaN(since) || since < 0) {
    return res.status(400).json({ error: "Invalid 'since' query parameter" });
  }

  const limitRaw = req.query.limit;
  const limit = limitRaw
    ? Math.min(1000, Math.max(1, Number.parseInt(String(limitRaw), 10) || 500))
    : 500;

  const docs = await Ball.find({
    matchId,
    seq: { $gt: since },
  })
    .sort({ seq: 1 })
    .limit(limit)
    .lean();

  res.json({
    matchId,
    since,
    balls: docs.map(formatBallDoc),
  });
});

router.get("/:id/summaries", async (req, res) => {
  const match = await Match.findById(req.params.id).lean();
  if (!match) {
    return res.status(404).json({ error: "Match not found" });
  }
  const docs = await InningsSummary.find({
    matchId: match._id,
    round: match.round,
  })
    .sort({ innings: 1 })
    .lean();

  res.json({
    summaries: docs.map((s) => ({
      innings: s.innings,
      battingTeam: s.battingTeam,
      scoreText: s.scoreText,
      summary: s.summary,
      highlights: s.highlights,
      source: s.source,
    })),
  });
});

const simulateSchema = z
  .object({
    action: z.enum(["next_ball", "pause", "resume", "reset_round"]).optional(),
    outcome: z
      .enum(["dot", "0", "1", "2", "3", "4", "6", "wicket", "W", "wide", "noball", "bye", "legbye"])
      .optional(),
    count: z.number().int().min(1).max(12).optional(),
  })
  .optional();

// Admin-only endpoint (401 unauth, 403 fan, 200 admin)
router.post("/:id/simulate", requireAuth, requireAdmin, async (req, res) => {
  const matchId = req.params.id;
  const parsed = simulateSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid simulate payload" });
  }

  const { action = "next_ball", outcome = null, count = 1 } = parsed.data || {};

  if (action === "pause") {
    const m = await setSimulatorPaused(matchId, true);
    if (!m) return res.status(404).json({ error: "Match not found" });
    return res.json({ ok: true, action: "pause", simulatorPaused: true });
  }

  if (action === "resume") {
    const m = await setSimulatorPaused(matchId, false);
    if (!m) return res.status(404).json({ error: "Match not found" });
    return res.json({ ok: true, action: "resume", simulatorPaused: false });
  }

  if (action === "reset_round") {
    const m = await forceResetRound(matchId);
    if (!m) return res.status(404).json({ error: "Match not found" });
    return res.json({ ok: true, action: "reset_round", round: m.round, lastSeq: m.lastSeq });
  }

  const balls = [];
  let lastScorecard = null;
  for (let i = 0; i < count; i += 1) {
    const result = await recordNextBall(matchId, {
      forcedOutcome: outcome,
      fromSimulator: false,
    });
    if (result.ball) balls.push(result.ball);
    if (result.scorecard) lastScorecard = result.scorecard;
  }

  res.json({
    ok: true,
    matchId,
    balls,
    ball: balls[balls.length - 1] || null,
    scorecard: lastScorecard,
  });
});

export default router;
