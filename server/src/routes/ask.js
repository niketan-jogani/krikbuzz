import { Router } from "express";
import { z } from "zod";
import { answerMatchQuestion } from "../services/aiService.js";
import { getGroundedContextForMatch } from "../services/matchService.js";

const router = Router();

const askSchema = z.object({
  question: z.string().trim().min(2, "Question is too short").max(400, "Question is too long"),
});

router.post("/:id/ask", async (req, res) => {
  const parsed = askSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Please provide a valid question string" });
  }

  const grounded = await getGroundedContextForMatch(req.params.id);
  if (!grounded) {
    return res.status(404).json({ error: "Match not found" });
  }

  const result = await answerMatchQuestion(parsed.data.question, grounded.context);

  res.json({
    answer: result.answer,
    grounded: result.grounded,
    refused: result.refused,
    source: result.source,
    matchSnapshot: {
      round: grounded.context.match.round,
      summaryLine: grounded.scorecard.summaryLine,
      totalBalls: grounded.context.match.totalBallsRecordedInRound,
    },
  });
});

export default router;
